/**
 * SKILL GUIDES — know-how an assistant reads before doing a kind of work
 * ("Building in Vexyline", "Writing workflows", or your own). Abilities
 * (tools per assistant) are the other kind of skill: services/skills/index.js.
 *
 *   Built-in: docs/skills/*.md, compiled into src/generated/skills.js.
 *   Yours: Notebook entries of type 'skill' — you or an assistant (save_skill)
 *   write them; edit them like any document.
 *
 * Format:
 *   # Title
 *   When: words, that, mean, it, applies
 *   Summary: one line
 *   Parent: Title of the guide this one branches from (optional)
 *   (the guidance, in Markdown)
 *
 * BRANCHES: a guide with a Parent is a part loaded only when the work needs
 * it (Building apps → App sound, App networking…). The index lists it under
 * its parent, so the list stays short; it still loads by itself when the
 * request clearly matches its "When" words, or with use_skill.
 *
 * The assistant sees a short index every turn; a guide the request clearly
 * matches is loaded in full, others with use_skill. Loaded guides are kept on
 * the task (continuation meta.skills), so they come back when it continues.
 */
import { BUILTIN_SKILLS } from '../../generated/skills';
import { appGetState } from '../appState';

export function parseSkill(text, id = null) {
  const t = String(text || '').replace(/\r\n/g, '\n');
  const title = (/^#\s+(.+)$/m.exec(t) || [])[1]?.trim() || 'Skill';
  const when = ((/^when:\s*(.+)$/im.exec(t) || [])[1] || '').split(/[,;]/).map(w => w.trim().toLowerCase()).filter(Boolean);
  const summary = (/^summary:\s*(.+)$/im.exec(t) || [])[1]?.trim() || '';
  const parent = (/^parent:\s*(.+)$/im.exec(t) || [])[1]?.trim() || null;
  const body = t.replace(/^#\s+.+$/m, '').replace(/^when:.*$/im, '').replace(/^summary:.*$/im, '').replace(/^parent:.*$/im, '').trim();
  return { id: id || `skill:${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, title, when, summary, parent, body };
}

/**
 * Built-in + your Notebook skills (yours win on the same title). A skill made
 * in a server's settings (artifact.serverId) counts only in THAT server's
 * rooms: pass its id (null: personal rooms — server skills left out).
 */
export function allSkills(serverId = null) {
  const mine = (appGetState().notebook?.artifacts || []).filter(a => a.type === 'skill' && a.content && (!a.serverId || a.serverId === serverId))
    .map(a => ({ ...parseSkill(a.content, a.id), mine: true, ...(a.serverId ? { server: true } : {}) }));
  const titles = new Set(mine.map(s => s.title.toLowerCase()));
  return [...mine, ...BUILTIN_SKILLS.map(s => parseSkill(s.text, s.id)).filter(s => !titles.has(s.title.toLowerCase()))];
}

const words = (text) => new Set(String(text || '').toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);

/** How well a request matches a skill: its "When" words (and title words) found in it. */
export function scoreSkill(skill, text) {
  const w = words(text);
  let score = 0;
  for (const k of skill.when) {
    if (k.includes(' ') ? String(text || '').toLowerCase().includes(k) : w.has(k) || [...w].some(x => x.startsWith(k) && x.length - k.length <= 3)) score += 1;
  }
  for (const k of words(skill.title)) if (w.has(k)) score += 0.5;
  return score;
}

/** Skills ranked for a request (best first). */
export const rankSkills = (text, list = allSkills()) => list
  .map(s => ({ s, score: scoreSkill(s, text) }))
  .sort((a, b) => b.score - a.score)
  .map(x => ({ ...x.s, score: x.score }));

/** By id or (forgiving) title. */
export function findSkill(name, list = allSkills()) {
  const q = String(name || '').trim().toLowerCase();
  if (!q) return null;
  return list.find(s => s.id.toLowerCase() === q || s.title.toLowerCase() === q)
    || list.find(s => s.title.toLowerCase().includes(q) || q.includes(s.title.toLowerCase()))
    || null;
}

/** The branches of a guide (guides whose Parent is its title). */
export const branchesOf = (skill, list = allSkills()) => list.filter(s => s.parent && s.parent.toLowerCase() === String(skill?.title || '').toLowerCase());

/** A skill entry's Markdown (save_skill). */
export const skillMarkdown = ({ title, when = [], summary = '', body = '', parent = null }) =>
  [`# ${title}`, `When: ${(Array.isArray(when) ? when : String(when).split(',')).map(x => String(x).trim()).filter(Boolean).join(', ')}`, `Summary: ${summary}`,
    ...(parent ? [`Parent: ${parent}`] : []), '', String(body).trim()].join('\n');

/**
 * A text entry (a report, a document, a note) → a skill's Markdown (round 36
 * K4): its title, "When" words from the title, the first sentence as the
 * summary, the text as the guidance.
 */
export function skillFromText(title, text) {
  const body = String(text || '').trim();
  const first = (body.replace(/^#+\s.*$/gm, '').trim().match(/^[^\n.!?]{8,160}[.!?]?/) || [''])[0].trim();
  const when = [...new Set(String(title || '').toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) || [])].slice(0, 8);
  return skillMarkdown({ title: String(title || 'Skill').slice(0, 80), when, summary: first || String(title || ''), body });
}
