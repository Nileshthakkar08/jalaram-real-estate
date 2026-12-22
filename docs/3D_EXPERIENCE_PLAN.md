# AAPNU HOMES — 3D Experience: Architecture & Incremental Plan

Status: Phase 1 (homepage hero) implemented. Phase 2 (viewer components) in progress. Phase 3+ proposed.

## 1. What exists today (inspected 2026-12-17)

| Area | Finding |
| --- | --- |
| Frontend | `project/` — Next.js **13.5.11** (App Router), React **18.2.0**, TypeScript 5.2, Tailwind 3.3. Not upgraded. |
| API | `api/` — Laravel 13 / PHP 8.3, MySQL. Public properties served by `PublicPropertyResource`. |
| Homepage | `app/page.tsx` (server component, `revalidate = 60`). Desktop hero = `components/site/animated-property-hero.tsx` (CSS-only, Unsplash photo background). Below 1024px the hero is hidden by CSS and `MobileHomeExplore` (list-first) is shown instead. |
| Property page | `app/property/[slug]/page.tsx` — server-rendered title, description, metadata, JSON-LD; `PropertyGallery` client component for photos + video. |
| Media pipeline | Owner photos/video on `properties`; plus **premium media orders** (`PremiumServiceAsset`, `asset_type` = `photo` / `video`, admin review `approved`), merged into the public resource. |
| SEO | Canonicals per page, `app/sitemap.ts` dynamic sitemap, `robots.ts`. |

## 2. Compatibility decisions

| Package | Version | Why |
| --- | --- | --- |
| `three` | 0.169.0 (pinned) | Well-tested with Drei 9 / three-stdlib. Newer r18x targets Fiber 9. |
| `@react-three/fiber` | 8.18.0 (pinned) | Fiber 9 requires React 19. Fiber 8 peer: `react >=18 <19`. |
| `@react-three/drei` | 9.122.0 (pinned) | Drei 10 requires Fiber 9. Drei 9 peer: `react ^18`, `fiber ^8`. |
| `@types/three` | 0.169.0 (dev) | Matches three. |
| `@playwright/test` | 1.49.1 (dev) | Browser verification of 3D pages. |

All three are imported **only** from client components loaded with `next/dynamic({ ssr: false })`, so the server bundle never touches WebGL.

## 3. Architecture

```
app/page.tsx (server, SEO copy, data)
 └─ AnimatedPropertyHero (server)            ← H1, copy, search: always server-rendered
     └─ Hero3DStage ('use client')           ← decides IF 3D loads
         ├─ <img> still render (SSR fallback, always present)
         └─ dynamic(() => HeroArchitectureScene, { ssr:false })  ← only when eligible + visible

app/property/[slug]/page.tsx (server, SEO)
 └─ PropertyImmersiveMedia ('use client')    ← tabs: Photos | 3D model | 360°
     ├─ dynamic(PropertyModelViewer)         ← GLB, orbit/zoom, floor selection
     └─ dynamic(PanoramaViewer)              ← equirectangular 360° photo
```

Shared rules (`lib/three/capability.ts`):
- Load 3D only if WebGL is available, the user has not enabled Save-Data, and the stage is in the viewport.
- `prefers-reduced-motion`: no intro camera move, no auto-rotate; manual interaction stays.
- `frameloop="demand"`: after the one-off intro the canvas renders only when the user interacts.
- Errors (context loss, model 404) fall back to the still image; page content is unaffected.
- Property cards never load 3D. Only the detail page, and only after the user opens the 3D tab.

## 4. Assets

| Asset | Status | Notes |
| --- | --- | --- |
| Homepage tower | **Procedural** (code, ~0 KB download) | An illustrative study model, labelled as illustrative. Can be swapped for a Blender GLB later without changing the stage. |
| Hero still fallback | Generated from the scene with Playwright → `public/images/hero/` | Same composition as the live scene so the crossfade is seamless. |
| Property building GLBs | **Not available — need real Blender exports** | Required per project. See conventions below. |
| Interior GLBs | **Not available** | Per unit type (1/2/3 BHK). |
| 360° photos | **Not available** | Equirectangular 2:1 JPEG, 4096×2048 (desktop), 2048×1024 (mobile variant). |

### GLB conventions for Blender exports (for the 3D/architecture team)
- Units metres, +Y up, origin at ground centre of the building.
- Each floor a separate object/group named `floor_01`, `floor_02`, … (enables floor selection). Optional `unit_01_A` children.
- ≤ 150k triangles per building, ≤ 4 materials per floor, textures ≤ 2048 px.
- Optimise with gltf-transform: `gltf-transform optimize in.glb out.glb --compress meshopt --texture-compress webp` (Draco also supported by the loader). Target ≤ 3 MB per building, ≤ 5 MB per interior.
- No genuine property should ever display a model or 360° photo that is not of that property.

## 5. API integration (Phase 3 — proposed, not yet implemented)

Extend the existing premium media review pipeline rather than adding a parallel one:
1. Allow `asset_type` values `model_3d` (GLB, `model/gltf-binary`) and `panorama` (JPEG/WebP 2:1) for `media` orders; same admin review flow.
2. `PublicPropertyResource` (detailed only) adds:
   ```json
   "immersive": {
     "model": { "url": "...", "size_bytes": 123, "floors": 14 } | null,
     "panoramas": [{ "url": "...", "label": "Living room" }]
   }
   ```
3. Frontend `PublicProperty.immersive?` is optional, so the site works before and after the API change.
4. Tests: feature tests for upload validation (mime, size), approval gating, and that unapproved assets never appear publicly.

## 6. Phases

1. **Homepage hero** — Hero3DStage + procedural tower + still fallback + Playwright checks. ✅
2. **Viewer components** — `PropertyModelViewer` (rotate, zoom, floor selection from `floor_XX` nodes), `PanoramaViewer` (360°), `PropertyImmersiveMedia` tabs on the property page, rendering only when `immersive` data exists. Interior visualisation = same model viewer in "interior" camera mode, or panoramas.
3. **API + admin** — asset types, resource fields, admin review UI for GLB/360 uploads, tests.
4. **Assets** — Blender exports per project, optimisation, upload, QA on mid-range Android + iPhone.
5. **Hardening** — Lighthouse budgets, KTX2 textures, LOD for large models.
