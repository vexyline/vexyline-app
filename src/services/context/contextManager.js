import { t as tx } from '../../i18n';
/**
 * contextManager — assembles a prompt, runs it against whoever holds the role,
 * and records what happened.
 *
 * Assembly is decoupled from which model answers: capabilities decide the
 * budget, never the model name. A 4k on-device model and a 200k hosted one run
 * this exact code.
 *
 * - The system prompt is compiled from the assistant's blueprint at run time
 *   (systemPromptFor), so app rules reach every assistant without migration.
 * - Knowledge pass: the assistant's knowledge scope (app manual, its own
 *   notebook entries, attached artifacts) is searched ONCE per turn and
 *   trimmed per provider to a share of that provider's window.
 * - Follow-ups: a short message ("and how do I delete it?") retrieves nothing
 *   on its own, so the previous user message is added to the search query.
 * - The assistant's own connection is tried first (connectionId), then local.
 *   Connections that failed before the one that answered are stored on the
 *   snapshot as `attempts`.
 * - After a successful turn, the memory writer updates notes in the background.
 *
 * Every turn produces a snapshot, including a failed one.
 */
import { restoreWorkingSet, saveWorkingSet, projectInstructions } from '../coding/session';
import { workingSetBudget } from '../../../packages/vexy-agent/src/contextPolicy';

// What the explorer sub-agent may use: only reading and searching.
const EXPLORE_TOOLS = new Set(['grep', 'glob', 'read_file', 'map_overview', 'map_find', 'map_open', 'map_symbol', 'map_related', 'map_path', 'code_context', 'list_workspaces']);
import { STRATEGIES, makeSummarizer } from './strategies';
import { rulesFor, buildSystem, buildTools } from './injectors';
import { makeBudget } from './budget';
import { recordExchange } from './memoryWriter';
import { withRole, connectionLabel, connectionById } from '../llm/registry';
import { turnWeight, routeTiers, READ_ONLY_TOOLS } from '../llm/routing';
import { errorSummary } from '../llm/errors';
import { runAgent } from './agent';
import { compactHistory } from './compact';
import { selectGroups, allowedInjectors, GROUPS, capabilityMap } from './intent';
import { appGetState } from '../appState';
import { listMaterial, pinMaterial } from '../../db/material';
import { listMessages } from '../../db/messages';
import { recentWork } from '../../db/snapshots';
import { readFacts } from '../../db/facts';
import { queueWindow } from '../../db/queue';
import { isContinueRequest, prepareProjectContinuation } from './projectContinuation';
import { mcpServersFor } from './injectors/mcp';
import { finishTurn, recordToolResult, relatedTasks, resolveContinue } from './taskContinuity';

/**
 * A reply's timeline: preparation (ours — and how much of it was the
 * database busy with background work), then per model call: request →
 * headers (network + provider queue), headers → first chunk (the model
 * thinking), streaming (how many chunks: 1 for a long answer = buffered).
 */
/**
 * A reply without tools. If it comes back EMPTY because it hit the length
 * limit (a reasoning model thinking through the whole budget), once more
 * with 4× the room; still empty → say so instead of a blank bubble.
 */
async function generatePlain(provider, req, { onToken, signal, onActivity }) {
  let out = await provider.generate(req, { onToken, signal });
  const cutEmpty = (o) => !String(o?.text || '').trim() && /max|length/i.test(String(o?.stopReason || o?.meta?.stopReason || ''));
  if (cutEmpty(out)) {
    onActivity?.(tx('steps.theReplyRanOutOf', 'The reply ran out of room while thinking — giving it more'));
    out = await provider.generate({ ...req, maxTokens: Math.min((req.maxTokens || 4096) * 4, 16000) }, { onToken, signal });
    if (cutEmpty(out)) out = { ...out, text: '(The model used its whole reply budget before answering. Ask it to continue, or choose a model with a larger output limit.)' };
  }
  return out;
}

function timelineOf({ started, preparedAt, rounds, finishedAt }) {
  const prep = preparedAt ? preparedAt - started : null;
  const q = preparedAt ? queueWindow(started, preparedAt) : null;
  return {
    prepareMs: prep,
    prepareBackgroundMs: q ? q.backgroundMs : null,
    prepareDbBusy: q ? Object.entries(q.byLabel).filter(([, v]) => v > 20).map(([k, v]) => ({ label: k, ms: v })) : [],
    rounds: rounds.map(r => ({
      toHeadersMs: r.sentAt && r.headersAt ? r.headersAt - r.sentAt : null,
      toFirstChunkMs: r.sentAt && r.firstChunkAt ? r.firstChunkAt - r.sentAt : null,
      streamMs: r.firstChunkAt && r.doneAt ? r.doneAt - r.firstChunkAt : null,
      chunks: r.chunks || 0,
      bytes: r.bytes || 0,
      tools: r.tools || [],
      buffered: (r.chunks || 0) <= 1 && (r.bytes || 0) > 400,
    })),
    totalMs: finishedAt - started,
  };
}
import { search as searchKnowledge, knowledgeScopeFor } from '../rag';
import { saveSnapshot } from '../../db/snapshots';
import { generateLocalId } from '../../utils/guestId';
import { systemPromptFor } from '../../features/assistants/blueprint';
import { RULES_VERSION } from '../../features/assistants/rules';

const KNOWLEDGE_HITS = 6;

const SHORT_QUERY_WORDS = 8;

// Greetings, thanks, one-word replies: nothing to look up, and looking
// anyway cost a search (and, with an embedder, a network round trip) on
// every message.
const SMALL_TALK = /^(hi|hey|hello|yo|hola|salut|ciao|privet|привет|good (morning|evening|night)|thanks|thank you|ok|okay|yes|no|sure|cool|nice|gracias|merci|spasibo|спасибо|dzięki|давай|ага)[\s!.,…)]*$/i;

/** Is this message worth searching the manual and documents for? */
export function worthLookingUp(text = '') {
  const t = String(text).trim();
  if (!t || SMALL_TALK.test(t)) return false;
  if (t.endsWith('?')) return true;
  const words = (t.match(/\S+/g) || []).length;
  return words >= 3 || t.length >= 16;
}

/**
 * The text to search with. The current message alone, unless it is short —
 * then the previous user message is prepended, because a follow-up leans on
 * it ("and on Android?"). `history` is newest first.
 */
export function knowledgeQuery(turnMessages, history = []) {
  const current = (turnMessages || []).map(m => m.originalText || '').join('\n').trim();
  const words = current.split(/\s+/).filter(Boolean).length;
  if (words >= SHORT_QUERY_WORDS) return current;
  const prev = history.find(m => m.role !== 'assistant' && m.originalText?.trim());
  return prev ? `${prev.originalText.trim()}\n${current}` : current;
}

/** Search once per turn; reused across provider fallbacks. Never throws. */
export async function findKnowledge({ assistant, turnMessages, history, roomId = null }) {
  // The assistant's own scope (manual, its notebook entries) plus documents
  // attached to THIS room — for every memory strategy except 'none'. Room
  // documents used to be searched only under 'persistent'.
  const own = knowledgeScopeFor(assistant);
  const withRoom = roomId && assistant?.contextStrategy !== 'none';
  const scope = own || withRoom
    ? { ...(own || { assistantId: assistant?.id }), ...(withRoom ? { roomId } : {}) }
    : null;
  if (!scope) return [];
  const query = knowledgeQuery(turnMessages, history);
  if (query.length < 3) return [];
  try {
    return await searchKnowledge(query, { scope, limit: KNOWLEDGE_HITS });
  } catch (e) {
    console.warn('[context] knowledge', e?.message);
    return [];
  }
}

/**
 * How many characters the whole system prompt may use: a share of the
 * window, floor and ceiling so a 200k model doesn't get 40k of instructions
 * and a 4k model still gets its persona.
 */
export const instructionBudget = (capabilities) => Math.max(
  1200,
  Math.min(6000, Math.floor((capabilities.contextWindow || 4096) * 0.10) * 4),
);

/**
 * Reference material is scaled to the QUESTION: a three-word message gets at
 * most one passage, a real question gets the full share. Retrieval used to
 * hand six passages (up to 6k chars) to "hi, how are you?".
 */
function fitKnowledge(hits, capabilities, queryChars = 400) {
  const ctxWindow = capabilities.contextWindow || 4096;
  const share = queryChars < 25 ? 0.25 : queryChars < 60 ? 0.6 : 1;
  const maxChars = Math.floor(Math.min(6000, Math.floor(ctxWindow * 0.2) * 4) * share);
  const out = [];
  let used = 0;
  for (const h of hits) {
    if (used + h.text.length > maxChars) {
      if (!out.length) out.push({ ...h, text: h.text.slice(0, maxChars) });
      break;
    }
    out.push(h);
    used += h.text.length;
  }
  return out;
}

export async function assembleContext({
  assistant, roomId, turnMessages, capabilities, retrieval, history, memory = [],
  timeZone, summarize, multiparty = false, knowledge, images = null, userId = null,
  onActivity, onStep, aside = null, continuation = null,
}) {
  const name = assistant?.contextStrategy || 'session';
  const strategy = STRATEGIES[name] || STRATEGIES.session;
  const budget = makeBudget(capabilities.contextWindow, {
    reserveOut: Math.min(capabilities.maxOutput || 1024, 2048),
  });
  const requestedText = (turnMessages || []).map(m => m.originalText || '').join(' ');
  const continuing = isContinueRequest(requestedText);

  // runTurn looks knowledge up once and passes it in; this path is for
  // callers that assemble context directly.
  // Knowledge, facts and the room's material don't depend on each other:
  // asked for AT ONCE (they used to wait on each other in the queue, one
  // after another, before every reply).
  const [hits, facts, material, recentRows, previousWork] = await Promise.all([
    knowledge ?? (continuing ? [] : findKnowledge({ assistant, turnMessages, history, roomId })),
    // All live facts are read (cheap, indexed); the facts injector sends only
    // the few relevant to this message (tiers) — recall_facts for the rest.
    assistant?.id ? readFacts({ assistantId: assistant.id, roomId, userId, limit: 200 }).catch(() => []) : [],
    roomId ? listMaterial(roomId, { limit: 12 }).catch(() => []) : [],
    roomId ? listMessages(roomId, { limit: 30 }).catch(() => []) : [],
    // What the previous replies DID (their steps) — injectors/previousWork.
    roomId ? recentWork(roomId, { limit: 2 }).catch(() => []) : [],
  ]);
  // Entries forwarded here recently (named directly; forwarded.js).
  // Entries SHARED here recently — forwarded or attached as files.
  const forwardedHere = (recentRows || [])
    .flatMap(m => (m.attachments || []).filter(a => a.type === 'artifact' && a.artifactId)
      .map(a => ({ id: a.artifactId, title: a.title, from: m.displayName, how: m.forwarded ? 'forwarded' : 'attached' })))
    .slice(0, 5);
  const turnChars = (turnMessages || []).reduce((n, m) => n + (m.originalText || '').length, 0);
  const fitted = fitKnowledge(hits, capabilities, turnChars);
  const turnText = requestedText;
  const isContinue = continuing;
  if (isContinue) {
    history = (history || []).filter(m => !/^\s*↪\s*Forwarded/i.test(m.originalText || ''));
  }

  // L2 facts (db/facts.js): global ones included, so an assistant sees what
  // other assistants confirmed. Loaded here because system() is synchronous.
  const ctx = {
    assistant: { ...assistant, memory }, roomId, userId, timeZone, knowledge: fitted, images, facts, aside,
    turnText, continuation, isContinue,
    forwarded: isContinue ? [] : forwardedHere,
    previousWork,
    // The conversation as it happened (round 74): which photos were sent when — recent_references and
    // view_image's "recent" take the last ones from here (injectors/images.js recentPhotoIds).
    turnMessages: turnMessages || [], recentRows: recentRows || [],
    // How much of a Notebook entry one read returns: ~⅓ of the context,
    // capped (read_artifact). Most documents fit whole.
    readChars: Math.max(8000, Math.min(60000, Math.floor((capabilities?.contextWindow || 32768) * 4 * 0.33))),
  };
  // Tools first: their rules belong in the system prompt only when the
  // provider will actually be offered them.
  // What this message needs (services/context/intent.js): core + matching
  // groups. The rest is loadable mid-turn via need_tools.
  // What models already read and found in this room (db/material.js) — the
  // list only; bodies come through open_material.
  ctx.material = material;
  // The thread this turn belongs to: other threads of this assistant that
  // share its words (headlines; find_tasks opens one), or — for an
  // ambiguous "continue" — the threads to ask about.
  if (isContinue && !continuation && roomId && assistant?.id) {
    const r = await resolveContinue({ roomId, assistantId: assistant.id, text: turnText }).catch(() => null);
    ctx.continueChoices = r?.ambiguous ? r.alternatives : null;
  }
  ctx.relatedTasks = assistant?.id && !aside && worthLookingUp(turnText)
    ? await relatedTasks({ assistantId: assistant.id, roomId, text: `${turnText} ${continuation?.objective || ''}`, exclude: continuation?.id }).catch(() => [])
    : [];
  const otherAssistants = (appGetState().contacts?.contacts || [])
    .filter(c => c.type === 'assistant' && c.id !== assistant?.id).map(c => c.name);
  const mcpNames = mcpServersFor(assistant).map(x => x.name || x.id);
  const groups = selectGroups(turnText, { images, assistant, otherAssistants, mcpNames });
  if (continuation?.kind === 'investigation') groups.add('notebook');
  // Restore the thread: the tool groups its earlier turns used come back
  // with it, so "now add tests" in a coding thread has the code tools.
  for (const g of continuation?.meta?.groups || []) {
    if (g === 'vision' || (g === 'commands' && assistant?.commands !== true)) continue;
    if (GROUPS[g]) groups.add(g);
  }
  if (isContinue) {
    if (continuation?.kind === 'investigation') { groups.add('notebook'); groups.add('research'); groups.add('maps'); }
    else { groups.add('scripts'); groups.add('maps'); }
  }
  // A spirit also gets the room's MAP (requests → answers → documents), the
  // same way a regular assistant can navigate it — not only the transcript.
  if (aside?.transcript) groups.add('maps');
  // Something was forwarded here: the Notebook tools come with it (read_artifact).
  if (forwardedHere.length && !isContinue) groups.add('notebook');
  ctx.groups = groups;
  ctx.allowed = allowedInjectors(groups);
  // CODING (packages/vexy-agent): the task's working set (files already read,
  // their CURRENT text) and the project's own instructions — the next turn
  // starts where this one stopped, no re-reading.
  if (['maps', 'apps', 'scripts'].some(g => groups.has(g))) {
    const wsId = continuation?.workspaceId || null;
    const [set, instr] = await Promise.all([
      restoreWorkingSet(continuation, { maxChars: workingSetBudget(Math.round((capabilities.contextWindow || 8192) * 3.2 * 0.8)) }).catch(() => null),
      projectInstructions(wsId).catch(() => null),
    ]);
    ctx.workingSet = set;
    ctx.projectInstructions = instr;
  }
  const tools = buildTools(ctx, capabilities);
  ctx.toolsOffered = tools.length > 0;
  const { system, dropped } = buildSystem(systemPromptFor(assistant), ctx, {
    maxChars: instructionBudget(capabilities),
  });
  if (__DEV__ && dropped.length) console.log('[context] instructions over budget, dropped:', dropped.join(', '));
  budget.take('system', system);

  // Compact now, expand on demand (compact.js): with tools, long old
  // messages become a head + recall handle instead of verbatim text.
  let compacted = [];
  if (ctx.toolsOffered) ({ history, compacted } = compactHistory(history));

  turnMessages.forEach(m => budget.take('turn', m.originalText || ''));

  const { messages, pointers: basePointers } = await strategy({
    roomId, turnMessages, budget, retrieval, assistant, history, multiparty,
    // One summariser per room, cached, running on the 'intent' role so
    // background compression never spends a hosted provider's budget.
    summarize: summarize || makeSummarizer({ roomId, onActivity, onStep, assistant }),
  });
  const pointers = compacted.length ? { ...basePointers, compacted } : basePointers;

  // The capability map: what this assistant CAN do, visible before it decides
  // (services/context/intent.js). Only when tools are offered.
  const withMap = tools.length ? `${system}\n\n${capabilityMap(groups, { commands: assistant?.commands === true, mcpNames })}` : system;

  return {
    messages: [{ role: 'system', content: withMap }, ...messages],
    // The ONE tool-result budget: paging tools size to it, the agent caps at it.
    resultChars: ctx.readChars,
    tools,
    ctx,          // for loading more tool groups mid-turn (need_tools)
    groups: [...groups],
    system,
    budget,
    strategy: name,
    // Knowledge hits join the strategy's own chunk ids: resolvePointers reads
    // `chunkIds`, and a chunk is a chunk whichever pass found it.
    pointers: {
      ...pointers,
      memoryIds: memory.map(m => m.id),
      chunkIds: [...new Set([...(pointers?.chunkIds || []), ...fitted.map(k => k.id)])],
    },
  };
}

// The user asked for a write-up: the last tool round may still start one.
const WANTS_DOCUMENT = /\b(report|document|write[- ]?up|article|essay|guide|summary|summari[sz]e|draft|chapter|script|screenplay|story|отч[её]т|документ|статью|эссе|informe|documento)\b/i;

/**
 * How it got here: every step, which model, what went in and out — the
 * same record for a finished reply and for one the user stopped.
 */
function traceOf({ aside, preSteps, localSteps, out, connection, started, stopped = false }) {
  return [
    // A spirit's view of the room it was asked in (Message info shows it).
    ...(aside?.transcript ? [{
      kind: 'aside', title: aside.title || null,
      messages: aside.transcript.split('\n').length,
      first: aside.transcript.split('\n')[0]?.slice(0, 90) || '',
      last: aside.transcript.split('\n').slice(-1)[0]?.slice(0, 90) || '',
    }] : []),
    ...preSteps,
    ...localSteps,
    ...(out.toolLog || []).map(tl => ({
      kind: 'tool', name: tl.name, args: tl.args, ok: tl.ok, ms: tl.ms, outChars: tl.resultChars,
      cached: tl.cached, detail: tl.detail, trail: tl.trail, ...(tl.refId ? { refId: tl.refId } : {}),
    })),
    ...(stopped && out.interrupted ? [{ kind: 'interrupted', name: out.interrupted.name, args: out.interrupted.args, ms: out.interrupted.ms, ok: false }] : []),
    stopped
      ? { kind: 'stopped', model: out.meta?.model || connection?.model || null, connectionId: connection?.id || null, ms: Date.now() - started, rounds: out.rounds || 0, usage: out.usage || null, outChars: out.streamedChars || 0 }
      : {
        kind: 'answer', model: out.meta?.model || connection.model || null, connectionId: connection.id,
        ms: Date.now() - started, rounds: out.rounds || 1,
        inChars: out.finalChars || null, outChars: (out.text || '').length,
        usage: out.usage || null,
      },
  ];
}

/**
 * One assistant turn, end to end.
 *
 * `onToken(delta, full)` matches the on-device contract on every path — see
 * executorchService: `full` is authoritative, never accumulate `delta`.
 *
 * Returns { text, usage, snapshot }.
 */
export async function runTurn({
  role = 'chat',
  assistant, roomId, messageId, turnMessages, userId = null,
  retrieval, history, memory, timeZone, summarize, multiparty = false,
  onToken, signal, jobId, stepId,
  onActivity, onDocumentStart, onDocumentToken, onDocumentCancel, onDocumentDone, toolStep, onStepEnd, onCard, onAttach, onAttachFiles, onNarration, takeInput,
  images = null,      // [{ uri, mime }] for look_again
  requestedAt = null, // when the user pressed send (the timeline starts there)
  aside = null,       // spirit turns: { title, transcript } of the room it's asked about
  preSteps = [],      // steps that ran before this turn (e.g. vision), for the trace
}) {
  const started = Date.now();
  const snapshotId = `snap_${generateLocalId()}`;
  // How much of the answer had streamed when a turn is stopped.
  let streamed = 0;
  const streamedChars = () => streamed;
  const userOnToken = onToken;
  // eslint-disable-next-line no-param-reassign
  onToken = (delta, full) => { streamed = (full ?? '').length || streamed; userOnToken?.(delta, full); };
  const textForContinuation = (turnMessages || []).map(m => m.originalText || '').join(' ');
  const continuation = role === 'chat' && !aside
    ? await prepareProjectContinuation({ roomId, assistantId: assistant?.id, text: textForContinuation,
      messageId: turnMessages?.[0]?.id || messageId })
    : null;
  // Preparation steps (lookup, summarising) — part of the wait, so part of
  // the record the user can read.
  const localSteps = [];
  let preparedAt = null;
  const loadedLater = new Set();   // groups loaded mid-turn by need_tools
  let assembled = null;
  let active = null;               // { connection, capabilities } of the provider being asked

  // Looked up ONCE per turn (reused across provider fallbacks). It is local
  // but not instant, so it is announced and recorded like any other step —
  // this was part of the silent wait before an answer started.
  const turnText = (turnMessages || []).map(m => m.originalText || '').join(' ');
  const lookupScope = !isContinueRequest(turnText)
    && !!(knowledgeScopeFor(assistant) || roomId) && worthLookingUp(turnText);
  const lookupAt = Date.now();
  if (lookupScope) onActivity?.(tx('steps.lookingThingsUp', 'Looking things up'));
  const knowledge = lookupScope
    ? await findKnowledge({ assistant, turnMessages, history, roomId })
    : [];
  if (lookupScope) {
    const where = [...new Set(knowledge.map(h => [h.title, h.heading].filter(Boolean).join(' › ')))];
    localSteps.push({
      kind: 'lookup', ms: Date.now() - lookupAt, hits: knowledge.length,
      outChars: knowledge.reduce((n, h) => n + h.text.length, 0),
      // What it actually read, for the steps list and Message info.
      titles: where.slice(0, 6),
    });
    // Say what was found, not just that something was looked for.
    onActivity?.(knowledge.length
      ? `Read ${knowledge.length} passage${knowledge.length === 1 ? '' : 's'}: ${where.slice(0, 2).join('; ')}`
      : 'Nothing relevant found');
  }

  // PER-TASK MODEL (services/llm/routing): with 2+ models, a light turn
  // (run a saved workflow, "send 10 more") starts on the lightest one, a
  // heavy one on the strongest. The rest of the chain stays as fallbacks.
  const route = routeTiers(assistant?.models, turnWeight(turnText, {
    groups: [...selectGroups(turnText, { images, assistant, mcpNames: mcpServersFor(assistant).map(x => x.name || x.id) })],
    images: images?.length || 0,
  }), {
    enabled: assistant?.routeByTask !== false && role === 'chat',
    // A model on the device counts as light (routing.modelWeight); a provider's by its model name.
    info: (tr) => ({ connection: tr.connectionId === 'local' ? null : connectionById(tr.connectionId) }),
  });
  let firstTry = true;      // ask_stronger_model is offered to the routed (light) model only
  let escalated = null;     // { reason } once it handed the turn over

  try {
    return await withRole(role, async (provider, connection, attempts) => {
      const capabilities = provider.capabilities();
      active = { connection, capabilities };
      const mayEscalate = firstTry && route.routed && route.weight === 'light';
      firstTry = false;

      // Reassembled per provider: falling back from a 200k model to a 4k one
      // with the first provider's prompt would just overflow the window.
      assembled = await assembleContext({
        images,
        aside,
        userId,
        onActivity,
        onStep: (st) => localSteps.push(st),
        assistant, roomId, turnMessages, capabilities, knowledge,
        retrieval, history, memory, timeZone, summarize, multiparty, continuation,
      });

      // Say what the wait is: the request is out and the model is thinking.
      // (Before, the last step's label — often "Nothing relevant found" —
      // just sat there, looking like something was stuck.)
      onActivity?.(tx('steps.asking', 'Asking {{p1}}…', { p1: connectionLabel(connection) || 'the model' }));
      // Preparation ends here: everything before this is on OUR side.
      preparedAt = Date.now();

      // With tools: the agent loop (search, read, document mode). Without:
      // one generation, exactly as before. (The assistant's model override
      // is applied by withRole to its own connection only — never here, or a
      // fallback provider would be asked for another provider's model.)
      const model = null;
      // The light model may hand the turn to a stronger one — only while it
      // has done nothing but read (a command run twice is not a saving).
      const ESCALATE = mayEscalate ? {
        name: 'ask_stronger_model',
        description: 'Hand this whole request to a stronger model when it is harder than it looked (long reasoning, writing, code changes). Only before you have changed anything; give a one-line reason.',
        parameters: { type: 'object', properties: { reason: { type: 'string' } } },
        activity: () => tx('steps.handingToStronger', 'Handing this to a stronger model'),
        run: async (args, turn) => {
          const acted = (turn?.used?.() || []).filter(n => !READ_ONLY_TOOLS.has(n) && n !== 'ask_stronger_model');
          if (acted.length) return `Too late to hand over: you already used ${acted.join(', ')}. Finish the task yourself.`;
          escalated = { reason: String(args?.reason || '').slice(0, 200) || null };
          throw Object.assign(new Error('escalate'), { escalate: true, detail: escalated.reason });
        },
      } : null;
      const out = assembled.tools.length
        ? await runAgent({
            provider,
            messages: assembled.messages,
            tools: ESCALATE ? [...assembled.tools, ESCALATE] : assembled.tools,
            toolResultChars: assembled.resultChars,
            maxTokens: capabilities.maxOutput,
            longMaxTokens: capabilities.maxLongOutput || capabilities.maxOutput,
            model,
            onToken, onActivity, onDocumentStart, onDocumentToken, onDocumentCancel, onDocumentDone, toolStep, onStepEnd, onCard, onAttach, onAttachFiles, onNarration, takeInput,
            signal,
            // One request may use ~80% of the window (≈3.2 chars per token).
            requestChars: Math.round((capabilities.contextWindow || 8192) * 3.2 * 0.8),
            connectionId: connection.id,
            // Agentic work (workspace, code, commands) gets more rounds; the last
            // round may start a document only when one was asked for.
            // Coding needs room: with the working set a round costs little, so a
            // task can take many small steps (search → read → edit → check).
            maxSteps: assembled.ctx.workingSet ? 24 : assembled.groups.some(g => ['scripts', 'commands', 'maps', 'apps'].includes(g)) ? 16 : 8,
            // Building / coding keeps going while it still writes, edits and checks — no "say continue".
            autoContinue: assembled.ctx.workingSet ? 3 : assembled.groups.some(g => ['apps', 'scripts'].includes(g)) ? 2 : 0,
            finalDocument: WANTS_DOCUMENT.test(assembled.ctx.turnText || ''),
            // The coding engine: files read stay current and in view; an explorer
            // sub-agent searches with the read-only tools in its own context.
            workingSet: assembled.ctx.workingSet || null,
            subTools: assembled.ctx.workingSet ? assembled.tools.filter(t => EXPLORE_TOOLS.has(t.name)) : null,
            // Every tool result is kept by the task under a stable id (recall_ref).
            onToolDone: (r) => recordToolResult(assembled.ctx.continuation?.id || null, r),
            // Groups this turn didn't load, one line each; need_tools loads
            // them (their tools AND rules) for the next round.
            roomId, assistantId: assistant?.id || null,
            moreGroups: Object.entries(GROUPS)
              .filter(([name]) => !assembled.groups.includes(name) && name !== 'vision')
              .filter(([name]) => name !== 'commands' || assistant?.commands === true)
              .filter(([name]) => name !== 'mcp' || mcpServersFor(assistant).length > 0)
              .map(([name, g]) => ({ name, line: g.line })),
            loadGroups: (names) => {
              const ids = allowedInjectors(new Set(names));
              [...assembled.ctx.allowed].forEach(id => ids.delete(id));
              names.forEach(n => loadedLater.add(n));
              return { tools: buildTools(assembled.ctx, capabilities, { only: ids }), rules: rulesFor(assembled.ctx, ids) };
            },
          })
        : await generatePlain(provider, { messages: assembled.messages, maxTokens: capabilities.maxOutput, model }, { onToken, signal, onActivity });

      // The working set goes with the task (paths + ranges): "continue" resumes with it.
      if (assembled.ctx.workingSet) saveWorkingSet(assembled.ctx.continuation?.id || continuation?.id || null, assembled.ctx.workingSet);
      const snapshot = {
        id: snapshotId,
        messageId,
        roomId,
        assistantId: assistant?.id || null,
        connectionId: connection.id,
        provider: connection.kind,
        model: out.meta?.model || capabilities.model || null,
        strategy: assembled.strategy,
        rulesVersion: RULES_VERSION,
        systemPrompt: assembled.system,
        // Web sources are the one thing stored as copies (url + title): a
        // page can change or vanish, and the record must say what was read.
        pointers: {
          ...assembled.pointers,
          ...(out.sources?.length ? { sources: out.sources } : {}),
          ...(out.toolLog?.length ? { tools: out.toolLog } : {}),
          // How it got here: every step, which model, what went in and out.
          // Which instruction/tool groups the message pointed at, and which
          // the model loaded later (Message info → How it got here).
          intent: { groups: assembled.groups, loadedLater: [...loadedLater] },
          // Which model the task picked, and why (Message info → How it got here).
          ...(route.routed || escalated ? { route: { weight: route.weight, reason: route.reason, routed: route.routed, escalated } } : {}),
          // Where the time went, ours vs the provider's (see Message info → Timeline).
          // Sources the answer cited proved useful: keep them longer.
          ...(pinMaterial(roomId, (out.sources || []).map(x => x.url).filter(Boolean)).catch(() => {}) && {}),
          timeline: timelineOf({ started: requestedAt || started, preparedAt, rounds: out.roundTimings || [], finishedAt: Date.now() }),
          trace: traceOf({ aside, preSteps, localSteps, out, connection, started }),
        },
        budget: assembled.budget.report(),
        usage: out.usage,
        latencyMs: Date.now() - started,
        attempts,
        createdAt: new Date().toISOString(),
        jobId: jobId ?? null,
        stepId: stepId ?? null,
      };
      saveSnapshot(snapshot).catch(e => console.warn('[context] snapshot', e?.message));

      if (role === 'chat') {
        recordExchange({
          assistant,
          userText: turnMessages.map(m => m.originalText || '').join('\n'),
          reply: out.text,
          userId,
          messageId,
          roomId,
        });
      }

      const taskId = assembled.ctx.continuation?.id || continuation?.id || null;
      if (taskId) {
        await finishTurn(taskId, {
          ranOutOfSteps: !!out.ranOutOfSteps,
          groups: [...new Set([...assembled.groups, ...loadedLater])].filter(g => g !== 'vision'),
        });
      }
      return {
        text: out.text, usage: out.usage, snapshot, document: out.document || null, sources: out.sources || [],
        toolsOffered: assembled.tools.length > 0, toolLog: out.toolLog || [], attempts, connection,
        handoff: out.handoff || null,
      };
    }, {
      connectionId: assistant?.connectionId || null,
      model: assistant?.model || null,
      localModelId: assistant?.localModelId || null,
      tiers: route.tiers?.length ? route.tiers : (assistant?.models || null),
      onActivity,
      signal,
    });
  } catch (e) {
    const taskId = assembled?.ctx?.continuation?.id || continuation?.id || null;
    if (taskId) {
      await (e?.name === 'AbortError'
        ? finishTurn(taskId, { stopped: true, interrupted: e.partial?.interrupted || null })
        : finishTurn(taskId, { error: errorSummary(e) || e?.message || 'failed' })).catch(() => {});
    }
    if (e?.name === 'AbortError') {
      // Stopped by the user: the record of what it did up to then is kept —
      // steps, tools (with their saved results), tokens, timeline, and the
      // step that was running — so Message info on a stopped reply is not empty.
      const part = { ...(e.partial || {}), streamedChars: streamedChars() };
      const connection = active?.connection || null;
      saveSnapshot({
        id: snapshotId, messageId, roomId,
        assistantId: assistant?.id || null,
        connectionId: connection?.id || null,
        provider: connection?.kind || null,
        model: part.meta?.model || active?.capabilities?.model || connection?.model || null,
        strategy: assembled?.strategy || assistant?.contextStrategy || 'session',
        rulesVersion: RULES_VERSION,
        systemPrompt: assembled?.system || null,
        pointers: {
          ...(assembled?.pointers || {}),
          stopped: true,
          ...(part.sources?.length ? { sources: part.sources } : {}),
          ...(part.toolLog?.length ? { tools: part.toolLog } : {}),
          ...(assembled ? { intent: { groups: assembled.groups, loadedLater: [...loadedLater] } } : {}),
          ...(part.interrupted ? { interrupted: part.interrupted } : {}),
          timeline: timelineOf({ started: requestedAt || started, preparedAt, rounds: part.roundTimings || [], finishedAt: Date.now() }),
          trace: traceOf({ aside, preSteps, localSteps, out: part, connection, started, stopped: true }),
        },
        budget: assembled?.budget?.report() || null,
        usage: part.usage || null,
        latencyMs: Date.now() - started,
        createdAt: new Date().toISOString(),
        jobId: jobId ?? null,
        stepId: stepId ?? null,
      }).catch(err => console.warn('[context] stopped snapshot', err?.message));
      e.snapshotId = snapshotId;
    }
    if (e?.name !== 'AbortError') {
      saveSnapshot({
        id: snapshotId,
        messageId,
        roomId,
        assistantId: assistant?.id || null,
        strategy: assembled?.strategy || assistant?.contextStrategy || 'session',
        rulesVersion: RULES_VERSION,
        systemPrompt: assembled?.system || null,
        pointers: assembled?.pointers || null,
        budget: assembled?.budget?.report() || null,
        latencyMs: Date.now() - started,
        error: errorSummary(e) || 'turn_failed',
        attempts: e?.attempts || [],
        createdAt: new Date().toISOString(),
        jobId: jobId ?? null,
        stepId: stepId ?? null,
      }).catch(() => {});
      e.snapshotId = snapshotId;   // the failed bubble can still open Message info
    }
    throw e;
  }
}

export default { assembleContext, runTurn, findKnowledge, knowledgeQuery };
