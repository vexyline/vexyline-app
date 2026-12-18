# 3D: modelling
When: realistic 3d, detailed 3d model, procedural, geometry, buffergeometry, normals, smooth, organic, sculpt, terrain, character, animal, dog, cat, car, house, tree, lod, level of detail, high poly
Summary: Real-looking shapes in a 3D model: plan, block out, then shape with a Three.js script — computed geometry, smooth normals, sensible detail.
Parent: 3D models

## The way to a good model
1. **Plan** the parts and their real sizes (metres): a dog ~0.6 m long, body ~0.25 m high; a door 2 m.
2. **Block out** with scene shapes in the first step (`create_3d_model`): body, head, legs as
   capsules, spheres, cylinders — right proportions before any detail.
3. **Shape** in further steps (`update_3d_model`): lathe for round profiles, extrude for outlines,
   tube for anything that follows a path, and a `script` for organic forms.
4. **Detail last**: ears, eyes, edges, small parts — named, so later steps find them.

## Organic shapes with a script
`script` runs with `THREE`, `scene`, `root` and `find(name)`. Deform a dense primitive instead of
stacking boxes:
```js
const g = new THREE.SphereGeometry(0.15, 48, 32);
const p = g.attributes.position;
for (let i = 0; i < p.count; i++) {
  const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
  p.setXYZ(i, x * 1.8, y * (1 - 0.25 * Math.max(0, -x)), z);   // a long body, lower at the back
}
g.computeVertexNormals();                                       // ALWAYS after moving vertices
const body = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#b07a45', roughness: 0.8 }));
body.name = 'body'; body.position.y = 0.35; root.add(body);
```
- **Normals**: `computeVertexNormals()` after every change; flat-looking faceted surfaces mean you forgot.
- **Segments**: 32–64 around round things, 16–32 along them. More is slower, not better.
- **Merge** many small static parts (`BufferGeometryUtils` is not loaded — build one BufferGeometry from
  computed arrays instead) and use `InstancedMesh` for hundreds of copies (fur tufts, leaves, bricks).
- **Terrain**: a `PlaneGeometry(w, d, 128, 128)` rotated −90° on x, heights from a few sine/noise sums.
- **Levels of detail**: for a big scene, `new THREE.LOD()` with 2–3 versions (`addLevel(mesh, distance)`).
- Keep the whole model under ~300k triangles so it turns smoothly on a phone.

## Checking your work
After each step say what changed. If the person asks "is it right?", read the entry
(`read_entry`) — the text is the scene JSON and script; you cannot see the picture, so ask them
what looks off when it matters.

## From a reference picture
When the person sends a photo or a drawing of what to model: look at it (the picture is in the
conversation; look_again if it is older), then write down what you see before building — the
parts, their proportions relative to one known size, the materials and colours. Ask for one real
measurement if none is clear ("how tall is it?"). Build the block-out from those proportions,
then compare part by part with the picture and say what you matched and what you guessed (the
back, hidden sides). Use the picture as a TEXTURE only when it is flat-on and evenly lit (a
painting, a tile, a label) — `{ "entry": id }` on the material; never a perspective photo.
