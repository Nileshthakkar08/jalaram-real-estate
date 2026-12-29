# 3D city: more Ahmedabad landmarks (design)

## Why
Visitors should recognise their own city at a glance and spend longer exploring it. The home page's 3D Ahmedabad already has Old City, Manek Chowk, Patang Hotel, Atal Bridge and Kankaria Lake; this adds the places people talk about most.

## What gets built
1. **Motera stadium.** A large oval cricket stadium with a lit roof ring and floodlights, beside the existing Motera zone (north, east of the river). Tap card like the other landmarks.
2. **Manek Chowk comes alive.** 4–6 chefs at the stalls with a small cooking motion (arm/body bob) and rising steam; diners at the tables with a gentle eating bob. Food list gains *Gotala dosa* and *Ghughra sandwich*. Low-power devices get fewer figures and no motion, like the current crowd.
3. **Famous towers.** Distinct tall buildings in their real areas (SG Highway / Science City Road / Prahlad Nagar–Satellite side, as research confirms), shown as recognisable skyline shapes **labelled by area**, e.g. "SG Highway towers". **No developer or project names.**
4. **Sindhu Bhavan Road.** A lit boulevard in the Bodakdev–Thaltej area with a card "Sindhu Bhavan Road · cafés & dining".
5. **Famous cafés.** Named only after research, and only names the owner approves. Shown in the Sindhu Bhavan Road card (and any other café area research supports), never as invented pins.

## Rules
- Never invent places, names, facts or positions. Each new landmark's name, area and one-line description is researched with a source and approved by the owner before it ships.
- Positions are on the existing illustrative board (`lib/home-quest/landmarks.ts`), roughly where the place is relative to the Sabarmati and the zones, not map coordinates.
- New landmarks keep zone/listing ground clear, like Manek Chowk's exclusion box, and their labels go through the existing label decluttering.
- Phones: instanced geometry, small polygon counts, motion off on low-power devices and with reduced motion.
- No new dependencies; React 18.2 / Next 13.5 unchanged.

## Approaches considered
- **Hand-built low-poly geometry in the existing landmark code (chosen).** Matches the current look, no assets to load, cheap on phones.
- glTF models: more detail, but new assets to source/licence and heavier downloads on a 1 GB server and phones.
- Sprite/emoji pins only: cheapest, but loses the 3D feel the user asked for (cooking, eating).

## Left to the builder
Exact shapes and colours, figure counts per device class, and card copy wording within the approved facts.
