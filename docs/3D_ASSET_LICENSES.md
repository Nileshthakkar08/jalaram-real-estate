# Third-party 3D assets

All models in `project/public/models/apartment/` and textures in `project/public/textures/apartment/` come from [Poly Haven](https://polyhaven.com) and are licensed **CC0 1.0** (public domain; commercial use allowed, attribution not required). Credits are listed anyway.

| Asset | Type | Authors | Source |
|---|---|---|---|
| ceiling_fan | model | Ulan Cabanilla | https://polyhaven.com/a/ceiling_fan |
| dining_chair_02 | model | James Ray Cock | https://polyhaven.com/a/dining_chair_02 |
| fabric_pattern_07 | texture | Rob Tuytel | https://polyhaven.com/a/fabric_pattern_07 |
| herringbone_parquet | texture | Jenelle van Heerden, Sergej Majboroda | https://polyhaven.com/a/herringbone_parquet |
| laminate_floor_02 | texture | Dario Barresi, Charlotte Baglioni | https://polyhaven.com/a/laminate_floor_02 |
| large_floor_tiles_02 | texture | Rob Tuytel | https://polyhaven.com/a/large_floor_tiles_02 |
| long_white_tiles | texture | Jenelle van Heerden, Sergej Majboroda | https://polyhaven.com/a/long_white_tiles |
| marble_01 | texture | Rob Tuytel | https://polyhaven.com/a/marble_01 |
| mid_century_lounge_chair | model | Kuutti Siitonen | https://polyhaven.com/a/mid_century_lounge_chair |
| modern_ceiling_lamp_01 | model | James Ray Cock | https://polyhaven.com/a/modern_ceiling_lamp_01 |
| modern_coffee_table_01 | model | Amin | https://polyhaven.com/a/modern_coffee_table_01 |
| modern_wooden_cabinet | model | Patrik Pangerl | https://polyhaven.com/a/modern_wooden_cabinet |
| Ottoman_01 | model | Caspian Fortune | https://polyhaven.com/a/Ottoman_01 |
| outdoor_table_chair_set_01 | model | James Ray Cock | https://polyhaven.com/a/outdoor_table_chair_set_01 |
| planter_box_01 | model | James Ray Cock | https://polyhaven.com/a/planter_box_01 |
| potted_plant_02 | model | Rico Cilliers | https://polyhaven.com/a/potted_plant_02 |
| potted_plant_04 | model | James Ray Cock | https://polyhaven.com/a/potted_plant_04 |
| round_wooden_table_01 | model | Ulan Cabanilla | https://polyhaven.com/a/round_wooden_table_01 |
| side_table_01 | model | James Ray Cock | https://polyhaven.com/a/side_table_01 |
| sofa_02 | model | Kirill Sannikov | https://polyhaven.com/a/sofa_02 |
| throw_pillows_01 | model | Serhii Khromov | https://polyhaven.com/a/throw_pillows_01 |
| wood_floor_deck | texture | Dimitrios Savva | https://polyhaven.com/a/wood_floor_deck |

## Processing

- Models: `npx @gltf-transform/cli@4 optimize <in>.gltf <out>.glb --compress meshopt --texture-compress webp --texture-size 512` (heavier models also `--simplify-ratio 0.35`). Loaded with `useGLTF(url, false, true)`: meshopt decoder from three-stdlib, no Draco CDN request.
- Textures: 1k JPG maps re-encoded to WebP (colour 1024 px, normal/roughness 512 px).
- Files are renamed to lowercase (`Ottoman_01` → `ottoman_01.glb`).

## Built in code (no third-party assets)

City buildings, roads, trees, vehicles, the apartment shell, modern sofas, bed, wardrobe, modular kitchen, bathroom fittings, curtains and artwork are generated procedurally in `project/components/three/`.
