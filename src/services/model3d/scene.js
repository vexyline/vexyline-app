/**
 * 3D MODELS (round 79) — what a `model3d` Library entry holds, and the checks on it.
 *
 * An entry is either
 *   - a FILE brought in (glb, gltf, obj, stl, ply, fbx, dae, 3mf): `uri`, `fileName`, `format`; or
 *   - a SCENE an assistant (or a person) wrote: `content` = JSON { scene, script? }.
 *
 * A scene is plain data the viewer (viewerPage.js, Three.js in a sandboxed web view) builds:
 *   { background?, ground?, environment?: 'studio'|'none', camera?: { position, target },
 *     materials?: { name: { color, metalness, roughness, emissive, opacity, wireframe, flat } },
 *     objects: [ { type, name?, position?, rotation? (degrees), scale?, color?, material?, children?, …size } ],
 *     lights?: [ { type: ambient|directional|point|spot|hemisphere, color?, intensity?, position? } ],
 *     animate?: [ { target: name, spin?: [x,y,z] degrees a second, bob?: height } ] }
 * `script` (optional): JavaScript run in the viewer with (THREE, scene, root, find) for what data
 * can't say — procedural shapes, many copies. It runs sandboxed, like an App.
 *
 * Everything here is pure — tested in round79.test.mjs.
 */

/** The shapes a scene may use, with the size fields each reads. */
export const SHAPES = {
  box: ['size'], sphere: ['radius'], cylinder: ['radiusTop', 'radiusBottom', 'radius', 'height'], cone: ['radius', 'height'],
  torus: ['radius', 'tube'], torusKnot: ['radius', 'tube', 'p', 'q'], plane: ['size'], capsule: ['radius', 'length'],
  ring: ['innerRadius', 'outerRadius'], circle: ['radius'], icosahedron: ['radius', 'detail'], dodecahedron: ['radius'],
  octahedron: ['radius'], tetrahedron: ['radius'], lathe: ['points'], extrude: ['shape', 'depth', 'bevel'], tube: ['path', 'radius'],
  group: [],
  // Another 3D model entry placed in this one (round 87): { type: 'model', entry: '<id>', position…}.
  model: ['entry'],
};
export const LIGHTS = ['ambient', 'directional', 'point', 'spot', 'hemisphere'];

/** Files the viewer opens, by extension. */
export const IMPORT_FORMATS = ['glb', 'gltf', 'obj', 'stl', 'ply', 'fbx', 'dae', '3mf'];
/** Files the viewer writes. */
export const EXPORT_FORMATS = [
  { id: 'glb', mime: 'model/gltf-binary', label: 'GLB' },
  { id: 'gltf', mime: 'model/gltf+json', label: 'glTF' },
  { id: 'obj', mime: 'model/obj', label: 'OBJ' },
  { id: 'stl', mime: 'model/stl', label: 'STL' },
  { id: 'ply', mime: 'application/ply', label: 'PLY' },
  { id: 'usdz', mime: 'model/vnd.usdz+zip', label: 'USDZ' },
];

/** The format of a file by its name (or mime). null: not a 3D model the viewer opens. */
export function formatOf(name, mime = '') {
  const ext = String(name || '').toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] || '';
  if (IMPORT_FORMATS.includes(ext)) return ext;
  const m = String(mime || '').toLowerCase();
  if (m === 'model/gltf-binary') return 'glb';
  if (m === 'model/gltf+json') return 'gltf';
  if (m === 'model/stl' || m === 'application/sla') return 'stl';
  if (m === 'model/obj') return 'obj';
  return null;
}
export const isModelFile = (asset) => !!formatOf(asset?.name || asset?.fileName, asset?.mimeType);

const MAX_OBJECTS = 2000;
const MAX_DEPTH = 8;
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const vec3 = (v) => Array.isArray(v) && v.length === 3 && v.every(num);

/**
 * Checks a scene and says what is wrong in words a model can fix: { ok, errors, objects, lights }.
 * Unknown fields are ignored; a wrong one is named with its path.
 */
export function checkScene(scene) {
  const errors = [];
  if (!scene || typeof scene !== 'object' || Array.isArray(scene)) return { ok: false, errors: ['scene must be an object with "objects": [...]'], objects: 0, lights: 0 };
  const objs = scene.objects;
  if (!Array.isArray(objs) || !objs.length) errors.push('scene.objects must be a non-empty list');
  const mats = scene.materials && typeof scene.materials === 'object' ? scene.materials : {};
  let count = 0;
  const walk = (list, path, depth) => {
    if (!Array.isArray(list)) return;
    if (depth > MAX_DEPTH) { errors.push(`${path}: groups nest at most ${MAX_DEPTH} deep`); return; }
    list.forEach((o, i) => {
      const p = `${path}[${i}]`;
      count += 1;
      if (!o || typeof o !== 'object') { errors.push(`${p}: must be an object`); return; }
      if (!SHAPES[o.type]) errors.push(`${p}.type "${o.type}" is not one of ${Object.keys(SHAPES).join(', ')}`);
      for (const k of ['position', 'rotation', 'scale']) if (o[k] != null && !vec3(o[k]) && !(k === 'scale' && num(o[k]))) errors.push(`${p}.${k} must be [x, y, z]`);
      if (o.type === 'box' && o.size != null && !vec3(o.size) && !num(o.size)) errors.push(`${p}.size must be [width, height, depth] or a number`);
      if (o.type === 'lathe' && !(Array.isArray(o.points) && o.points.length >= 2)) errors.push(`${p}.points: at least two [x, y] points`);
      if (o.type === 'extrude' && !(Array.isArray(o.shape) && o.shape.length >= 3)) errors.push(`${p}.shape: at least three [x, y] points`);
      if (o.type === 'tube' && !(Array.isArray(o.path) && o.path.length >= 2 && o.path.every(vec3))) errors.push(`${p}.path: at least two [x, y, z] points`);
      if (o.type === 'model' && !(typeof o.entry === 'string' && o.entry.trim())) errors.push(`${p}.entry: the id of a 3D model entry to place here`);
      if (typeof o.material === 'string' && !mats[o.material]) errors.push(`${p}.material "${o.material}" is not in scene.materials`);
      if (o.children) walk(o.children, `${p}.children`, depth + 1);
    });
  };
  walk(objs, 'objects', 0);
  if (count > MAX_OBJECTS) errors.push(`${count} objects — at most ${MAX_OBJECTS} (use script to make many copies)`);
  const lights = Array.isArray(scene.lights) ? scene.lights : [];
  lights.forEach((l, i) => { if (!LIGHTS.includes(l?.type)) errors.push(`lights[${i}].type must be one of ${LIGHTS.join(', ')}`); });
  if (scene.camera?.position != null && !vec3(scene.camera.position)) errors.push('camera.position must be [x, y, z]');
  return { ok: errors.length === 0, errors: errors.slice(0, 12), objects: count, lights: lights.length };
}

/** A scene (object or JSON text) → the object, or { error }. */
export function parseScene(v) {
  if (v && typeof v === 'object') return { scene: v };
  if (typeof v !== 'string' || !v.trim()) return { error: 'No scene arrived.' };
  try { return { scene: JSON.parse(v) }; } catch (e) { return { error: `The scene is not valid JSON: ${e.message}` }; }
}

/**
 * A scene changed in a STEP (round 87 — building a model in steps the person watches):
 * `add` objects, `remove` objects by name (top level), `materials` merged by name. Pure.
 */
export function stepScene(scene, { add = null, remove = null, materials = null, views = null, look = null } = {}) {
  let out = { ...(scene || {}), objects: [...((scene && scene.objects) || [])] };
  if (Array.isArray(remove) && remove.length) {
    const drop = new Set(remove.map(String));
    out.objects = out.objects.filter(o => !drop.has(String(o?.name ?? '')));
  }
  if (Array.isArray(add) && add.length) out.objects = [...out.objects, ...add.filter(o => o && typeof o === 'object')];
  if (materials && typeof materials === 'object' && !Array.isArray(materials)) out = { ...out, materials: { ...(out.materials || {}), ...materials } };
  // Round 88: named camera views ("hero", "detail") and the look, kept with the scene.
  if (views && typeof views === 'object' && !Array.isArray(views)) out = { ...out, views: { ...(out.views || {}), ...views } };
  if (look && typeof look === 'object' && !Array.isArray(look)) out = { ...out, look: { ...(out.look || {}), ...look } };
  return out;
}

/** What a `model3d` entry shows: a file, a scene, or nothing. */
export function modelOf(artifact) {
  if (artifact?.uri) return { kind: 'file', uri: artifact.uri, name: artifact.fileName || artifact.title || 'model', format: artifact.format || formatOf(artifact.fileName) };
  let body = null;
  try { body = typeof artifact?.content === 'string' && artifact.content.trim() ? JSON.parse(artifact.content) : null; } catch { body = null; }
  if (body?.scene) return { kind: 'scene', scene: body.scene, script: typeof body.script === 'string' ? body.script : '' };
  return null;
}

/** The text kept with a scene entry (what syncs, what assistants read back). */
export const sceneContent = (scene, script) => JSON.stringify(script ? { scene, script } : { scene });

/** A file name for an export: the title, safe, with the format's extension. */
export function exportName(title, format) {
  const base = String(title || 'model').replace(/[\\/:*?"<>|\n\r]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'model';
  return `${base}.${format}`;
}
