# 3D: materials
When: pbr, material, texture, textures, normal map, roughness, metalness, ambient occlusion, ao map, realistic material, glass, metal, wood, fabric, cloth, skin, fur, seamless texture, tileable
Summary: Realistic surfaces in a 3D model: PBR materials, texture maps (normal, roughness, metalness, AO, bump, displacement, emissive), glass and cloth, and textures you generate as images.
Parent: 3D models

## A PBR material
```json
"materials": {
  "oak": { "color": "#ffffff", "roughness": 1, "metalness": 0,
           "texture":      { "entry": "<image entry id>", "repeat": [2, 2] },
           "normalMap":    { "entry": "<normal map entry id>", "repeat": [2, 2] },
           "roughnessMap": { "entry": "<roughness entry id>", "repeat": [2, 2] },
           "normalScale": [1, 1] },
  "glass": { "color": "#dff1ff", "transmission": 1, "ior": 1.5, "roughness": 0.05, "thickness": 0.01 },
  "car paint": { "color": "#b3121b", "metalness": 0.6, "roughness": 0.35, "clearcoat": 1 },
  "velvet": { "color": "#5b1f5f", "sheen": 1, "roughness": 0.9 }
}
```
- Maps: `texture` (colour), `normalMap`, `roughnessMap`, `metalnessMap`, `aoMap`, `bumpMap`,
  `displacementMap`, `emissiveMap`. Each is `{ entry }` (an image in the Library), `{ url }`, or a
  built-in pattern (`checker`, `stripes`, `noise`, `wood`, `marble`).
- Strengths: `normalScale` [x, y], `bumpScale`, `displacementScale` (needs dense geometry),
  `aoMapIntensity`, `envMapIntensity`.
- `clearcoat`, `transmission`, `sheen` or `ior` make a physical material (glass, lacquer, cloth).
- With a colour texture, keep `color` white (it multiplies). Maps go into GLB / glTF exports.

## Textures you make
1. Load the images ability if it isn't (need_tools(["images"])) and call `generate_image` with a
   prompt like: "seamless tileable oak wood texture, top-down, flat even lighting, no shadows,
   no perspective, 4k detail". Flat light and no perspective matter — baked shadows look wrong.
2. For a normal map ask for "the matching tangent-space normal map, purple-blue, of the same
   texture" — or use `bumpMap` with the colour texture's grey version (simpler, close enough).
3. Use the new image entries in the material: `{ "entry": "<id>" }`, `repeat` to tile.

## Conventions
Roughness 0 = mirror, 1 = chalk. Metals: metalness 1 and coloured; everything else 0. Real
colours are never pure black or white (use #1a1a1a–#f0f0f0). One material per real material, named
by what it is ("oak", "brushed steel"), reused across parts.
