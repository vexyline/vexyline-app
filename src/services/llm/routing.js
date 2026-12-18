/**
 * PER-TASK MODEL CHOICE — token economy for assistants with several models.
 *
 * An assistant's "Answers with" list is a fallback chain: #1 answers, #2 if
 * #1 fails… With TWO OR MORE models, this module also lets the TASK pick
 * which one goes first:
 *
 *   light   running a saved workflow, a simple command, "yes / continue /
 *           send 10 more", a greeting → the LIGHTEST model first
 *   heavy   a document, editing code, a long analysis → the STRONGEST first
 *   normal  everything else → the user's order, unchanged
 *
 * Nothing is dropped: the reordered list is still the whole chain, so a
 * failure still falls through to the others. A light model that finds the
 * job harder than it looked calls ask_stronger_model (contextManager) before
 * it has changed anything, and the next model in the chain takes the turn.
 *
 * Decided locally, instantly (patterns, no model call). Pure: no app imports.
 */

// Size from the model's name. 1 = light (cheap, fast), 2 = normal, 3 = strong.
const LIGHT = /(\bmini\b|\bnano\b|haiku|flash|\blite\b|\bsmall\b|\btiny\b|instant|turbo-3\.5|gpt-3\.5|\b[1-9](\.\d)?b\b|\b1[0-4]b\b|gemma|phi-?\d|qwen.?\d?.?[0-9.]*-?[0-7]b|llama.?3\.[12].?[1-8]b|mistral-?7b|ministral|e[24]b)/i;
const STRONG = /(opus|\bo1\b|\bo3\b(?!-mini)|\bo4\b(?!-mini)|-pro\b|\bpro\b|ultra|large|405b|\b[2-9]\d\db\b|\b[7-9]\db\b|deepseek-r1|reasoner|grok-[3-9](?!.*mini)|gpt-5(?!.*(mini|nano))|gpt-4\.5|mythos|fable)/i;

export const WEIGHTS = ['auto', 'light', 'normal', 'strong'];
const VALUE = { light: 1, normal: 2, strong: 3 };

/**
 * A tier's size. `tier.weight` (the user's override) wins; a model on the
 * device counts as light; otherwise the model's name decides.
 */
export function modelWeight(tier, connection = null, localLabel = null) {
  if (tier?.weight && VALUE[tier.weight]) return VALUE[tier.weight];
  if (tier?.connectionId === 'local') return 1;
  const name = String(tier?.model || connection?.model || localLabel || '').toLowerCase();
  if (!name) return 2;
  if (LIGHT.test(name)) return 1;
  if (STRONG.test(name)) return 3;
  return 2;
}

export const weightName = (w) => (w <= 1 ? 'light' : w >= 3 ? 'strong' : 'normal');

// "yes", "ok", "continue", "send 10 more", "next", "again", "thanks"…
const SHORT_REPLY = /^\s*(y(es|ep|eah)?|ok(ay)?|sure|go( ahead)?|do it|continue|next|more|again|thanks?( you)?|thx|ty|s[ií]|dale|vale|listo|gracias|sigue|contin[uú]a|да|ок|ага|давай|продолжай|спасибо|далее|дальше)\b[\s.!,]*$/i;
const MORE = /\b(send|show|give|next|another|more|otr[ao]s?|m[aá]s|siguientes?|ещ[её]|следующ\w*|пришли|покажи)\b.{0,30}\b(\d+|more|images?|photos?|pictures?|fotos?|im[aá]genes|фото\w*|картин\w*)\b/i;
const RUN_SAVED = /\b(run|start|launch|execute|resume|ejecuta|corre|lanza|запусти|выполни|продолжи)\b.{0,40}\b(workflows?|routines?|rutinas?|воркфлоу|рутин\w*)\b/i;
const SIMPLE_CMD = /\b(run|execute|ejecuta|запусти|выполни)\b.{0,12}(`[^`]{1,80}`|\b(ls|pwd|whoami|uptime|df|du|date|git (status|pull|log)|npm (test|run \w+)|ping \w+)\b)/i;
const GREETING = /^\s*(hi|hello|hey|hola|buenas|привет|здравствуй\w*|good (morning|evening|afternoon))\b[\s!.,]*\S{0,20}$/i;

const HEAVY = /\b(write|draft|compose|create|generate|prepare|make)\b.{0,40}\b(report|article|essay|guide|plan|document|story|chapter|proposal|tutorial|lesson|spec|analysis)\b|\b(refactor|architect\w*|design (a|the)|analy[sz]e|compare|in (depth|detail)|step by step|prove|debug|investigate|review (the|my|this) (code|repo|project)|optimi[sz]e)\b|\b(анализ\w*|сравни|подробно|напиши.{0,30}(отч[её]т|стать|план)|analiza|compara|en detalle)\b/i;

/**
 * How heavy this turn looks. `groups` are the tool groups intent.js chose.
 * → { weight: 'light'|'normal'|'heavy', reason } — reason is an id the UI translates
 *   (document long analysis code photo workflow command more short greeting)
 */
export function turnWeight(text = '', { groups = [], images = 0, wantsDocument = false } = {}) {
  const t = String(text || '').trim();
  const g = new Set(groups);
  if (wantsDocument || g.has('documents')) return { weight: 'heavy', reason: 'document' };
  if (t.length > 900) return { weight: 'heavy', reason: 'long' };
  if (HEAVY.test(t)) return { weight: 'heavy', reason: 'analysis' };
  if (g.has('maps') && /\b(edit|change|fix|refactor|implement|add|rewrite)\b/i.test(t)) return { weight: 'heavy', reason: 'code' };
  if (images) return { weight: 'normal', reason: 'photo' };
  if (t.length <= 220) {
    if (RUN_SAVED.test(t)) return { weight: 'light', reason: 'workflow' };
    if (SIMPLE_CMD.test(t)) return { weight: 'light', reason: 'command' };
    if (MORE.test(t)) return { weight: 'light', reason: 'more' };
  }
  if (t.length <= 40 && SHORT_REPLY.test(t)) return { weight: 'light', reason: 'short' };
  if (GREETING.test(t)) return { weight: 'light', reason: 'greeting' };
  return { weight: 'normal', reason: null };
}

/**
 * The chain, reordered for this turn. Stable: equal sizes keep the user's
 * order. → { tiers, routed: bool, weight, reason, first: index in the
 *           user's list of the tier that goes first }
 *
 * `info(tier)` → { connection, localLabel } (to read the model's name).
 */
export function routeTiers(tiers, turn, { enabled = true, info = () => ({}) } = {}) {
  const list = Array.isArray(tiers) ? tiers : [];
  const none = { tiers: list, routed: false, weight: turn?.weight || 'normal', reason: turn?.reason || null, first: 0 };
  if (!enabled || list.length < 2 || !turn || turn.weight === 'normal') return none;
  const sized = list.map((tr, i) => {
    const { connection, localLabel } = info(tr) || {};
    return { tr, i, w: modelWeight(tr, connection, localLabel) };
  });
  // All the same size: nothing to choose between.
  if (sized.every(x => x.w === sized[0].w)) return none;
  const sorted = sized.slice().sort((a, b) => (turn.weight === 'light' ? a.w - b.w : b.w - a.w) || a.i - b.i);
  const firstPick = sorted[0];
  if (firstPick.i === 0) return none;   // the user's #1 is already the right size
  // Only the FIRST changes; the rest keep the user's order (they are fallbacks).
  const rest = list.filter((_, i) => i !== firstPick.i);
  return { tiers: [firstPick.tr, ...rest], routed: true, weight: turn.weight, reason: turn.reason, first: firstPick.i };
}

/** Tools that only READ: a light model may still hand over after these. */
export const READ_ONLY_TOOLS = new Set([
  'tool_help', 'need_tools', 'app_help', 'list_artifacts', 'read_artifact', 'read_investigation_notes',
  'recall_ref', 'find_tasks', 'recall_facts', 'recall_message', 'recall_steps', 'open_material',
  'map_index_status', 'map_overview', 'map_find', 'map_open', 'map_symbol', 'map_related', 'map_path', 'code_context',
  'list_inspected_sources', 'read_file', 'grep', 'glob', 'explore', 'web_search', 'wikipedia_search', 'wikipedia_article', 'read_page',
  'list_workspaces', 'list_workflows', 'plan_workflow', 'list_continuations', 'workspace_history',
  'read_command_output', 'search_command_output', 'list_secrets', 'use_skill', 'look_again',
  'list_images', 'describe_marks', 'show_images',
]);
