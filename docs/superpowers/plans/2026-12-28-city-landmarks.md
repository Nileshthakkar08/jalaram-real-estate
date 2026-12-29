# More Ahmedabad landmarks in the 3D city — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Motera stadium, a living Manek Chowk (chefs cooking, people eating), famous-tower skylines labelled by area, and Sindhu Bhavan Road with researched cafés to the home page's 3D Ahmedabad.

**Architecture:** Landmark facts live in `lib/home-quest/landmarks.ts` (drives labels, tap cards, the 2D map and the explorer list). Ground reservations live in `components/three/city/shared.ts` (`onLandmark`, used by the layout and zone placement). Each landmark's geometry is a component in `components/three/city/landmarks.tsx` built from instanced low-poly primitives, matching the existing Old City / Kankaria code.

**Tech Stack:** Next 13.5, React 18.2, three.js via @react-three/fiber (already installed), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-28-city-landmarks-design.md`

## Global Constraints

- Never invent places, names, facts or positions: every new landmark's name, area, description, food and café name comes from the Task 1 fact sheet that the owner approved.
- Towers are labelled by area ("SG Highway towers"); no developer or project names anywhere (labels, cards, code comments, alt text).
- Positions are on the illustrative board, roughly right relative to the Sabarmati and the zones; not map coordinates.
- No new dependencies; React 18.2 and Next 13.5.11 unchanged.
- Low-power devices and `prefers-reduced-motion`: no animation, fewer figures (follow `lowPower` / `animate` props already passed to `CityLandmarks`).
- Commit only when the owner asks (project rule); the "Commit" steps below mean "stage and report", not `git commit`.

## Review Focus

- A new landmark sitting on a zone, a road or the river on a busy board (all 30 known localities present) — expect clear ground; pinned in Task 3.
- New labels overlapping existing ones or each other on a phone (360 px) — expect the existing label decluttering to hide/stack them; checked in Task 6.
- Low-power phone frame rate: animated chefs/diners must not run when `animate` is false; pinned in Task 5.
- Tap card for a landmark without foods/cafés must not render empty headings; pinned in Task 2.
- Zones pushed away by the new reservations (e.g. Motera zone moved far from its real side) — expect each zone to stay within 1.2 board units of its `home`; pinned in Task 3.

---

### Task 1: Fact sheet (research, owner approval gate)

**Files:**
- Create: `docs/superpowers/specs/2026-12-28-city-landmarks-facts.md`

- [ ] **Step 1: Research and write the fact sheet.** For each item give the exact public name, the area/locality, 1–3 one-line facts, and a source URL:
  - Motera stadium (official name, what it is known for).
  - Manek Chowk: confirm Gotala dosa and Ghughra sandwich are sold there.
  - Tower skylines: which areas hold the towers the owner named (Titanium, Shaligram, The Capital, Adani Shantigram, Ahmedabad City Square). Record the area only; project names stay in the fact sheet as research notes, never in the UI.
  - Sindhu Bhavan Road: area, what it is known for.
  - Cafés: up to 6 well-known cafés on/near Sindhu Bhavan Road (or another café area if sources point there), each with a source.
- [ ] **Step 2: Owner approval.** Show the sheet; mark each line approved / dropped. Nothing unapproved goes into code.

### Task 2: Landmark data and tap card

**Files:**
- Modify: `lib/home-quest/landmarks.ts`, `components/home-quest/landmark-card.tsx`
- Test: `tests/home-quest-landmarks.test.ts`

**Interfaces:**
- Produces: `LandmarkId` gains `'motera-stadium' | 'sindhu-bhavan-road'` plus one id per approved skyline area, named `` `towers-${areaSlug}` `` (e.g. `'towers-sg-highway'`). `Landmark` gains optional `cafes?: { name: string }[]`. Manek Chowk `foods` gains `{ emoji: '🫓', name: 'Gotala dosa' }` and `{ emoji: '🥪', name: 'Ghughra sandwich' }` (replacing the generic "Dosa" / "Grilled sandwich" only if the fact sheet says so).

- [ ] **Step 1: Write failing tests** in `tests/home-quest-landmarks.test.ts`:
  - `it('lists the new landmarks with approved names')`: `landmarkById('motera-stadium')?.name` equals the fact-sheet name; `landmarkById('sindhu-bhavan-road')?.cafes?.length` equals the approved café count; Manek Chowk foods include `'Gotala dosa'` and `'Ghughra sandwich'`.
  - `it('never names a developer project')`: for every landmark, `JSON.stringify(l)` matches none of `/titanium|shaligram|capital|adani|shantigram|city square/i`.
  - `it('has unique ids and positions on the board')`: ids unique; `Math.abs(x)`, `Math.abs(z)` < `BOARD_HALF - 0.3`.
  - Update `expect(LANDMARKS).toHaveLength(5)` to the new total.
- [ ] **Step 2: Run** `npx vitest run tests/home-quest-landmarks.test.ts` — expect FAIL (unknown ids).
- [ ] **Step 3: Add the entries** (approved copy only; `position` chosen in Task 3, use a placeholder that Task 3's test will move). In `landmark-card.tsx` add a "Cafés to try" list rendered only when `cafes?.length`, styled like the existing foods block (`hq-zone-label hq-landmark-label-heading`).
- [ ] **Step 4: Run** the test file — expect PASS except positions (Task 3).

### Task 3: Ground reservations

**Files:**
- Modify: `components/three/city/shared.ts`, `lib/home-quest/landmarks.ts` (final positions)
- Test: `tests/home-quest-landmarks.test.ts`, `tests/home-quest-zones.test.ts`

**Interfaces:**
- Produces in `shared.ts`: `export const STADIUM = { x, z, rx, rz }` (ellipse half-axes), `export const SINDHU = { x, z, len, w, angle }` (boulevard strip), `export const SKYLINES: readonly { id: LandmarkId; x: number; z: number; r: number }[]`. `onLandmark(x, z, margin)` also returns true inside these.

- [ ] **Step 1: Failing tests:**
  - `it('keeps the stadium, Sindhu Bhavan Road and skylines clear of roads, the river and zones')`: for each, `roadClearance`, `riverClearance`, `zoneClearance(…, ZONES)` > its radius (stadium: `Math.max(rx, rz)`), using the busy-board `ZONES` already in the file.
  - `it('keeps every zone near its real side')` in `tests/home-quest-zones.test.ts`: with all 30 known localities, each zone's position is within 1.2 of its site `home`.
  - `it('puts each new landmark label inside its reserved ground')`: the landmark's `position` equals its reservation centre.
- [ ] **Step 2: Run both test files** — expect FAIL.
- [ ] **Step 3: Pick positions and add the reservations.** Stadium east of the river near the Motera zone (`home` [2.6, -7.2]); Sindhu Bhavan Road between Bodakdev ([-4.3, -0.5]) and Thaltej ([-4.6, -2.6]); each skyline near its approved area's zone. Move a position until the tests pass; never onto a zone.
- [ ] **Step 4: Run** `npx vitest run` — all pass.

### Task 4: Stadium and skylines (3D)

**Files:**
- Modify: `components/three/city/landmarks.tsx`

**Interfaces:**
- Consumes: `STADIUM`, `SKYLINES`, `SINDHU` from `shared.ts`; `clickable(id, onSelect)`, `useDispose`, `seeded` already in the file.
- Produces: `function MoteraStadium({ animate, onSelect })`, `function Skylines({ onSelect })`, `function SindhuBhavanRoad({ lowPower, onSelect })`, rendered from `CityLandmarks`.

- [ ] **Step 1: MoteraStadium:** stepped oval bowl (2–3 `LatheGeometry`/`TorusGeometry` tiers, scaled to `rx`/`rz`), green pitch ellipse with a pale centre strip, a light roof ring, 4 floodlight masts with emissive heads; whole group `clickable('motera-stadium')`.
- [ ] **Step 2: Skylines:** per approved area 3–5 tall glass towers (instanced boxes with the existing facade material, heights 1.6–2.4× the tallest filler), one with a crown; `clickable(id)`.
- [ ] **Step 3: SindhuBhavanRoad:** a straight lit boulevard along `SINDHU` with tree row and warm emissive café fronts (instanced, count halved when `lowPower`); `clickable('sindhu-bhavan-road')`.
- [ ] **Step 4: Verify:** `npx tsc --noEmit -p .`, `npx eslint components/three/city/landmarks.tsx`, `npx vitest run` — clean/pass.

### Task 5: Manek Chowk chefs and diners

**Files:**
- Modify: `components/three/city/landmarks.tsx` (`ManekChowk`)

- [ ] **Step 1:** Add chefs: one per stall on the two long sides (up to 6; 3 when `lowPower`), a capsule body + white sphere hat behind each cart, a flat dark tawa box on the cart, and a few rising steam puffs (instanced translucent spheres).
- [ ] **Step 2:** Seat diners: 2–3 people around each existing table (instanced capsules, reuse `PEOPLE_COLORS`).
- [ ] **Step 3:** Motion in one `useFrame`, only when `animate && !lowPower`: chefs bob/turn (±0.002 y, ±0.25 rad), diners bob (±0.0015 y, staggered phases), steam rises 0→0.05 and fades, looping. With `animate` false, no `useFrame` work (early return) and steam hidden.
- [ ] **Step 4: Verify** as Task 4 Step 4.

### Task 6: Check in the running site

- [ ] **Step 1:** Rebuild the 3401 preview; in a headless browser at 360×800 and 1280×900: every new label is visible or decluttered (no overlap), tapping each opens its card with approved copy, no console errors, frame time with the city idle not worse than before by more than 20% (`renderer.info.render.calls` reported before/after).
- [ ] **Step 2:** Screenshot each new landmark close up for the owner.
- [ ] **Step 3:** Report; commit and push only when the owner says so.
