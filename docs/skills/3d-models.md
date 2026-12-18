# 3D models
When: 3d, 3d model, 3d models, three.js, threejs, glb, gltf, stl file, low poly, 3д, 3d-модель, model of a, scene, mesh
Summary: 3D model entries: scenes, shapes, building in steps, exports.

## What a 3D model entry is
A Library entry of type **3D model** opens in a Three.js viewer: drag to turn, pinch to
zoom, Fit / Wireframe / Turn, Full screen, and **Export** to GLB, glTF, OBJ, STL, PLY or
USDZ. People also bring their own files (glb, gltf, obj, stl, ply, fbx, dae, 3mf).

You make one with `create_3d_model(title, scene, script?)` and change it with
`update_3d_model(id, scene?, script?)` (read it first with read_entry: its text is the
scene JSON). The tool checks the scene and tells you what to fix.

**Build in steps, so the person watches it grow.** One huge call shows nothing until it ends.
Make the main body first with `create_3d_model`, then add parts with
`update_3d_model(id, add: [...])` (legs, then the seat, then details), change looks with
`update_3d_model(id, materials: {...})`, take parts out with `remove: ["name"]`. Each call is a
step in the room and the viewer updates. Say in a few words what each step adds.

**Check your work like a modeller**: `look_at_3d_model(id)` renders the model from three views
and tells you what looks wrong; with `compare_with: <image entry id>` it compares it with the
reference picture, part by part. Do it after each bigger step and fix what it says.

**Map it, then look where it matters**: `inspect_3d_model(id)` lists every part as built (script
parts too) with its centre, size, min / max corners and materials, the lights and the named views —
use it to place new parts exactly and to find what floats or cuts into something. Views for
look_at_3d_model: `"front" "back" "left" "right" "top" "bottom" "iso"`, `"focus:<part name>"`,
a named view, `{ yaw, pitch, zoom }`, or an exact `{ position, target, fov }` from the map. Keep
good cameras with `update_3d_model(id, views: { "hero": { position, target, fov } })`.

**The look** — the same model, far more real: add `"look"` to the scene:
```json
"look": { "environment": "sky", "sun": [140, 35], "bloom": 0.4, "quality": "high", "ground": "shadow" }
```
`environment`: studio (default) · sky · sunset · night — the light AND the reflections come from it;
`sun`: [azimuth, elevation] in degrees; `bloom` 0–2 makes glowing things glow; `exposure` (1);
`fog`: { color, density 0.01–0.1 }; `quality: "high"` smooths edges when the view is still;
`ground`: grid · shadow (only the shadow, for a product shot) · none. Shadows are soft and fitted to
the model.

**Branches of this skill** (read the one the job needs with use_skill):
- **3D: modelling** — real shapes: computed geometry, smooth normals, detail levels.
- **3D: materials** — PBR maps (normal, roughness, metalness, AO), glass, cloth, textures you generate.
- **3D: scenes** — place other 3D entries in one scene; big work in a workspace.
- **3D: printing** — models meant for a 3D printer: solid, thick enough, flat base, STL / 3MF.
- **3D: Blender** — files brought in, Blender's MCP bridge, game engines (Bevy).

## The scene (plain JSON)
```json
{
  "background": "#101418",
  "ground": true,
  "materials": {
    "wood":  { "color": "#8b5a2b", "roughness": 0.8 },
    "metal": { "color": "#c0c4cc", "metalness": 0.9, "roughness": 0.25 },
    "glass": { "color": "#a8d8ff", "opacity": 0.35, "roughness": 0.05 },
    "glow":  { "color": "#ffcc66", "emissive": "#ffaa33" }
  },
  "objects": [
    { "type": "box", "name": "top", "size": [1.6, 0.06, 0.9], "position": [0, 0.75, 0], "material": "wood" },
    { "type": "group", "name": "legs", "children": [
      { "type": "cylinder", "radius": 0.03, "height": 0.72, "position": [ 0.72, 0.36,  0.38], "material": "metal" },
      { "type": "cylinder", "radius": 0.03, "height": 0.72, "position": [-0.72, 0.36,  0.38], "material": "metal" },
      { "type": "cylinder", "radius": 0.03, "height": 0.72, "position": [ 0.72, 0.36, -0.38], "material": "metal" },
      { "type": "cylinder", "radius": 0.03, "height": 0.72, "position": [-0.72, 0.36, -0.38], "material": "metal" }
    ]}
  ],
  "lights": [ { "type": "hemisphere", "intensity": 0.6 }, { "type": "directional", "position": [4, 8, 5], "intensity": 1.6 } ],
  "animate": [ { "target": "top", "spin": [0, 20, 0] } ]
}
```
- Units are metres; **y is up**; the ground grid sits under the lowest point.
- `position` [x, y, z], `rotation` in **degrees** [x, y, z], `scale` a number or [x, y, z].
- A shape is centred on its position: a box of height 0.06 at y 0.75 spans 0.72–0.78.
- Colour on the object (`"color": "#ff0000"`) or a named material; materials take
  `color, metalness, roughness, emissive, opacity, wireframe, flat`.
- Lights are optional: without them a soft studio light is used.
- `camera: { position, target }` only when a view matters; otherwise the viewer fits the model.

### Shapes and their sizes
box `size` [w, h, d] · sphere `radius` · cylinder `radiusTop radiusBottom` (or `radius`) `height` ·
cone `radius height` · torus `radius tube` · torusKnot `radius tube p q` · plane `size` [w, h] ·
capsule `radius length` · ring `innerRadius outerRadius` · circle `radius` ·
icosahedron / dodecahedron / octahedron / tetrahedron `radius` (icosahedron `detail` 0–5 for rounder) ·
**lathe** `points` [[x, y], …] turned around y (vases, bottles, chess pieces) ·
**extrude** `shape` [[x, y], …] pushed out by `depth` (`bevel` to round the edges; signs, logos, plates) ·
**tube** `path` [[x, y, z], …] with `radius` (pipes, cables, handles) · **group** `children`.

## Building well
1. Plan the parts and their real sizes first (a chair seat is ~0.45 m high).
2. Group what belongs together (a wheel = tyre torus + rim cylinder) and move the group.
3. Use lathe for anything round in profile, extrude for flat outlines — far better than stacks of boxes.
4. Give parts names: animations and later edits find them by name.
5. Keep it under ~300 objects; for many copies use a script.

## Textures
A material can carry a texture: `"texture": "checker"` (or `stripes`, `noise`, `wood`, `marble`),
or `{ "kind": "wood", "color": "#c08a55", "color2": "#6b4423", "repeat": [2, 1] }`, or a picture:
`{ "url": "https://…" }`. The colour of a textured material is white unless you set one. Textures
go into GLB / glTF / USDZ exports.

## Real modelling: write Three.js
For anything beyond a few primitives, the `script` IS the model — plain Three.js, the library you
know best. Build BufferGeometry from computed vertices, merge geometries, bend and sculpt with
vertex maths, instance many copies, use any geometry class (Lathe, Extrude with bevels and holes,
Tube along curves, Shape with holes, Parametric surfaces). Everything you add to `root` is shown and
exported. Keep the scene's objects for the simple parts and names, the script for the rest.
Checklist for a good model: real proportions (metres), closed solids for printing (no zero-thickness
walls), smooth normals (`geometry.computeVertexNormals()`), sensible segment counts (32–64 around),
materials named by what they are.

## From outside Vexyline (MCP)
An agent with a key that has "Make 3D models in your Library" (the assistant's Connect tab) gets the
MCP tools `list_3d_models`, `read_3d_model` and `save_3d_model` — the same scene or script, or a
model FILE sent as base64 (e.g. a GLB exported from Blender's MCP bridge). The model appears in the
owner's synced Library.

## Scripts (procedural shapes)
`script` is JavaScript run in the viewer after the objects are built, with `THREE`, `scene`,
`root` (the model's group — add to it, exports take it) and `find(name)`:
```js
const m = new THREE.MeshStandardMaterial({ color: '#4caf50', roughness: 0.7 });
for (let i = 0; i < 200; i++) {
  const a = i * 0.3, r = 0.2 + i * 0.01;
  const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), m);
  leaf.position.set(Math.cos(a) * r, i * 0.01, Math.sin(a) * r);
  root.add(leaf);
}
```
Use it for spirals, terrains (PlaneGeometry + changing vertex heights), arrays of copies,
BufferGeometry from computed points. No network, no storage. Errors come back to you.

## Exports and files
People export from the entry (GLB is best for other apps and the web, STL for 3D printing —
one solid, millimetres in most slicers: scale ×1000 if they ask for real size, OBJ for older
tools, USDZ for iPhone AR). You can't export for them; say where the button is.
