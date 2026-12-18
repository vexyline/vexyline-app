/** What the 3D viewer measured of a model (round 80): meshes, triangles, size, textures — for its info sheet. */
const stats = new Map();
export const setModelStats = (id, s) => { if (id && s) stats.set(id, s); };
export const modelStatsOf = (id) => stats.get(id) || null;
