/**
 * MCP servers (Settings → MCP servers) as TWO tools, not one tool per server
 * tool — a server can have 40 tools, and sending every schema on every turn
 * would cost more than most answers:
 *
 *   system      each available server with its tool NAMES (a line each)
 *   mcp_tools   one-line descriptions of a server's tools, or ONE tool's
 *               parameters — fetched only when the model needs them
 *   mcp_call    run a tool
 *
 * Which servers an assistant sees: enabled ones marked "every assistant",
 * plus those it was given (assistant.mcpServers).
 *
 * Correct and economical execution:
 *   - required parameters are checked BEFORE the network call (the answer
 *     names what is missing and shows the schema once);
 *   - approval follows the server's setting: every call, only calls that may
 *     change something (tools not marked read-only), or never;
 *   - the same read-only call within a minute is answered from memory;
 *   - two identical failures → "stop retrying the same way";
 *   - results are cut at 6000 characters, with a note on how to ask for less.
 */
import { appGetState, appDispatchAction } from '../../appState';
import { loadKey } from '../../llm/secrets';
import { requestApproval } from '../../approvals';
import { listTools, callTool, resultText, briefTool } from '../../mcp/client';
import { setServerTools } from '../../../store/slices/mcpSlice';
import { t as tx } from '../../../i18n';

const NAMES_IN_PROMPT = 15;
const REUSE_MS = 60000;

/** The servers this assistant may use. */
export function mcpServersFor(assistant, state = appGetState()) {
  const mine = new Set(assistant?.mcpServers || []);
  return (state.mcp?.servers || []).filter(s => s.enabled !== false && s.url && (s.everyone || mine.has(s.id)));
}

const keyOf = (s) => `mcp_${s.id}`;
const slug = (s) => String(s.name || s.id).trim();
function findServer(list, name) {
  const want = String(name || '').trim().toLowerCase();
  if (!want && list.length === 1) return list[0];
  return list.find(s => s.id.toLowerCase() === want || slug(s).toLowerCase() === want)
    || list.find(s => slug(s).toLowerCase().includes(want));
}

/** Does this call wait for the user? (the server's setting × the tool's hints) */
export function mcpNeedsApproval(server, tool) {
  const mode = server.approval || 'writes';
  if (mode === 'never') return false;
  if (mode === 'ask') return true;
  return !(tool?.annotations?.readOnlyHint === true || tool?.readOnly === true);
}

/** Required parameters the call did not give. */
export function missingArgs(tool, args) {
  const req = tool?.inputSchema?.required || [];
  return req.filter(k => args?.[k] === undefined || args?.[k] === null || args?.[k] === '');
}

const schemaLine = (tool) => {
  const props = tool?.inputSchema?.properties || {};
  const req = new Set(tool?.inputSchema?.required || []);
  const parts = Object.entries(props).map(([k, v]) => `${k}${req.has(k) ? '' : '?'}: ${v?.type || (v?.enum ? 'enum' : 'any')}${v?.enum ? ` (${v.enum.slice(0, 8).join('|')})` : ''}${v?.description ? ` — ${String(v.description).slice(0, 100)}` : ''}`);
  return `${tool.name}: ${String(tool.description || '').slice(0, 400)}\nparameters:\n${parts.length ? parts.map(p => `  ${p}`).join('\n') : '  (none)'}`;
};

const recent = new Map();     // read-only results: key → { at, text }
const failures = new Map();   // key → count

async function toolsOf(server, signal) {
  const token = server.hasToken ? await loadKey(keyOf(server)) : null;
  const tools = await listTools(server, token, { signal });
  const brief = tools.map(briefTool);
  const old = server.tools || [];
  if (old.length !== brief.length || old.some((t, i) => t.name !== brief[i]?.name)) {
    appDispatchAction(setServerTools({ id: server.id, tools: brief, ok: true, text: `${brief.length} tools` }));
  }
  return { tools, token };
}

export default {
  id: 'mcp',
  applies: (ctx) => !!ctx.toolsOffered && mcpServersFor(ctx.assistant).length > 0,
  system: (ctx) => {
    const list = mcpServersFor(ctx.assistant);
    const lines = list.map((s) => {
      const names = (s.tools || []).map(t => t.name);
      const shown = names.slice(0, NAMES_IN_PROMPT).join(', ');
      return `- ${slug(s)}: ${names.length ? `${shown}${names.length > NAMES_IN_PROMPT ? ` (+${names.length - NAMES_IN_PROMPT} more)` : ''}` : 'tools not listed yet — call mcp_tools first'}`;
    });
    return `MCP servers you can use through mcp_call (server = the name before the colon):\n${lines.join('\n')}\n`
      + 'Before calling a tool the first time, read its parameters with mcp_tools(server, tool). Call only what the request needs, and prefer one call that returns what you need (filters, limits) over many. '
      + 'Calls that may change something can wait for the user\'s approval. A refused call is final — do not retry it. Two identical failures: stop and change the approach or tell the user.';
  },
  tools: (ctx) => {
    const list = mcpServersFor(ctx.assistant);
    const names = list.map(slug);
    const serverParam = { type: 'string', description: `The server: ${names.map(n => `"${n}"`).join(', ')}` };
    return [{
      name: 'mcp_tools',
      brief: 'List an MCP server\'s tools, or one tool\'s parameters.',
      description: 'Without tool: every tool of the server, one line each. With tool: that tool\'s full description and parameters (read this before the first call).',
      parameters: { type: 'object', properties: { server: serverParam, tool: { type: 'string', description: 'One tool name (optional)' } }, required: names.length === 1 ? [] : ['server'] },
      activity: (a) => tx('steps.mcpTools', 'Looking at {{p1}}', { p1: a?.server || names[0] || 'MCP' }),
      async run(args, turn) {
        const s = findServer(list, args.server);
        if (!s) return `No MCP server "${args.server}". Use one of: ${names.join(', ')}.`;
        const { tools } = await toolsOf(s, turn?.signal);
        if (args.tool) {
          const t = tools.find(x => x.name === args.tool) || tools.find(x => x.name.toLowerCase() === String(args.tool).toLowerCase());
          return t ? schemaLine(t) : `${slug(s)} has no tool "${args.tool}". Its tools: ${tools.map(x => x.name).join(', ')}`;
        }
        return `${slug(s)} — ${tools.length} tools:\n${tools.map(t => `- ${t.name}${t.annotations?.readOnlyHint ? ' (read-only)' : ''}: ${briefTool(t).description}`).join('\n')}`;
      },
    }, {
      name: 'mcp_call',
      brief: 'Run a tool on an MCP server.',
      description: 'Run one tool of an MCP server with its arguments (an object, as its parameters say).',
      parameters: {
        type: 'object',
        properties: {
          server: serverParam,
          tool: { type: 'string', description: 'The tool name' },
          arguments: { type: 'object', description: 'The tool\'s arguments' },
        },
        required: names.length === 1 ? ['tool'] : ['server', 'tool'],
      },
      activity: (a) => tx('steps.mcpCall', 'Using {{p1}}: {{p2}}', { p1: a?.server || names[0] || 'MCP', p2: a?.tool || '' }),
      async run(args, turn) {
        const s = findServer(list, args.server);
        if (!s) return `No MCP server "${args.server}". Use one of: ${names.join(', ')}.`;
        const callArgs = args.arguments && typeof args.arguments === 'object' ? args.arguments : {};
        const key = `${s.id}\u0000${args.tool}\u0000${JSON.stringify(callArgs)}`;
        if ((failures.get(key) || 0) >= 2) return 'This exact call already failed twice. Do NOT retry it the same way: change the arguments or the tool, or tell the user what blocked you.';
        const { tools, token } = await toolsOf(s, turn?.signal);
        const tool = tools.find(x => x.name === args.tool);
        if (!tool) return `${slug(s)} has no tool "${args.tool}". Its tools: ${tools.map(x => x.name).join(', ')}`;
        const missing = missingArgs(tool, callArgs);
        if (missing.length) return `Missing required argument(s): ${missing.join(', ')}. Nothing was run.\n${schemaLine(tool)}`;

        const readOnly = tool.annotations?.readOnlyHint === true;
        const hit = readOnly ? recent.get(key) : null;
        if (hit && Date.now() - hit.at < REUSE_MS) return `${hit.text}\n(the same call a moment ago — reused)`;

        if (mcpNeedsApproval(s, tool)) {
          const detail = `${slug(s)} → ${tool.name}\n${JSON.stringify(callArgs, null, 2).slice(0, 1500)}${tool.annotations?.destructiveHint ? `\n\n⚠ ${tx('steps.mcpDestructive', 'The server marks this tool as one that can delete or overwrite.')}` : ''}`;
          const ok = await requestApproval({ roomId: ctx.roomId, assistant: ctx.assistant, title: tx('steps.mcpApprove', 'Use {{p1}} on {{p2}}?', { p1: tool.name, p2: slug(s) }), detail, signal: turn?.signal });
          if (turn?.signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
          if (!ok) return 'The user did not approve this call. Do not retry it; ask what they want instead.';
        }
        ctx.onActivity?.(tx('steps.mcpCall', 'Using {{p1}}: {{p2}}', { p1: slug(s), p2: tool.name }));
        try {
          const res = await callTool(s, token, tool.name, callArgs, { signal: turn?.signal });
          const text = resultText(res);
          if (res?.isError) failures.set(key, (failures.get(key) || 0) + 1); else failures.delete(key);
          if (readOnly && !res?.isError) recent.set(key, { at: Date.now(), text });
          return { content: text, trail: { from: slug(s), steps: [{ relation: 'mcp', title: tool.name }] } };
        } catch (e) {
          if (e?.name === 'AbortError') throw e;
          failures.set(key, (failures.get(key) || 0) + 1);
          return `${e?.message || e}${(failures.get(key) || 0) >= 2 ? ' This failed twice — do not retry the same way.' : ''}`;
        }
      },
    }];
  },
};

/** Tests only. */
export const _mcpMemory = { recent, failures };
