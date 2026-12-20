/**
 * What is worth knowing about an entry, BY KIND (round 33 A11) — the facts
 * the info sheet shows in its "About" card: words and reading time for text,
 * resolution for photos, length and transcript for audio, files and use for
 * apps and workspaces, steps for workflows — plus where it sits and who sees it.
 * Pure: everything it needs comes in `env` (so it is tested on Node).
 *
 *   kindFacts(artifact, { folders, listFiles, appStats, sharedData, t }) → [{ icon, title, subtitle }]
 */
import { pathLabel } from './folderTree';
import { parseSkill } from '../../services/skills/guides';
import { appActionsIn } from '../../services/apps/appActions';

const plain = (x) => (typeof x === 'string' ? x : '');
const words = (s) => (plain(s).match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length;
const fmtBytes = (n) => (n == null ? '—' : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`);
const fmtDur = (ms) => { const s = Math.round((ms || 0) / 1000); return s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const LANG = { js: 'JavaScript', jsx: 'JavaScript', ts: 'TypeScript', tsx: 'TypeScript', py: 'Python', rs: 'Rust', go: 'Go', java: 'Java', kt: 'Kotlin', swift: 'Swift', c: 'C', cpp: 'C++', h: 'C', cs: 'C#', rb: 'Ruby', php: 'PHP', html: 'HTML', css: 'CSS', md: 'Markdown', json: 'JSON', sh: 'Shell', sql: 'SQL', toml: 'TOML', yml: 'YAML', yaml: 'YAML' };

export function kindFacts(a, env = {}) {
  if (!a) return [];
  const t = env.t || ((k, f, p) => String(f).replace(/\{\{(\w+)\}\}/g, (_, x) => (p?.[x] ?? '')));
  const out = [];
  const add = (icon, title, subtitle) => { if (title != null && title !== '') out.push({ icon, title: String(title), subtitle }); };
  const type = a.type;

  // A 3D model (round 80): where it comes from, its geometry, its size, what it exports to.
  if (type === 'model3d') {
    let body = null;
    try { body = !a.uri && typeof a.content === 'string' && a.content.trim() ? JSON.parse(a.content) : null; } catch { body = null; }
    if (a.uri) add('box', t('info.k.model3dFile', '{{f}} file · {{s}}', { f: String(a.format || '').toUpperCase() || '3D', s: fmtBytes(a.size) }), t('info.k.model3dSource', 'Brought in'));
    else if (body?.scene) {
      let n = 0;
      const walk = (list) => (list || []).forEach(o => { n += 1; walk(o?.children); });
      walk(body.scene.objects);
      add('box', t('info.k.model3dScene', 'Built from {{n}} shape(s){{script}}', { n, script: body.script ? t('info.k.model3dScript', ' and a script') : '' }), t('info.k.model3dMade', 'Made'));
      if (body.scene.materials) add('droplet', t('info.k.model3dMaterials', '{{n}} material(s)', { n: Object.keys(body.scene.materials).length }), t('info.k.model3dLook', 'Surfaces'));
    }
    const st = env.modelStats;
    if (st) {
      add('triangle', t('info.k.model3dGeometry', '{{t}} triangles · {{m}} mesh(es)', { t: Number(st.triangles || 0).toLocaleString(), m: st.meshes || 0 }), t('info.k.model3dGeometrySub', 'Geometry'));
      if (st.size) add('maximize', `${st.size.map(v => (+v).toFixed(v < 10 ? 2 : 1)).join(' × ')}`, t('info.k.model3dSize', 'Size (width × height × depth, model units)'));
      if (st.textures) add('image', t('info.k.model3dTextures', '{{n}} texture(s)', { n: st.textures }), t('info.k.model3dTexturesSub', 'Pictures on its surfaces'));
      if (st.animations) add('film', t('info.k.model3dAnimations', '{{n}} animation(s)', { n: st.animations }), t('info.k.model3dAnimationsSub', 'Moves it plays'));
    }
    add('download', 'GLB · glTF · OBJ · STL · PLY · USDZ', t('info.k.model3dExports', 'Exports to'));
  } else if (['document', 'note', 'text', 'markdown', 'report', 'skill', 'summary', 'transcript', 'translation'].includes(type) || (typeof a.content === 'string' && !a.uri && !['app', 'workflow', 'workspace'].includes(type))) {
    const text = plain(a.content);
    const n = words(text);
    if (n) add('type', t('info.k.words', '{{n}} words · {{c}} characters', { n: n.toLocaleString(), c: text.length.toLocaleString() }), t('info.k.length', 'Length'));
    if (n > 60) add('book-open', t('info.k.readMin', 'about {{m}} min', { m: Math.max(1, Math.round(n / 220)) }), t('info.k.reading', 'Reading time'));
    const heads = (text.match(/^#{1,6}\s+\S/gm) || []).length;
    const links = (text.match(/\]\((?:https?:|entry:)[^)]+\)/g) || []).length;
    if (heads) add('list', t('info.k.sections', '{{n}} section(s)', { n: heads }), t('info.k.structure', 'Headings'));
    if (links) add('link', t('info.k.links', '{{n}} link(s)', { n: links }), t('info.k.linksSub', 'To pages and other entries'));
    if (type === 'skill') {
      const sk = parseSkill(text, a.id);
      if (sk.parent) add('git-branch', t('info.k.branchOf', 'A part of {{p}}', { p: sk.parent }), t('info.k.skillTree', 'Skill tree'));
      if (sk.when.length) add('target', sk.when.slice(0, 8).join(', '), t('info.k.when', 'Used for'));
      if (a.serverId) add('hash', t('info.k.serverSkill', 'Only in this server\'s rooms'), t('info.k.scope', 'Where it applies'));
    }
  }
  if (type === 'image' || type === 'video') {
    if (a.width && a.height) {
      const g = gcd(a.width, a.height) || 1;
      const ratio = `${a.width / g}:${a.height / g}`;
      add('maximize', `${a.width} × ${a.height}`, t('info.k.resolution', 'Resolution · {{mp}} MP{{ratio}}', { mp: ((a.width * a.height) / 1e6).toFixed(1), ratio: ratio.length <= 7 ? ` · ${ratio}` : '' }));
    }
    if (type === 'video' && a.durationMillis) add('clock', fmtDur(a.durationMillis), t('info.k.duration', 'Length'));
    const strokes = a.annotations?.strokes || [];
    const masks = strokes.filter(s => s.mask).length;
    if (strokes.length) add('edit-3', t('info.k.drawn', '{{n}} stroke(s){{m}}', { n: strokes.length, m: masks ? t('info.k.masked', ', {{n}} as a mask', { n: masks }) : '' }), t('info.k.drawing', 'Drawn on it'));
    // Made by a model (round 53): what with, and from what words.
    const g = a.generation;
    if (g?.model) add('zap', [g.model, g.size].filter(Boolean).join(' · '), g.references?.length
      ? t('info.k.generatedFrom', 'Generated from {{n}} reference photo(s)', { n: g.references.length })
      : t('info.k.generated', 'Generated'));
    // Its prompt has its own card in the info sheet (round 57: readable in full).
    if (a.visionNote && !(g?.prompt && String(a.visionNote).startsWith('Generated'))) add('eye', a.visionNote.slice(0, 140), t('info.k.whatsIn', 'What is in it (as an assistant saw it)'));
    if (a.derivedFrom) add('corner-up-left', t('info.k.derived', 'Made from another photo'), t('info.k.origin', 'Origin'));
  }
  if (type === 'audio') {
    if (a.durationMillis) add('clock', fmtDur(a.durationMillis), t('info.k.duration', 'Length'));
    if (a.cues?.length) {
      const tw = a.cues.reduce((n, cu) => n + words(cu.text), 0);
      add('align-left', t('info.k.transcript', '{{n}} sentences · {{w}} words', { n: a.cues.length, w: tw.toLocaleString() }), t('info.k.transcriptSub', 'Transcript (synced)'));
    } else if (plain(a.content)) add('align-left', t('info.k.transcriptWords', '{{w}} words', { w: words(a.content).toLocaleString() }), t('info.k.transcriptPlain', 'Transcript'));
    if (a.lang) add('globe', String(a.lang).toUpperCase(), t('info.k.language', 'Language'));
  }
  if (type === 'app') {
    add('box', a.workspaceId ? t('info.k.project', 'A project (files)') : t('info.k.onePage', 'One page'), t('info.k.engineSub', 'Kind · {{e}}', { e: a.engine === 'canvas' || a.appEngine === 'canvas' ? t('info.k.canvas', 'drawn (canvas)') : t('info.k.web', 'web') }));
    const st = env.appStats || null;
    if (st?.launches) add('play', t('info.k.launches', '{{n}} launch(es) · {{m}} min', { n: st.launches, m: Math.round((st.totalSeconds || 0) / 60) }), t('info.k.lastOpened', 'Last opened {{d}}', { d: st.lastOpened ? new Date(st.lastOpened).toLocaleDateString() : '—' }));
    // Round 157: an app that is a TOOL — what assistants can ask it to do (use_app).
    const acts = a.workspaceId ? (Array.isArray(a.toolActions) ? a.toolActions : []) : appActionsIn(a.content);
    if (acts.length) add('tool', t('info.k.toolFor', 'A tool for assistants'), t('info.k.toolActions', 'They can ask it: {{list}}', { list: acts.join(', ') }));
    const sd = env.sharedData || null;
    if (sd) add('database', sd.allowed ? t('info.k.dataKeys', '{{n}} saved key(s), {{s}} shared with assistants', { n: sd.keys.length, s: Object.keys(sd.data).length }) : t('info.k.dataOff', 'Assistants may not read its data'), t('info.k.data', 'Its data on this phone'));
  }
  if ((type === 'workspace' || type === 'app') && a.workspaceId && env.listFiles) {
    const files = env.listFiles(a.workspaceId) || [];
    const total = files.reduce((n, f) => n + (f.size || 0), 0);
    add('folder', t('info.k.files', '{{n}} file(s) · {{size}}', { n: files.length, size: fmtBytes(total) }), t('info.k.filesSub', 'In its workspace'));
    const by = {};
    for (const f of files) { const e = (f.path.split('.').pop() || '').toLowerCase(); if (LANG[e]) by[LANG[e]] = (by[LANG[e]] || 0) + 1; }
    const langs = Object.entries(by).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, v]) => `${k} ${v}`);
    if (langs.length) add('code', langs.join(' · '), t('info.k.languages', 'Languages'));
    if (files.some(f => /^readme\.md$/i.test(f.path))) add('file-text', 'README.md', t('info.k.readme', 'Has a README'));
  }
  if (type === 'workflow' && env.parseWorkflow) {
    const w = env.parseWorkflow(plain(a.content));
    add('list', t('info.k.steps', '{{n}} step(s)', { n: w.steps.length }), w.machine ? t('info.k.onMachine', 'On {{m}}', { m: w.machine }) : t('info.k.onPhone', 'On this phone'));
    if (w.trigger && w.trigger.kind !== 'manual') add('clock', w.trigger.label, a.routine?.approvedHash ? t('info.k.routineOn', 'Runs by itself (approved)') : t('info.k.routineOff', 'Trigger (not approved to run by itself)'));
    if (w.inputs?.length) add('sliders', w.inputs.map(x => x.name).join(', '), t('info.k.inputs', 'Asks for'));
  }
  // Everywhere: where it sits, who sees it, where it came from.
  // A server's entry (round 35 S2): whose it is and who put it there.
  if (a.serverId) {
    add('globe', env.serverName ? t('info.k.serverOwned', 'Belongs to {{name}}', { name: env.serverName }) : t('info.k.serverOwnedAny', 'Belongs to a server'), t('info.k.owner', 'Whose'));
    if (a.addedBy) add('user-plus', (env.nameOf && env.nameOf(a.addedBy)) || t('info.k.aMember', 'A member'), t('info.k.addedBy', 'Added by'));
    if (a.updatedBy && a.updatedBy !== a.addedBy) add('edit-3', (env.nameOf && env.nameOf(a.updatedBy)) || t('info.k.aMember', 'A member'), t('info.k.changedBy', 'Last changed by'));
  }
  if (a.folderId && env.folders) { const p = pathLabel(env.folders, a.folderId); if (p) add('folder', p, t('info.k.folder', 'Folder')); }
  const mode = a.access?.mode;
  add('eye', mode === 'all' ? t('info.k.accessAll', 'Every assistant') : mode === 'private' ? t('info.k.accessPrivate', 'Only the assistant that made it') : mode === 'only' ? t('info.k.accessOnly', '{{n}} chosen assistant(s)', { n: (a.access.assistants || []).length }) : t('info.k.accessDefault', 'Its maker and its conversation'), t('info.k.access', 'Who sees it (assistants)'));
  if (a.syncedFrom) add('refresh-cw', t('info.k.synced', 'Came from a linked host'), t('info.k.sync', 'Sync'));
  return out;
}
