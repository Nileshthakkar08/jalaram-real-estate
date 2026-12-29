'use client';

/**
 * One glTF loader setup for every character file: meshopt and Draco geometry, KTX2 textures. The
 * decoders are served from this site (/vendor, copied from the installed three package), never a
 * CDN. Files are cached by URL while a place is open and released when it closes, so a phone does
 * not keep a stadium crowd in memory while the visitor looks at Kankaria.
 */

import { useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

let draco: DRACOLoader | null = null;
let ktx2: KTX2Loader | null = null;

function configure(loader: GLTFLoader, gl: THREE.WebGLRenderer, withKtx2: boolean) {
  if (!draco) draco = new DRACOLoader().setDecoderPath('/vendor/draco/');
  loader.setDRACOLoader(draco);
  loader.setMeshoptDecoder(MeshoptDecoder);
  // detectSupport probes the GPU's compressed-texture extensions synchronously, which can stall
  // the page for seconds on some devices: only when a file actually has KTX2 textures.
  if (withKtx2) {
    if (!ktx2) ktx2 = new KTX2Loader().setTranscoderPath('/vendor/basis/').detectSupport(gl);
    loader.setKTX2Loader(ktx2);
  }
}

/** Loads several GLB files at once (suspends until all are ready). */
export function useGltfFiles(urls: string[], withKtx2: boolean): GLTF[] {
  const gl = useThree((state) => state.gl);
  return useLoader(GLTFLoader, urls, (loader) => configure(loader as GLTFLoader, gl, withKtx2)) as GLTF[];
}

function disposeMaterial(material: THREE.Material) {
  for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
  material.dispose();
}

/** Drops files from the loader cache and frees their GPU resources. */
export function releaseGltfFiles(urls: string[], gltfs: GLTF[]) {
  for (const url of urls) useLoader.clear(GLTFLoader, url);
  for (const gltf of gltfs) {
    gltf.scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      materials.forEach(disposeMaterial);
    });
  }
}
