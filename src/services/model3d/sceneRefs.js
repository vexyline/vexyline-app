/**
 * SCENES MADE OF OTHER ENTRIES (round 87, asked for — "more complex scenes by integrating one model
 * from another"): before a scene goes to the viewer, its references are filled in from the Library:
 *
 *   { "type": "model", "entry": "<3D model entry>", position?, rotation?, scale?, name? }
 *       a scene-made model → its objects as a group (its named materials carried inline);
 *       a model FILE (glb, obj, stl…) → { type: 'embed', format, b64 } that the viewer loads.
 *   "texture": { "entry": "<image entry>", repeat? }   (a material's texture, or its `map`)
 *       → the picture as a data: address (textures made with an image model, round 87).
 *
 * Models placed in models work up to 4 deep; a model placing itself is skipped. The scripts of placed
 * models are not run (only the scene's own). `resolveSceneRefs` is pure given its `entryOf` /
 * `readB64` — tested.
 */

const DEPTH = 4;
/** Every material field that may be a picture (the colour one and the PBR maps). */
export const TEX_KEYS = ['texture', 'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'bumpMap', 'displacementMap', 'emissiveMap'];

/** The scene with its references filled in. → { scene, missing: [ids] } */
export async function resolveSceneRefs(scene, { entryOf, readB64, self = null } = {}) {
  const missing = [];
  const texCache = new Map();
  const tex = async (t) => {
    if (!t || typeof t !== 'object' || typeof t.entry !== 'string') return t;
    if (texCache.has(t.entry)) return { ...t, entry: undefined, url: texCache.get(t.entry) };
    const e = entryOf(t.entry);
    if (!e || e.type !== 'image' || !e.uri) { missing.push(t.entry); return null; }
    try {
      const url = `data:${e.mime || 'image/jpeg'};base64,${await readB64(e.uri)}`;
      texCache.set(t.entry, url);
      const { entry, ...rest } = t;
      return { ...rest, url };
    } catch { missing.push(t.entry); return null; }
  };
  const mat = async (m) => {
    if (!m || typeof m !== 'object') return m;
    const out = { ...m };
    for (const k of TEX_KEYS) if (m[k] && typeof m[k] === 'object') out[k] = await tex(m[k]);
    return out;
  };
  const mats = async (all) => {
    const out = {};
    for (const [k, v] of Object.entries(all || {})) out[k] = await mat(v);
    return out;
  };

  const walk = async (list, materials, depth, seen) => {
    const out = [];
    for (const o of list || []) {
      if (!o || typeof o !== 'object') continue;
      let x = { ...o };
      // A material given on the object itself may carry a texture entry too.
      if (x.material && typeof x.material === 'object') x.material = await mat(x.material);
      // A model's named material → inline (its own names mean nothing in the scene placing it).
      if (typeof x.material === 'string' && materials && materials[x.material]) x.material = materials[x.material];
      if (x.type === 'model') {
        const e = depth < DEPTH && !seen.has(x.entry) ? entryOf(x.entry) : null;
        if (!e || e.type !== 'model3d') { missing.push(x.entry); continue; }
        const { entry, type, ...place } = x;
        if (e.uri) {
          try { x = { ...place, type: 'embed', format: e.format || String(e.fileName || '').split('.').pop().toLowerCase(), b64: await readB64(e.uri), name: place.name || e.title }; }
          catch { missing.push(entry); continue; }
        } else {
          let body = null;
          try { body = JSON.parse(e.content || 'null'); } catch { body = null; }
          if (!body?.scene?.objects) { missing.push(entry); continue; }
          const inner = await mats(body.scene.materials);
          x = { ...place, type: 'group', name: place.name || e.title, children: await walk(body.scene.objects, inner, depth + 1, new Set([...seen, entry])) };
        }
      } else if (Array.isArray(x.children)) {
        x.children = await walk(x.children, materials, depth, seen);
      }
      out.push(x);
    }
    return out;
  };

  if (!scene || typeof scene !== 'object') return { scene, missing };
  const materials = await mats(scene.materials);
  const objects = await walk(scene.objects, null, 0, new Set(self ? [self] : []));
  return { scene: { ...scene, materials, objects }, missing: [...new Set(missing)] };
}

/** Does a scene name other entries (so it must be resolved first)? Pure — tested. */
export function hasSceneRefs(scene) {
  const s = JSON.stringify(scene || {});
  return /"type"\s*:\s*"model"/.test(s) || /"(texture|map|normalMap|roughnessMap|metalnessMap|aoMap|bumpMap|displacementMap|emissiveMap)"\s*:\s*\{[^}]*"entry"/.test(s);
}
