import { t as tx } from '../../i18n';
import { partialString, salvageWrite } from './partialArgs';
import { gateTool } from '../../features/goals/rails';
import { parseTextToolCalls, stripTextToolCalls, hasTextToolCall } from './textToolCalls';
/**
 * The tool loop: model → tools → model … → answer.
 *
 *   for up to MAX_STEPS rounds:
 *     generate with tools offered
 *     no tool calls  → that text is the answer, done
 *     tool calls     → run each, append results, go again
 *   last round: tools withheld, so the model must answer with what it has
 *
 * The model decides WHEN to search (tool descriptions + the rules in the
 * web injector); the loop only bounds how long it may keep going. Each
 * search/read is announced through onActivity ("Searching: …") so the bubble
 * and the job show what is happening.
 *
 * DOCUMENT MODE. When the model calls create_document, everything it writes
 * NEXT goes to onDocumentToken instead of onToken — the caller streams it
 * into a Notebook report — with a larger output budget, and if the provider
 * stops at its output limit the loop asks it to continue (up to
 * MAX_CONTINUES) and concatenates, so a long script isn't cut mid-sentence.
 *
 * RESEARCH PERSISTENCE. Read-only tools go through `toolCache` (db/facts.js
 * tool_cache): a turn that died with the connection, or was retried after a
 * 413, reuses what was already fetched instead of searching again.
 *
 * SOURCES are numbered once per turn ([1], [2] …) across all searches, so
 * citations in the answer are stable, and returned for the snapshot.
 */
import { resolveGroupNames, GROUPS } from './intent';
import { chars, compactToolResults, parseTokenLimit, isTooLarge } from './compact';
import { shapeToolHistory, workingSetBudget } from '../../../packages/vexy-agent/src/contextPolicy';
import { createWorkingSet } from '../../../packages/vexy-agent/src/workingSet';

const MAX_STEPS = 8;
const MAX_CONTINUES = 4;
const TOOL_RESULT_CHARS = 6000;
const WRITE_TOOLS = new Set(['write_file', 'create_app', 'append_to_entry', 'make_file', 'edit_file']);
const BUILD_TOOLS = new Set([...WRITE_TOOLS, 'check_app', 'create_app_project', 'open_app', 'run_script', 'read_file', 'grep', 'glob', 'explore', 'edit_file']);
const CHARS_PER_TOKEN = 3.2;
// Limits learned from a provider's "request too large" answer, per connection.
const learnedLimit = new Map();
// Read-only tools: the same arguments give the same answer for a while.
// Tools that change code: from the round they appear in, the investigation
// before it is squeezed to heads (each still recoverable by recall_ref).
// Tool calls written out as text instead of made: never document content.
const looksLikeToolCall = (t) => /^\s*(<function_calls>|<invoke\b|<tool_call>|\{\s*"(name|tool|function)"\s*:|```(json|tool_code)?\s*\{\s*"(name|tool)"|[a-z_]{3,40}\s*\(\s*\{)/i.test(String(t || ''))
  || /<invoke name=|<parameter name=|"tool_calls"\s*:/.test(String(t || '').slice(0, 600));

const EDITING = new Set(['edit_file', 'write_file', 'undo_file_edit', 'edit_document']);
// Tools whose arguments are long text: the step label also counts what has arrived.
const WRITE_STREAM = new Set(['write_file', 'create_app', 'append_to_entry', 'make_file', 'edit_file', 'edit_document', 'create_3d_model', 'update_3d_model']);
const PATH_TOOLS = new Set(['write_file', 'make_file', 'edit_file']);
// A cut call of these keeps what arrived (partialArgs.salvageWrite).
const SALVAGE = new Set(['write_file']);
const CACHEABLE = new Set(['web_search', 'wikipedia_search', 'wikipedia_article', 'read_page', 'app_help']);

export async function runAgent({
  provider, messages, tools, maxTokens, longMaxTokens, model, toolResultChars = TOOL_RESULT_CHARS,
  onToken, onDocumentToken, onDocumentStart, onDocumentCancel, onActivity, signal,
  toolStep,   // optional ({ kind, label }, fn) => fn(): records each tool call (job steps)
  requestChars,   // size budget for one request (from the context window), in characters
  onStepEnd,      // (ok) => void: the tool just announced by onActivity finished
  onNarration,    // (text) => void: what the model SAID before calling tools — kept between the steps (round 38 W2)
  takeInput,      // () => [text]: messages the person sent WHILE this reply works — taken at the next step (round 38 V3)
  onCard,         // (card) => void: a context card to show the user
  onAttach,       // (artifactIds) => void: entries a tool produced, shown on the reply (images as a gallery)
  onAttachFiles,  // (files) => void: workspace files linked on the reply ({ type: 'file', workspaceId, path, … })
  moreGroups = [],   // [{ name, line }]: tool groups not loaded for this turn
  roomId = null, assistantId = null,
  loadGroups,        // (names) => { tools, rules }: load them for the next round
  toolCache,      // { get(name,args), set(name,args,content) }: research already paid for
  connectionId,   // to remember a limit the provider reports
  onToolDone,     // ({ name, args, ok, content, ms }) → refId | null: the task record keeps it (taskContinuity)
  maxSteps = MAX_STEPS,          // tool rounds for this turn (agentic work gets more: contextManager)
  autoContinue = 0,              // building work: extra blocks of maxSteps while it is still writing / checking
  finalDocument = false,         // may the LAST round start a document? Only when the user asked for one.
  onDocumentDone,                // (document, text): a finished document is saved and the turn goes on — more documents, or a short reply
  workingSet = null,             // vexy-agent working set: files read in this task, kept current and shown every round
  subTools = null,               // tools a sub-agent (explore) may use — read-only ones; null: no explore
}) {
  const byName = new Map(tools.map(t => [t.name, t]));

  /**
   * TOOLS ARE SENT SHORT. Every tool's full description and parameter notes
   * in every request cost hundreds of tokens per turn, most of them never
   * used. A tool is offered with one line and bare parameter names; the
   * model calls tool_help(name) when it wants the details, and from then on
   * that tool is sent in full. Same idea as the rest of the context: carry a
   * handle, expand on demand.
   */
  const expanded = new Set();
  // First sentence, capped. (No lookbehind: not guaranteed on Hermes.)
  const short = (text) => {
    const t = String(text || '').trim();
    const dot = t.search(/[.!?]\s/);
    return (dot > 0 ? t.slice(0, dot + 1) : t).slice(0, 120);
  };
  const thinParams = (p) => {
    if (!p?.properties) return p;
    const properties = {};
    for (const [k, v] of Object.entries(p.properties)) properties[k] = { type: v.type };
    return { ...p, properties };
  };
  // Tools that carry FILE CONTENT in their arguments: they get the long reply
  // budget from the first round, and say how much one call may carry — a
  // write cut by the limit runs nothing (the chess report: every write_file
  // cut at ~1 024 tokens, nothing saved).
  const writeRoom = () => Math.round((longMaxTokens || maxTokens || 1024) * 3 * 0.7);
  const hasWrites = () => [...byName.keys()].some(n => WRITE_TOOLS.has(n));
  const sized = (t, d) => (WRITE_TOOLS.has(t.name) ? `${d} One call carries at most ~${writeRoom()} characters here — longer content goes in parts (one call each).` : d);
  const specFor = (t) => (expanded.has(t.name)
    ? { name: t.name, description: sized(t, t.description), parameters: t.parameters }
    : { name: t.name, description: sized(t, short(t.brief || t.description)), parameters: thinParams(t.parameters) });

  const HELP = {
    name: 'tool_help',
    description: 'Get the full description and parameters of a tool before using it.',
    parameters: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
    activity: (a) => tx('steps.checkingHowToUse', 'Checking how to use {{p1}}', { p1: a?.name || 'a tool' }),
    run: async (args) => {
      const t = byName.get(String(args.name || ''));
      if (!t) {
        // A guessed name ("create_artifact"): point at the real one, or at the
        // group that has it, instead of a dead end.
        const w = String(args.name || '').toLowerCase();
        const words = w.split(/[_\s-]+/).filter(x => x.length > 2);
        const close = [...byName.keys()].filter(k => words.some(x => k.includes(x) || (x === 'artifact' && k === 'create_document')));
        const groups = resolveGroupNames([w, ...words]);
        return `No tool called "${args.name}".${close.length ? ` Did you mean: ${close.join(', ')}?` : ''}${groups.length ? ` It may be in group ${groups.join(', ')} — need_tools(${JSON.stringify(groups)}).` : ''} Loaded: ${[...byName.keys()].join(', ')}.`;
      }
      expanded.add(t.name);   // from now on it is sent in full
      const params = Object.entries(t.parameters?.properties || {})
        .map(([k, v]) => `- ${k} (${v.type}${(t.parameters.required || []).includes(k) ? ', required' : ''}): ${v.description || ''}`);
      return `${t.name}: ${t.description}\n${params.join('\n')}`;
    },
  };
  byName.set(HELP.name, HELP);

  /**
   * need_tools: the groups this turn didn't load, one line each. Calling it
   * adds that group's tools (and returns its rules as the result) for the
   * next round — instructions arrive only when they are needed.
   */
  const extra = [HELP];
  const remaining = new Map(moreGroups.map(g => [g.name, g.line]));
  if (loadGroups && remaining.size) {
    const NEED = {
      name: 'need_tools',
      // YOUR abilities live here — not in the app guide (that is for using
      // the app). Loading a group gives its tools for the next step.
      description: `Your own abilities not loaded for this message — call with the group names you need, then use their tools. ${[...remaining.entries()].map(([n, l]) => `${n}: ${l}`).join(' | ')}`,
      parameters: { type: 'object', properties: { groups: { type: 'array', items: { type: 'string' } } }, required: ['groups'] },
      activity: (a) => tx('steps.loading', 'Loading {{p1}}', { p1: (a?.groups || []).join(', ') || 'tools' }),
      run: async (args) => {
        // Accept group names, tool names and plain words ("artifact", "writing").
        const asked = (Array.isArray(args.groups) ? args.groups : [args.groups]).map(String);
        const names = resolveGroupNames(asked).filter(n => remaining.has(n));
        if (!names.length) {
          // Round 87: "Nothing to load" when the group was ALREADY loaded — the model then thought it
          // couldn't make 3D models. Say what is loaded and how to use it; skills are not tool groups.
          const loaded = resolveGroupNames(asked).filter(n => !remaining.has(n) && GROUPS[n]);
          if (loaded.length) return `Already loaded: ${loaded.map(n => `${n} (${GROUPS[n].line})`).join('; ')}. Call those tools directly now.`;
          return `No tool group by that name. A skill (how-to guide) is read with use_skill, not need_tools. Groups you can load: ${[...remaining.keys()].join(', ') || 'none'}.`;
        }
        const { tools: added, rules } = loadGroups(names);
        added.forEach((t) => { if (!byName.has(t.name)) { tools.push(t); byName.set(t.name, t); } });
        names.forEach(n => remaining.delete(n));
        return `Loaded ${names.join(', ')}: ${added.map(t => t.name).join(', ') || 'no tools'}.${rules ? `\nRules:\n${rules}` : ''}`;
      },
    };
    byName.set(NEED.name, NEED);
    extra.push(NEED);
  }
  let specs = [...tools, ...extra].map(specFor);
  // Round 127: earlier replies that WROTE a tool call (and made up its result) are cleaned — a
  // model copies what it sees itself having written, and their "results" were never real.
  let msgs = messages.map(m => (m?.role === 'assistant' && typeof m.content === 'string' && !m.toolCalls?.length && hasTextToolCall(m.content)
    ? { ...m, content: stripTextToolCalls(m.content, '(A tool call was written here as text. It was never run, and any result shown with it was not real.)') }
    : m));
  let textCalls = 0;   // written-out calls turned into real ones this turn
  if (workingSet && requestChars) workingSet.setBudget(workingSetBudget(requestChars));
  let budget = learnedLimit.has(connectionId)
    ? Math.round(learnedLimit.get(connectionId) * CHARS_PER_TOKEN * 0.8)
    : (requestChars || Infinity);
  let latestRound = msgs.length;       // results from this index on are the newest round
  let retriedSize = false;
  const usage = { promptTokens: 0, completionTokens: 0, estimated: false };
  const toolLog = [];
  const sources = [];            // [{ n, url, title }]
  let grewForTool = false;       // a cut tool call got the long budget once
  const cutCount = new Map();    // tool → cut calls this turn
  const turn = {                 // shared with tools
    signal,
    roomId,                      // where material read or found is kept
    assistantId,
    showCard: (card) => onCard?.(card),
    attach: (ids) => onAttach?.(ids),
    attachFiles: (files) => onAttachFiles?.(files),
    used: () => toolLog.map(x => x.name),   // names of the tools run so far (ask_stronger_model checks it)
    workingSet,                  // files read in this task (read / edit tools keep it current)
    // A sub-agent with read-only tools for a question (explore): its own
    // context, so the search does not fill this one; returns its answer.
    explore: subTools ? (question, { maxSteps: n = 10 } = {}) => runAgent({
      provider, model, signal, maxTokens, longMaxTokens, toolResultChars, requestChars, connectionId,
      tools: subTools, maxSteps: n, workingSet: createWorkingSet({ maxChars: Math.round(workingSetBudget(requestChars) / 2) }),
      messages: [
        { role: 'system', content: 'You are a code EXPLORER helping another assistant. Answer its question by searching and reading the project (grep first, then read only the lines you need; maps for who-calls-what). Do not change anything. Reply with: the answer, then the exact places that matter as "path:from-to — what is there", short. No pleasantries.' },
        { role: 'user', content: String(question || '').slice(0, 4000) },
      ],
      onActivity: (l) => onActivity?.(l ? `↳ ${l}` : l),
    }) : null,
    // What the running tool's step can open (a write's diff, the lines read).
    inspect: (x) => { turn.lastInspect = x || null; },
    lastInspect: null,
    cite(url, title) {
      let s = sources.find(x => x.url === url);
      if (!s) { s = { n: sources.length + 1, url, title: title || url }; sources.push(s); }
      return s.n;
    },
  };
  let document = null;           // { title, kind } once create_document ran
  const documents = [];          // finished ones, when several are written (onDocumentDone)
  let docText = '';
  let lastMeta = null;
  const roundTimings = [];   // one per model call: sent → headers → first chunk → done

  const add = (u) => {
    if (!u) return;
    usage.promptTokens += u.promptTokens || 0;
    usage.completionTokens += u.completionTokens || 0;
    usage.estimated = usage.estimated || !!u.estimated;
  };

  // Once a document has started, WRITING it doesn't count against the tool
  // budget: a long graph trace used every step, so the document round (the
  // step after create_document) never came — the reply just stopped.
  // It gets its own allowance: the writing round plus its continuations.
  let docSteps = 0;
  let inFlight = null;       // the tool running right now: recorded if the turn is stopped mid-step
  let modelRound = 0;        // model calls made so far
  let focusFrom = 0;         // once code is being edited, earlier results shrink (compact.js)
  let grewBudget = false;   // one retry with more room for an empty, cut reply
  let nudged = false;       // one "answer now" round for an empty final answer
  let forceAnswer = false;  // that round offers no tools
  let extended = 0;
  const stepBlock = maxSteps;
  // STOPPED is not FAILED: whatever this turn already did — tool calls,
  // tokens, timings, the step in flight — goes back with the AbortError so
  // the caller can still save the record (Message info on a stopped reply).
  try {
  for (let step = 0; step <= maxSteps || (document && docSteps <= MAX_CONTINUES + 1); step++) {
    if (document) docSteps += 1;
    if (signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
    // BUILDING keeps going: the person asked for the work once. While the
    // last rounds still wrote, edited or checked files, the turn gets more
    // steps (up to autoContinue times) instead of stopping to ask for
    // "continue" (the chess report: four "say continue" pauses).
    if (step === maxSteps && !document && extended < autoContinue && toolLog.slice(-4).some(x => BUILD_TOOLS.has(x.name) && x.ok !== false)) {
      extended += 1;
      maxSteps += stepBlock;   // eslint-disable-line no-param-reassign
      onActivity?.(tx('steps.continuingWork', 'Continuing the work'));
    }
    // On the LAST step there are no tools: the model must answer. When the
    // user asked for a document, that round may still START one (a report
    // traced until the end had no way to begin). It is never the ONLY tool
    // otherwise: mid-task (commands, edits) a model that still wanted to act
    // called the one tool it was given and wrote its tool calls into a
    // Notebook entry — "it accidentally created an artifact".
    // The person wrote while this reply was working: it reads it now, at this step (round 38 V3).
    if (step > 0 && !document) {
      for (const said of takeInput?.() || []) {
        msgs.push({ role: 'user', content: `(The person added while you were working:) ${said}` });
      }
    }
    const lastStep = step >= maxSteps && !document;
    const finalDoc = lastStep && finalDocument && byName.has('create_document');
    if (lastStep && !finalDoc && !forceAnswer && toolLog.length) {
      msgs.push({ role: 'user', content: 'SYSTEM: This reply has used its tool steps. Tools are paused, not finished. Do NOT call or write out any tool call. In a few lines tell the user what is done and what remains; the task record keeps the next step, and "continue" resumes from it.' });
      forceAnswer = true;
    }
    const offerTools = !forceAnswer && !document && specs.length > 0 && (step < maxSteps || finalDoc);
    // Rebuilt each round: tools loaded by need_tools, or expanded by tool_help.
    if (offerTools) specs = finalDoc ? [specFor(byName.get('create_document'))] : [...tools, ...extra].map(specFor);
    const inDoc = !!document;
    // THE CONTEXT POLICY (packages/vexy-agent/src/contextPolicy.js): results
    // stay WHOLE while the request fits comfortably; reads live in the
    // working set (current, shown below the instructions) instead of the
    // history — so nothing is read twice. The history itself is never cut
    // for good: each round sends a shaped view of it.
    const wsBlock = workingSet ? workingSet.render().text : '';
    let sendMsgs = shapeToolHistory(msgs, {
      budgetChars: Number.isFinite(budget) ? Math.max(4000, budget - wsBlock.length) : null,
      latestRound, workingSet: !!workingSet,
    }).msgs;
    if (wsBlock && sendMsgs[0]?.role === 'system') sendMsgs = [{ ...sendMsgs[0], content: `${sendMsgs[0].content}\n\n${wsBlock}` }, ...sendMsgs.slice(1)];
    else if (wsBlock) sendMsgs = [{ role: 'system', content: wsBlock }, ...sendMsgs];
    let out;
    // The step shows when a tool call STARTS streaming (its name and path are
    // known), not after its last character arrived (round 32 A2): a long
    // write_file was "done" before its "Writing …" ever showed.
    const announced = new Map();
    const onToolDelta = (k, name, raw) => {
      const tool = byName.get(name);
      // Only long writes: the other calls are short, and announcing them early
      // only reordered the steps.
      if (!tool || inDoc || !WRITE_STREAM.has(name)) return;
      // Its path known: do not scan the growing arguments again on every piece (round 52 — that
      // re-read the whole document being written for each token, and the app slowed to a crawl).
      const known = announced.get(k);
      if (known?.pathDone && known.name === name) {
        const n = String(raw).length;
        if (n - known.at < 2000) return;
        known.at = n;
        onActivity?.(tx('steps.writingChars', '{{label}} · {{n}} characters so far', { label: known.base, n: Math.round(n / 100) * 100 }));
        return;
      }
      const path = partialString(raw, 'path');
      // Wait for the whole path — and for a path at all on tools that have
      // one: announcing "Writing a file" first and "Writing a.js" when the
      // path arrived made two steps for one write (round 41 R4).
      if ((path && !path.complete) || (!path && PATH_TOOLS.has(name))) return;
      const key = `${name}|${path?.value || ''}`;
      const seen = announced.get(k);
      const base = tool.activity?.(path ? { path: path.value } : {}) || name;
      if (seen?.key !== key) { announced.set(k, { key, at: 0, name, base, pathDone: !!path?.complete || !PATH_TOOLS.has(name) }); onActivity?.(base); return; }
      const n = String(raw).length;
      if (n - seen.at < 2000) return;
      seen.at = n;
      onActivity?.(tx('steps.writingChars', '{{label}} · {{n}} characters so far', { label: base, n: Math.round(n / 100) * 100 }));
    };
    try {
      out = await provider.generate({
        messages: sendMsgs,
        tools: offerTools ? specs : undefined,
        maxTokens: inDoc || (offerTools && hasWrites()) ? Math.max(maxTokens || 0, longMaxTokens || 0) || maxTokens : maxTokens,
        model,
      }, {
        signal,
        onToken: (d, full) => (inDoc ? onDocumentToken?.(docText + full) : onToken?.(d, full)),
        onToolDelta,
      });
    } catch (e) {
      // The provider refused the size (Groq's per-request limits are well
      // below the context window on many tiers): learn the stated limit,
      // compact hard, try this round once more.
      if (isTooLarge(e) && !retriedSize) {
        retriedSize = true;
        const limit = parseTokenLimit(e.detail);
        if (limit && connectionId) learnedLimit.set(connectionId, limit);
        budget = limit ? Math.round(limit * CHARS_PER_TOKEN * 0.7) : Math.round(chars(msgs) * 0.5);
        msgs = compactToolResults(msgs, { hard: true });
        onActivity?.(tx('steps.requestTooLargeShorteningThe', 'Request too large — shortening the research and retrying'));
        step -= 1;   // eslint-disable-line no-param-reassign
        continue;
      }
      // A model behind an OpenAI-compatible server that doesn't do tools
      // (many small self-hosted ones): answer without them.
      if (offerTools && e?.status === 400 && /tool|function/i.test(e?.detail || '')) {
        specs = [];
        step -= 1;   // eslint-disable-line no-param-reassign
        continue;
      }
      // A model that can't do the long budget: retry the document once at
      // the normal one (continuation below still lets it finish).
      if (inDoc && e?.status === 400 && longMaxTokens && longMaxTokens > maxTokens) {
        longMaxTokens = maxTokens;   // eslint-disable-line no-param-reassign
        step -= 1;                   // eslint-disable-line no-param-reassign
        continue;
      }
      throw e;
    }
    modelRound += 1;
    add(out.usage);
    lastMeta = out.meta;
    if (out.meta?.timing) roundTimings.push({ ...out.meta.timing, tools: (out.toolCalls || []).map(c => c.name) });

    // EMPTY because it hit the length limit — a reasoning model spent the
    // whole budget thinking ("1024 tokens out", nothing in the bubble). Once:
    // the same round again with 4× the room.
    const cutEmpty = !inDoc && !out.toolCalls?.length && !String(out.text || '').trim()
      && /max|length/i.test(String(out.stopReason || out.meta?.stopReason || ''));
    if (cutEmpty && !grewBudget) {
      grewBudget = true;
      maxTokens = Math.min((maxTokens || 4096) * 4, 16000);   // eslint-disable-line no-param-reassign
      onActivity?.(tx('steps.theReplyRanOutOf', 'The reply ran out of room while thinking — giving it more'));
      step -= 1;
      continue;
    }
    if (cutEmpty) out.text = '(The model used its whole reply budget before answering. Ask it to continue, or choose a model with a larger output limit.)';

    // A FINAL answer with no visible text after tool work — however it ended
    // (a model that thought through its output, or an unclosed <think>): one
    // more round, no tools, asked to answer now. The reported case: 17 steps
    // of reading, then an empty bubble.
    const visible = String(out.text || '').replace(/<think>[\s\S]*?(<\/think>|$)/gi, '').trim();
    if (!inDoc && !out.toolCalls?.length && !visible && toolLog.length && !nudged) {
      nudged = true;
      onActivity?.(tx('steps.writingTheAnswer', 'Writing the answer'));
      msgs.push({ role: 'user', content: 'SYSTEM: Write your answer to the user now, using what the tools returned above. No more tools.' });
      forceAnswer = true;
      step -= 1;
      continue;
    }
    if (!inDoc && !out.toolCalls?.length && !visible && toolLog.length && nudged) {
      out.text = '(The model returned no answer after its steps. Ask again, or try another model.)';
    }

    // Round 127: calls WRITTEN as text (`<invoke name="set_goal">…`, `<tool_call>{…}`) instead of
    // made — the reply showed them, with a result the model made up, and nothing ran. With tools on
    // offer they become the real calls (the same checks as any call); without, the markup goes and
    // the reply says nothing was done. What the model wrote after its calls is never shown.
    if (!inDoc && !out.toolCalls?.length && hasTextToolCall(out.text)) {
      const parsed = offerTools && textCalls < 6 ? parseTextToolCalls(out.text, new Set(byName.keys())) : null;
      if (parsed) {
        textCalls += parsed.calls.length;
        out.toolCalls = parsed.calls.map(c => ({ ...c, fromText: true }));
        out.text = parsed.before;
        onToken?.('', '');   // the markup that streamed into the bubble goes; its words stay as narration

      } else {
        out.text = stripTextToolCalls(out.text, tx('agent.textCallNotRun', '(I wrote a tool call here instead of making it, so nothing was done. Ask me again.)'));
      }
    }

    if (inDoc) {
      // Document mode, but NOTHING real to write (empty, a few words, or the
      // model trying to call a tool instead): create_document was the wrong
      // move — typically for EDITING an existing entry. Cancel it (no empty
      // "temp document" left behind), say plainly what to use, and give the
      // model its tools back. (It used to end right there: "started a temp
      // document and stopped".)
      const firstRound = document.continues === 0 && !docText;
      const wrote = String(out.text || '').trim();
      // "Nothing" = fewer than 4 words (empty, "ok"), or a tool call attempt.
      // A genuine short document is kept.
      if (firstRound && ((wrote.match(/\S+/g) || []).length < 4 || out.toolCalls?.length || looksLikeToolCall(wrote))) {
        const cancelled = document;
        document = null;
        onDocumentCancel?.(cancelled);
        onActivity?.(tx('steps.cancelledAnEmptyDocument', 'Cancelled an empty document'));
        toolLog.push({ name: 'create_document', args: { title: cancelled.title }, ok: false, ms: 0, resultChars: 0, detail: 'cancelled: nothing to write' });
        msgs.push({ role: 'assistant', content: wrote });
        msgs.push({
          role: 'user',
          content: 'SYSTEM: create_document was cancelled — nothing was written. It is ONLY for writing a NEW long document. To change an existing Library entry: list_artifacts / read_artifact(id), then edit_document(id, edits). Continue the task now with the right tools; do not claim anything you did not do with a tool.',
        });
        continue;
      }
      docText += out.text || '';
      const cut = ['max_tokens', 'length'].includes(out.stopReason);
      if (cut && document.continues < MAX_CONTINUES) {
        document.continues += 1;
        onActivity?.(tx('steps.writingPart', 'Writing “{{p1}}” (part {{p2}})', { p1: document.title, p2: document.continues + 1 }));
        msgs.push({ role: 'assistant', content: out.text || '' });
        msgs.push({ role: 'user', content: 'Continue the document exactly where you stopped. Do not repeat anything and do not add commentary.' });
        step -= 1;   // continuations don't count as tool rounds
        continue;
      }
      // SEVERAL DOCUMENTS: with a caller that saves each one (onDocumentDone),
      // a finished document does not end the turn — the model gets its tools
      // back and may start another, or reply briefly.
      if (onDocumentDone && step < maxSteps) {
        const finished = document;
        onDocumentDone(finished, docText);
        documents.push({ title: finished.title, kind: finished.kind, chars: docText.length });
        toolLog.push({ name: 'create_document', args: { title: finished.title }, ok: true, ms: 0, resultChars: docText.length, detail: `written: ${docText.length} characters` });
        msgs.push({ role: 'assistant', content: `(Wrote the document “${finished.title}”, ${docText.length} characters.)` });
        msgs.push({ role: 'user', content: `SYSTEM: “${finished.title}” is saved to the Library. If the request needs another separate document, call create_document again now. Otherwise reply in one or two short sentences (do not repeat the document).` });
        document = null; docText = ''; docSteps = 0;
        continue;
      }
      return { text: docText, document, documents, usage, toolLog, sources, meta: lastMeta, handoff: turn.handoff || null, roundTimings };
    }

    if (!out.toolCalls?.length) {
      // An empty final answer after tools never ends silently.
      const text = out.text || (toolLog.length && step >= maxSteps
        ? `(I used all my steps for this reply (${toolLog.length} tool calls) before writing an answer. Ask me to continue, or to write up what I found.)`
        : '');
      const ranOutOfSteps = toolLog.length > 0 && step >= maxSteps;
      return { text, document: null, usage, toolLog, sources, meta: lastMeta, rounds: step + 1, finalChars: chars(msgs), handoff: turn.handoff || null, roundTimings, ranOutOfSteps };
    }

    retriedSize = false;
    // What it said before these tools (its reasoning, out loud): kept, in order, between the steps.
    {
      const said = String(out.text || '').replace(/<think>[\s\S]*?(<\/think>|$)/gi, '').trim();
      if (said && !inDoc && !looksLikeToolCall(said)) onNarration?.(said.slice(0, 1500));
    }
    // A tool call CUT by the length limit (its arguments did not close):
    // once, the same round again with the long budget; nothing of it runs.
    // A write_file CUT by the length limit (round 32 A3): what arrived is
    // KEPT — whole lines, saved as the file's first part (or as the next
    // part of an append) — and the model is told exactly where to continue
    // with append. Retrying the whole round re-sent the file from its first
    // line every time.
    for (const c of out.toolCalls) {
      if (!c.args?.__cut || !SALVAGE.has(c.name)) continue;
      const kept = salvageWrite(c.args.__raw);
      if (!kept) continue;
      c.args = {
        path: kept.path, content: kept.content, append: kept.append,
        ...(kept.baseRevision ? { base_revision: kept.baseRevision } : {}),
        ...(kept.workspaceId ? { workspace_id: kept.workspaceId } : {}),
        ...(kept.workspace ? { workspace: kept.workspace } : {}),
      };
      c.salvaged = { arrived: c.args.content.length, raw: kept.content };
      // Later rounds get the long budget (a provider that refuses says so).
      const room = Math.max(maxTokens || 0, longMaxTokens || 0);
      maxTokens = Math.min(16000, room > (maxTokens || 0) ? room : (maxTokens || 1024) * 4);   // eslint-disable-line no-param-reassign
      longMaxTokens = Math.max(longMaxTokens || 0, maxTokens);   // eslint-disable-line no-param-reassign
    }
    const cutCall = out.toolCalls.find(c => c.args?.__cut);
    if (cutCall && !grewForTool) {
      grewForTool = true;
      // The long budget — or, where the model has none listed, 4× (a provider
      // that refuses says so, and the next round is back at its own limit).
      const room = Math.max(maxTokens || 0, longMaxTokens || 0);
      maxTokens = Math.min(16000, room > (maxTokens || 0) ? room : (maxTokens || 1024) * 4);   // eslint-disable-line no-param-reassign
      longMaxTokens = Math.max(longMaxTokens || 0, maxTokens);   // eslint-disable-line no-param-reassign
      onActivity?.(tx('steps.callCutRetrying', 'The reply was cut mid-step — trying again with more room'));
      step -= 1;
      continue;
    }
    if (out.toolCalls.some(c => EDITING.has(c.name)) && !focusFrom) focusFrom = latestRound;
    msgs.push({ role: 'assistant', content: out.text || '', toolCalls: out.toolCalls });
    latestRound = msgs.length;
    for (const call of out.toolCalls) {
      const tool = byName.get(call.name);
      let content;
      let ok = true;
      let cached = false;
      let trail = null;
      let inspect = null;
      turn.lastInspect = null;
      const t0 = Date.now();
      try {
        if (!tool) throw new Error(`Unknown tool ${call.name}${moreGroups.length ? ` — if it is in a group not loaded yet, load it first with need_tools (${moreGroups.map(g => g.name).join(', ')})` : ''}`);
        if (call.args?.__cut) {
          const again = (cutCount.get(call.name) || 0) + 1;
          cutCount.set(call.name, again);
          throw new Error(`your ${call.name} call was CUT OFF: ${call.args.__chars} characters of its arguments arrived and they do not close — the reply hit its length limit (about ${maxTokens || '?'} tokens). Nothing was run. Send less per call${call.name === 'create_app' || call.name === 'make_file' || call.name === 'write_file' ? ': save a short first part (under ~6000 characters), then add the rest with append_to_entry / more write_file calls, one part per call' : ''}.${again >= 2 ? ' This happened twice: do NOT retry the same way — split it, or tell the user what blocked you.' : ''}`);
        }
        // Round 123: a device goal's RULES, checked here before its tool runs — not by the model.
        const barred = gateTool(roomId, call.name, call.args);
        if (barred) throw Object.assign(new Error(barred), { detail: barred });
        const label = tool.activity?.(call.args) || call.name;
        if (call.salvaged) onActivity?.(tx('steps.keptCutWrite', 'Kept the part of {{p}} that arrived ({{n}} characters)', { p: call.args.path, n: call.salvaged.arrived }));
        onActivity?.(label);
        inFlight = { name: call.name, args: call.args, at: t0 };
        const cacheable = CACHEABLE.has(call.name);
        const runTool = async () => {
          if (cacheable && toolCache) {
            const hit = await toolCache.get(call.name, call.args).catch(() => null);
            if (hit) { cached = true; return hit; }
          }
          const out = await tool.run(call.args || {}, turn);
          const text = typeof out === 'string' ? out : out?.content;
          if (cacheable && toolCache && text) toolCache.set(call.name, call.args, text).catch(() => {});
          return out;
        };
        const r = toolStep
          ? await toolStep({ kind: call.name === 'read_page' ? 'read' : call.name === 'web_search' ? 'search' : 'plan', label }, runTool)
          : await runTool();
        content = typeof r === 'string' ? r : r?.content ?? '';
        if (call.salvaged) {
          const tail = call.salvaged.raw.slice(-160);
          content = `${content}\nYOUR write_file WAS CUT by the length limit — the part that arrived is SAVED (${call.salvaged.arrived} characters, whole lines, ending with:\n«${tail}»).\nContinue with write_file(path: "${call.args.path}", append: true, content: <the rest, starting with the line AFTER that>). Do NOT send the file again from the start; send the rest in parts of under ~6000 characters, append: true each.`;
        }
        // A tool may say what it walked through (map tools: nodes and
        // relations) — kept for the steps list and Message info.
        if (r && typeof r === 'object' && r.trail) trail = r.trail;
        // What the step can open: a write's diff, the lines a read covered.
        if (r && typeof r === 'object' && r.inspect) inspect = r.inspect;
        else if (turn.lastInspect) inspect = turn.lastInspect;
        if (r?.startDocument) {
          document = { title: r.startDocument.title, kind: r.startDocument.kind, place: r.startDocument.place || null, continues: 0 };
          onDocumentStart?.(document);
          onActivity?.(tx('steps.writing', 'Writing “{{p1}}”', { p1: document.title }));
        }
      } catch (e) {
        if (e?.name === 'AbortError' || signal?.aborted) throw e;
        if (e?.escalate) throw e;   // ask_stronger_model: the next model in the chain takes the turn
        ok = false;
        content = `Error: ${e?.detail || e?.message || 'the tool failed'}`;
      }
      inFlight = null;
      // What the step shows when expanded: the trail, or the result's head.
      const detail = trail ? trailText(trail) : resultHead(content);
      onStepEnd?.(ok, detail, ok ? inspect : null);
      // The SAME budget the paging tools size to — no hidden second cut. If a
      // tool still returns more, the model is told exactly where it stopped
      // (the old silent 6000-char cut made read_artifact's "already read"
      // guard and open_material's offsets lie).
      // The full result is kept by the task record under a stable id, so a
      // later round (or turn) can read it back instead of running the tool again.
      const refId = onToolDone ? await Promise.resolve(onToolDone({ name: call.name, args: call.args, ok, content, ms: Date.now() - t0 })).catch(() => null) : null;
      if (call.fromText) content = `${content}\n(You wrote this call as text; the app made it for you. Make tool calls as calls — never write one out, and never write a tool's result yourself.)`;
      if (content.length > toolResultChars) {
        content = `${content.slice(0, toolResultChars)}\n[… cut here: ${toolResultChars} of ${content.length} characters shown — ask the tool for the next part]`;
      }
      msgs.push({ role: 'tool', toolCallId: call.id, name: call.name, content, ...(refId ? { refId } : {}) });
      // What the trace shows: how long, how much came back, and the trail.
      toolLog.push({
        name: call.name, args: summarizeArgs(call.args), ok, cached, ms: Date.now() - t0,
        resultChars: content.length, detail, ...(trail ? { trail } : {}), ...(refId ? { refId } : {}),
      });
    }
  }
  } catch (e) {
    if (e?.name === 'AbortError' || signal?.aborted) {
      const stopped = e?.name === 'AbortError' ? e : Object.assign(new Error('aborted'), { name: 'AbortError', cause: e });
      stopped.partial = {
        toolLog, usage, sources, roundTimings, rounds: modelRound, meta: lastMeta, document,
        interrupted: inFlight ? { name: inFlight.name, args: summarizeArgs(inFlight.args), ms: Date.now() - inFlight.at } : null,
      };
      throw stopped;
    }
    throw e;
  }
  // Unreachable: the last round offers no tools, so it returns above.
  return { text: '', document, usage, toolLog, sources, meta: lastMeta, roundTimings };
}

/** The first meaningful lines of a result (≤ 240 chars), for an expanded step. */
const resultHead = (text) => String(text || '').split('\n').map(l => l.trim()).filter(Boolean).slice(0, 4).join('\n').slice(0, 240);

/** A map trail as text: "file a › function b ←calls– function c". */
export const trailText = (t) => {
  const parts = [];
  if (t.from) parts.push(`from ${t.from}`);
  (t.steps || []).slice(0, 8).forEach(st => parts.push(`${st.dir || ''}${st.relation} ${st.title}`));
  if (!t.steps?.length && t.visited?.length) parts.push(`${t.visited.length} nodes: ${t.visited.slice(0, 6).map(v => v.title).join(', ')}`);
  return parts.join('\n').slice(0, 400);
};

const summarizeArgs = (a) => {
  if (!a || typeof a !== 'object') return {};
  const out = {};
  Object.entries(a).forEach(([k, v]) => { out[k] = typeof v === 'string' ? v.slice(0, 200) : v; });
  return out;
};
