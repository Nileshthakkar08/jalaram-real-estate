#!/usr/bin/env node
/**
 * Validates the 3D city's character models and clip packs against
 * components/three/characters/catalog.json, then writes public/models/characters/manifest.json:
 * the list of files the browser may load. Only files that pass are listed, so a missing or
 * over-budget model never reaches visitors; the city then keeps its simple stylised figures.
 *
 *   npm run assets:characters          validate and write the manifest
 *   npm run assets:characters -- --check   validate only (exit 1 on any problem)
 *
 * Reads only the GLB JSON chunk: no dependencies, no decoding.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const GLB_MAGIC = 0x46546c67; // "glTF"
const CHUNK_JSON = 0x4e4f534a; // "JSON"

/**
 * Parses a binary glTF header and its JSON chunk.
 * @param {Uint8Array} bytes
 * @returns {{ json: any, length: number }}
 */
export function parseGlb(bytes) {
  if (bytes.byteLength < 20) throw new Error('not a GLB file (too short)');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== GLB_MAGIC) throw new Error('not a GLB file (bad magic)');
  const version = view.getUint32(4, true);
  if (version !== 2) throw new Error(`glTF version ${version} is not supported (need 2)`);
  const length = view.getUint32(8, true);
  if (length !== bytes.byteLength) throw new Error(`GLB length ${length} does not match file size ${bytes.byteLength}`);
  const chunkLength = view.getUint32(12, true);
  if (view.getUint32(16, true) !== CHUNK_JSON) throw new Error('first GLB chunk is not JSON');
  if (20 + chunkLength > bytes.byteLength) throw new Error('GLB JSON chunk runs past the end of the file');
  const text = new TextDecoder().decode(bytes.subarray(20, 20 + chunkLength));
  return { json: JSON.parse(text), length };
}

/**
 * What the validator needs to know about one GLB.
 * @param {Uint8Array} bytes
 */
export function inspectGlb(bytes) {
  const { json } = parseGlb(bytes);
  const accessors = json.accessors ?? [];
  let triangles = 0;
  for (const mesh of json.meshes ?? []) {
    for (const primitive of mesh.primitives ?? []) {
      const mode = primitive.mode ?? 4;
      if (mode !== 4) continue;
      const accessor = primitive.indices !== undefined ? accessors[primitive.indices] : accessors[primitive.attributes?.POSITION];
      triangles += Math.floor((accessor?.count ?? 0) / 3);
    }
  }
  return {
    bytes: bytes.byteLength,
    triangles,
    skins: (json.skins ?? []).length,
    animations: (json.animations ?? []).map((a, i) => a.name ?? `animation-${i}`),
    extensionsRequired: json.extensionsRequired ?? [],
    extensionsUsed: json.extensionsUsed ?? [],
  };
}

/**
 * Problems with one character model, empty when it is fit to ship.
 * @param {{ id: string, tier: string }} entry
 * @param {ReturnType<typeof inspectGlb>} info
 * @param {any} catalog
 */
export function characterProblems(entry, info, catalog) {
  const problems = [];
  const budget = catalog.tiers[entry.tier];
  if (!budget) problems.push(`unknown tier "${entry.tier}"`);
  else {
    if (info.triangles > budget.maxTriangles) problems.push(`${info.triangles} triangles (budget ${budget.maxTriangles})`);
    if (info.bytes > budget.maxBytes) problems.push(`${info.bytes} bytes (budget ${budget.maxBytes})`);
  }
  if (info.skins < 1) problems.push('no skin: the model must be rigged');
  if (info.triangles === 0) problems.push('no triangle meshes');
  problems.push(...extensionProblems(info, catalog));
  return problems;
}

/**
 * Problems with one clip pack. Missing clips are not problems: the characters hold their last
 * clip instead. Clips that are not in the catalog are reported, as they would never play.
 * @param {{ id: string, clips: string[], maxBytes: number }} pack
 * @param {ReturnType<typeof inspectGlb>} info
 * @param {any} catalog
 */
export function clipPackProblems(pack, info, catalog) {
  const problems = [];
  if (info.bytes > pack.maxBytes) problems.push(`${info.bytes} bytes (budget ${pack.maxBytes})`);
  if (info.animations.length === 0) problems.push('no animations');
  const unknown = info.animations.filter((name) => !pack.clips.includes(name));
  if (unknown.length) problems.push(`clips not in the catalog: ${unknown.join(', ')}`);
  problems.push(...extensionProblems(info, catalog));
  return problems;
}

function extensionProblems(info, catalog) {
  const unsupported = info.extensionsRequired.filter((ext) => !catalog.allowedExtensions.includes(ext));
  return unsupported.length ? [`requires unsupported extensions: ${unsupported.join(', ')}`] : [];
}

/** KTX2 textures need a transcoder the browser sets up only when some file uses them. */
export function usesKtx2(info) {
  return info.extensionsUsed.includes('KHR_texture_basisu') || info.extensionsRequired.includes('KHR_texture_basisu');
}

/** Short content hash, used as a cache-busting query so the files can be cached for a long time. */
export function contentHash(bytes) {
  return createHash('sha1').update(bytes).digest('hex').slice(0, 10);
}

/**
 * Builds the runtime manifest from whatever files exist.
 * @param {any} catalog
 * @param {(relativePath: string) => Uint8Array | null} read  file bytes, or null when absent
 */
export function buildManifest(catalog, read) {
  const manifest = { version: 1, characters: {}, clipPacks: {} };
  const report = [];
  for (const entry of catalog.characters) {
    const file = `${entry.id}.glb`;
    const bytes = read(file);
    if (!bytes) {
      report.push({ id: entry.id, status: 'missing' });
      continue;
    }
    let problems;
    let info;
    try {
      info = inspectGlb(bytes);
      problems = characterProblems(entry, info, catalog);
    } catch (error) {
      problems = [error instanceof Error ? error.message : String(error)];
    }
    if (problems.length) {
      report.push({ id: entry.id, status: 'rejected', problems });
      continue;
    }
    manifest.characters[entry.id] = { file, hash: contentHash(bytes), bytes: info.bytes, triangles: info.triangles, tier: entry.tier, ktx2: usesKtx2(info) };
    report.push({ id: entry.id, status: 'ok' });
  }
  for (const pack of catalog.clipPacks) {
    const file = `clips/${pack.id}.glb`;
    const bytes = read(file);
    if (!bytes) {
      report.push({ id: `clips/${pack.id}`, status: 'missing' });
      continue;
    }
    let problems;
    let info;
    try {
      info = inspectGlb(bytes);
      problems = clipPackProblems(pack, info, catalog);
    } catch (error) {
      problems = [error instanceof Error ? error.message : String(error)];
    }
    if (problems.length) {
      report.push({ id: `clips/${pack.id}`, status: 'rejected', problems });
      continue;
    }
    manifest.clipPacks[pack.id] = { file, hash: contentHash(bytes), bytes: info.bytes, clips: info.animations, ktx2: usesKtx2(info) };
    report.push({ id: `clips/${pack.id}`, status: 'ok' });
  }
  return { manifest, report };
}

function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const catalog = JSON.parse(readFileSync(path.join(root, 'components/three/characters/catalog.json'), 'utf8'));
  const dir = path.join(root, 'public/models/characters');
  const read = (relative) => {
    const full = path.join(dir, relative);
    return existsSync(full) ? new Uint8Array(readFileSync(full)) : null;
  };
  const { manifest, report } = buildManifest(catalog, read);
  let rejected = 0;
  for (const row of report) {
    if (row.status === 'rejected') rejected++;
    const detail = row.problems ? `: ${row.problems.join('; ')}` : '';
    console.log(`${row.status.padEnd(8)} ${row.id}${detail}`);
  }
  const ok = report.filter((r) => r.status === 'ok').length;
  console.log(`\n${ok} ready, ${rejected} rejected, ${report.length - ok - rejected} missing`);
  if (!process.argv.includes('--check')) {
    writeFileSync(path.join(dir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    console.log('wrote public/models/characters/manifest.json');
  }
  if (rejected) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
