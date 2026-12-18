import { findRunner, targetParam } from '../../runner/pick';
import { secretsFor, redact, allowedSecretNames } from '../../secrets/envSecrets';
import { receiveFile } from '../../runner/receive';
import { t as tx } from '../../../i18n';
import { imagesFor } from './images';

const GET_BATCH = 3;
const PUT_BATCH = 8;   // files per upload to a machine (photos are big as base64)
/**
 * run_command — an assistant runs a command on one of YOUR machines
 * (a Command runner connection: tools/vexyline-runner/runner.py).
 *
 * Offered only when a runner is set up AND the assistant has the Commands
 * capability switched on (off by default). Whether a command asks first is
 * the assistant's "Ask before running" setting (services/approvals.js):
 * every command (default), only risky ones, or never — critical commands
 * always ask. The card shows the machine, directory and the exact command.
 * The result — exit code, output (capped), duration, how it was approved —
 * goes back to the assistant and into the steps.
 */
import { appGetState } from '../../appState';
import { loadKey } from '../../llm/secrets';
import { runnerRun, runnerOutputRead, runnerOutputSearch, runnerFileGet, runnerFilePut } from '../../runner/client';
import { File } from 'expo-file-system';
import { approveCommand, approvalModeOf, approvalNote } from '../../approvals';

const allRunners = () => (appGetState().connections?.connections || []).filter(c => c.kind === 'runner');
// The machines THIS assistant may use (round 56): its list when it has one, else all of yours.
const runnersFor = (ctx) => {
  const allowed = ctx?.assistant?.machines;
  return Array.isArray(allowed) && allowed.length ? allRunners().filter(r => allowed.includes(r.id)) : allRunners();
};

// The lookup lives in services/runner/pick.js (shared with workflows).
export { findRunner };
const runnerNames = (ctx) => runnersFor(ctx).map(r => `"${r.label || r.baseUrl}"`).join(', ');

// Which machine produced an output (outputs live on that machine only).
const outputOwner = new Map();

/**
 * Read a retained output wherever it is. The id is taken from whatever the
 * model passed ("out_…;" from the result line included); the machine that
 * produced it is tried first, then the others. Each failure says what to do:
 * expired, on another machine, or an older runner without saved outputs.
 */
async function withOutput(args, turn, fn, ctx = null) {
  const id = (/out_[0-9a-f]{32}/.exec(String(args.output_id || '')) || [])[0];
  if (!id) return 'That is not an output id — they look like out_ followed by 32 hex characters; copy it from the run_command result.';
  const list = runnersFor(ctx);
  const one = args.target ? findRunner(list, args.target) : null;
  const named = one ? [one] : [];
  if (args.target && !one) return `No runner matches "${args.target}". Pass target exactly as one of: ${runnerNames(ctx)} (or omit it).`;
  const owner = list.find(x => x.id === outputOwner.get(id));
  const order = named.length ? named : [...(owner ? [owner] : []), ...list.filter(x => x !== owner)];
  if (!order.length) return 'No runner is set up (Settings → Providers → Command runner).';
  const old = [];
  for (const r of order) {
    try {
      const token = r.hasKey ? await loadKey(r.id) : null;
      const res = await fn(r, token, id);
      outputOwner.set(id, r.id);
      return res;
    } catch (e) {
      if (e?.name === 'AbortError' || turn?.signal?.aborted) throw e;
      if (e?.status === 404 && /output not found/.test(e.detail || '')) continue;     // not on this machine
      if (e?.status === 404) { old.push(r.label || r.baseUrl); continue; }          // route missing: older runner
      if (e?.status === 401) return `The runner on ${r.label} refused the token — check it in Settings → Providers.`;
      return `Could not read ${id} from ${r.label}: ${e?.detail || e?.message || e}`;
    }
  }
  if (old.length) return `The runner on ${old.join(', ')} is an older version that does not keep outputs. Update runner.py there (github.com/vexyline/vexyline-tools) and restart it; the command can then be run again.`;
  return `Output ${id} is not kept on ${order.map(r => r.label).join(' or ')} — outputs are kept for 7 days, on the machine that ran the command. Run the command again if you still need it.`;
}
const MAX_BACK = 6000;
const MAX_ERR = 2000;

export default {
  id: 'runner',
  applies: (ctx) => ctx.assistant?.commands === true && runnersFor(ctx).length > 0,
  system: (ctx) => (ctx.toolsOffered
    ? `You can run commands on the user's machines (${runnersFor(ctx).map(r => r.label || r.baseUrl).join(', ')}) with run_command. ${({ always: 'The user approves each command first — say briefly why you want to run it.', risky: 'Read-only commands run at once; commands that change, delete, install or send things wait for the user\'s approval.', never: 'Commands run without asking (the user chose this), except critical ones; you are responsible for every effect — check before you change anything.' })[approvalModeOf(ctx.assistant)]} Prefer read-only commands; never run destructive ones unless asked. Machine names for target (exactly): ${runnersFor(ctx).map(r => `"${r.label || r.baseUrl}"`).join(', ')}${runnersFor(ctx).length === 1 ? ' — the only one, so target can be omitted' : ''}. A command returns a durable output_id when its preview is incomplete; use read_command_output for ranges or search_command_output to find later content. The user sees the PHONE's workspace: after changing a workspace's files on a machine, call sync_workspace (direction both) so the work shows up there.`
    : null),
  tools: (ctx) => [{
    name: 'run_command',
    brief: "Run a shell command on the user's machine (they approve it first).",
    description: 'Run one shell command on a Command runner machine and get its exit code and output. The user is shown the exact command and must approve it. Keep commands focused; chain with && if needed.',
    parameters: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'The shell command' },
        cwd: { type: 'string', description: 'Directory to run in (default: the runner\'s)' },
        target: targetParam(runnersFor(ctx)),
      },
      required: ['command'],
    },
    activity: (a) => tx('steps.runningOnYourMachine', 'Running on your machine: {{p1}}', { p1: String(a?.command || '').slice(0, 50) }),
    async run(args, turn) {
      const list = runnersFor(ctx);
      const r = findRunner(list, args.target);
      if (!r) return `No runner matches "${args.target}". Pass target exactly as one of: ${runnerNames(ctx)} (or omit it).`;
      const command = String(args.command || '').trim();
      if (!command) return 'Give a command.';
      const where = `${r.label || r.baseUrl}${args.cwd ? ` · ${args.cwd}` : ''}`;
      // Allowed secrets the command names ($NAME) — injected, never shown.
      const secrets = await secretsFor(command);
      const approval = await approveCommand({
        roomId: ctx.roomId, assistant: ctx.assistant,
        title: tx('steps.runOn', 'Run on {{p1}}?', { p1: where }), signal: turn?.signal, code: command,
        detail: secrets.names.length ? `${command}\n\n${tx('steps.usesSecrets', 'Uses secrets: {{names}} (values are not shown)', { names: secrets.names.join(', ') })}` : command,
      });
      if (!approval.ok) return { content: 'The user did not approve this command. Do not retry it; ask what they want instead.', trail: { from: where, steps: [{ relation: 'denied', title: command }] } };
      // The step line shows WHAT runs, while it runs.
      ctx.onActivity?.(tx('steps.running', 'Running: {{p1}}{{p2}}', { p1: String(command).split('\n')[0].slice(0, 70), p2: String(command).includes('\n') ? ' …' : '' }));
      const token = r.hasKey ? await loadKey(r.id) : null;
      const res = await runnerRun({ baseUrl: r.baseUrl, token, command, cwd: args.cwd, env: secrets.env, signal: turn.signal });
      res.stdout = redact(res.stdout, secrets.env); res.stderr = redact(res.stderr, secrets.env);
      const oldRunner = secrets.names.length && !res.env_applied;
      const out = [
        `exit ${res.exit} · ${res.ms} ms · in ${res.cwd} · ${approvalNote(approval)}`,
        res.stdout ? `stdout:\n${res.stdout.slice(-MAX_BACK)}` : '',
        res.stderr ? `stderr:\n${res.stderr.slice(-MAX_ERR)}` : '',
        res.truncated ? '(preview truncated)' : '',
        secrets.names.length ? (oldRunner ? `The runner on ${where} is an older version and did not receive the secrets (${secrets.names.join(', ')}): update runner.py there.` : `Secrets provided as environment variables: ${secrets.names.join(', ')}.`) : '',
        res.output?.id && (outputOwner.set(res.output.id, r.id), true) ? `output_id: ${res.output.id} target: ${r.label || r.baseUrl} (use read_command_output/search_command_output; retained stdout ${res.output.streams?.stdout?.capturedBytes || 0}/${res.output.streams?.stdout?.byteCount || 0} bytes, stderr ${res.output.streams?.stderr?.capturedBytes || 0}/${res.output.streams?.stderr?.byteCount || 0})` : '',
      ].filter(Boolean).join('\n');
      return { content: out, trail: { from: where, steps: [{ relation: `exit ${res.exit}`, title: command }] } };
    },
  }, {
    name: 'read_command_output', brief: 'Read a bounded range from retained command output.',
    description: 'Read later stdout or stderr from a previous run by output_id. from_byte is a byte cursor; each response is bounded and gives the next cursor. The output may be incomplete if the runner storage limit was reached.',
    parameters: { type: 'object', properties: {
      output_id: { type: 'string' }, stream: { type: 'string', enum: ['stdout', 'stderr'] }, from_byte: { type: 'integer', minimum: 0 }, target: targetParam(runnersFor(ctx)),
    }, required: ['output_id'] },
    activity: () => tx('steps.readingRetainedCommandOutput', 'Reading retained command output'),
    async run(args, turn) {
      return withOutput(args, turn, async (r, token, id) => {
        const out = await runnerOutputRead({ baseUrl: r.baseUrl, token, outputId: id, stream: args.stream || 'stdout', from: args.from_byte || 0, signal: turn?.signal });
        return `${out.outputId} ${out.stream} bytes ${out.fromByte}-${out.toByte}/${out.byteCount}${out.complete ? '' : ' (capture incomplete)'} · ${r.label}\n${out.text || '(empty)'}${out.toByte < out.capturedBytes ? `\n[next: from_byte=${out.toByte}]` : ''}`;
      }, ctx);
    },
  }, {
    name: 'search_command_output', brief: 'Search retained command output.',
    description: 'Search a previous command output by output_id using a bounded literal string search. Returns matches with byte cursors and surrounding context.',
    parameters: { type: 'object', properties: {
      output_id: { type: 'string' }, query: { type: 'string' }, stream: { type: 'string', enum: ['stdout', 'stderr'] }, target: targetParam(runnersFor(ctx)),
    }, required: ['output_id', 'query'] },
    activity: () => tx('steps.searchingRetainedCommandOutput', 'Searching retained command output'),
    async run(args, turn) {
      return withOutput(args, turn, async (r, token, id) => {
        const out = await runnerOutputSearch({ baseUrl: r.baseUrl, token, outputId: id, stream: args.stream || 'stdout', query: String(args.query || ''), signal: turn?.signal });
        return `${out.outputId} ${out.stream}: ${out.matches.length} match(es)${out.complete ? '' : ' (capture incomplete)'}\n${out.matches.map(m => `at byte ${m.fromByte}:\n${m.text}`).join('\n---\n') || '(no matches)'}`;
      }, ctx);
    },
  },
  {
      name: 'send_files',
      brief: 'Send files from the machine to the chat: images (a gallery), a .zip (a workspace), documents.',
      description: 'Bring files from a Command runner machine into this conversation. Images (png, jpg, gif, webp) appear in your reply as a gallery the user can swipe through; a .zip becomes a workspace they can browse; PDF, Word and text files become documents. Paths: absolute, ~/…, or relative to the runner\'s folder — inside the runner folder or the user\'s home (or a synced workspace with ws). Up to 60 files, 25 MB each (fetched a few at a time).',
      parameters: {
        type: 'object',
        properties: {
          paths: { type: 'array', items: { type: 'string' }, description: 'File paths on the machine' },
          ws: { type: 'string', description: 'Synced workspace name on the machine (paths are inside it)' },
          target: targetParam(runnersFor(ctx)),
        },
        required: ['paths'],
      },
      activity: (a) => tx('steps.sendingFiles', 'Bringing {{n}} file(s) to the chat', { n: (a?.paths || []).length }),
      async run(args, turn) {
        const list = runnersFor(ctx);
        const r = findRunner(list, args.target);
        if (!r) return `No runner matches "${args.target}". Pass target exactly as one of: ${runnerNames(ctx)} (or omit it).`;
        const paths = (Array.isArray(args.paths) ? args.paths : [args.paths]).filter(Boolean).slice(0, 60);
        if (!paths.length) return 'Give the paths of the files to send.';
        const token = r.hasKey ? await loadKey(r.id) : null;
        // A FEW files per request, each saved before the next batch is fetched
        // (round 38 B3): 23 photos as base64 in one JSON answer crashed the app.
        const ids = []; const lines = [];
        for (let i = 0; i < paths.length; i += GET_BATCH) {
          const batch = paths.slice(i, i + GET_BATCH);
          let res;
          try { res = await runnerFileGet({ baseUrl: r.baseUrl, token, paths: batch, ws: args.ws, signal: turn?.signal }); }
          catch (e) {
            if (e?.name === 'AbortError') throw e;
            // A runner from before file sending answers this route with a bare 404 "not found".
            if (e?.status === 404) return `The runner on ${r.label || r.baseUrl} is an older version that cannot send files. Update runner.py on that machine (github.com/vexyline/vexyline-tools) and restart it, then try again. (Until then, the file can be moved into a synced workspace and read with the workspace tools.)`;
            for (const p of batch) lines.push(`${p}: not sent — ${e?.message || e}`);
            continue;
          }
          for (const path of Object.keys(res.files || {})) {
            const id = await receiveFile({ path, b64: res.files[path], roomId: ctx.roomId, assistantId: ctx.assistant?.id }).catch(e => { lines.push(`${path}: ${e.message}`); return null; });
            res.files[path] = null;   // let the base64 go before the next one
            if (id) { ids.push(id); lines.push(`${path}: sent — entry ${id}`); }
          }
          for (const [path, why] of Object.entries(res.errors || {})) lines.push(`${path}: not sent — ${why}`);
          res = null;
          turn?.progress?.(`${Math.min(i + GET_BATCH, paths.length)} / ${paths.length}`);
        }
        if (ids.length) turn?.attach?.(ids);
        return `${ids.length} of ${paths.length} file(s) in the chat (on your reply).\n${lines.join('\n')}`;
      },
    },
  {
      name: 'send_to_machine',
      brief: 'Copy Library images (with the masks the user painted) to a machine for a script.',
      description: 'Copy image entries from the Library to a folder on the machine, so a script can work on them (inpaint, resize, anything the phone cannot do — simple blur / pixelate of a mask is apply_mask_effect, on the phone). An image with a mask painted by the user also gets its mask next to it as <name>.mask.png (white = the painted area). Give entry ids, or from_folder (a Library folder) with masked_only. Up to 200 per call. Returns the paths on the machine. Bring results back with send_files.',
      parameters: {
        type: 'object',
        properties: {
          entries: { type: 'array', items: { type: 'string' }, description: 'Library entry ids (images)' },
          from_folder: { type: 'string', description: 'Or: every image in this Library folder' },
          masked_only: { type: 'boolean', description: 'Only images with a painted mask' },
          folder: { type: 'string', description: 'Folder on the machine (e.g. ~/vexyline-in/blur); created if needed' },
          target: targetParam(runnersFor(ctx)),
        },
        required: ['folder'],
      },
      activity: (a) => tx('steps.sendingToMachine', 'Copying {{n}} image(s) to the machine', { n: (a?.entries || []).length || a?.from_folder || '' }),
      async run(args, turn) {
        const list = runnersFor(ctx);
        const r = findRunner(list, args.target);
        if (!r) return `No runner matches "${args.target}". Pass target exactly as one of: ${runnerNames(ctx)} (or omit it).`;
        const arts = appGetState().notebook?.artifacts || [];
        const folder = String(args.folder || '~/vexyline-in').replace(/\/+$/, '');
        const files = []; const lines = [];
        let ids = Array.isArray(args.entries) ? args.entries : [];
        if (!ids.length && args.from_folder) {
          const r = imagesFor(ctx, { folder: args.from_folder, masked: args.masked_only ? 'only' : 'any' });
          if (r.error) return r.error;
          ids = r.list.map(a => a.id);
        } else if (args.masked_only) {
          ids = ids.filter(id => arts.find(x => x.id === id)?.annotations?.strokes?.some(st => st.mask));
        }
        if (!ids.length) return 'No images to send: give entries, or from_folder.';
        for (const id of ids.slice(0, 200)) {
          const a = arts.find(x => x.id === id);
          if (!a || a.type !== 'image' || !a.uri) { lines.push(`${id}: not an image entry`); continue; }
          const base = String(a.title || a.id).replace(/[^\p{L}\p{N}\p{M}._-]+/gu, '_').replace(/\.(png|jpe?g|webp|gif)$/i, '').slice(0, 60) || a.id;
          const ext = (a.uri.split('?')[0].split('.').pop() || 'png').toLowerCase();
          // Read per batch below, not all at once: 200 photos in memory as base64 is too much for a phone.
          files.push({ path: `${folder}/${base}.${ext}`, uri: a.uri });
          if (a.maskUri) files.push({ path: `${folder}/${base}.mask.png`, uri: a.maskUri });
          lines.push(`${a.title || a.id} → ${folder}/${base}.${ext}${a.maskUri ? ` (+ ${base}.mask.png)` : ' (no mask)'}`);
        }
        if (!files.length) return lines.join('\n') || 'No images to send.';
        const token = r.hasKey ? await loadKey(r.id) : null;
        // In batches: 200 photos in one request would be hundreds of MB of base64.
        let written = 0; const errs = [];
        for (let i = 0; i < files.length; i += PUT_BATCH) {
          let res;
          const batch = [];
          for (const f of files.slice(i, i + PUT_BATCH)) batch.push({ path: f.path, b64: await new File(f.uri).base64() });
          try { res = await runnerFilePut({ baseUrl: r.baseUrl, token, files: batch, signal: turn?.signal }); }
          catch (e) {
            if (e?.name === 'AbortError') throw e;
            if (e?.status === 404) return `The runner on ${r.label || r.baseUrl} is an older version that cannot receive files. Update runner.py there and restart it.`;
            errs.push(`Could not copy files ${i + 1}–${Math.min(files.length, i + PUT_BATCH)}: ${e?.message || e}`);
            continue;
          }
          written += res.written?.length || 0;
          errs.push(...Object.entries(res.errors || {}).map(([p, why]) => `${p}: not written — ${why}`));
        }
        return [`${written} file(s) on ${r.label || r.baseUrl}:`, ...lines.slice(0, 60), lines.length > 60 ? `… ${lines.length - 60} more` : '', ...errs].filter(Boolean).join('\n');
      },
    },
  {
      name: 'list_secrets',
      brief: 'Names of the secrets you may use in commands (never their values).',
      description: 'The secrets (API tokens) the user allows assistants to use, by NAME. Use one by writing $NAME in run_command, run_script on a machine or a workflow step: it is passed to that command as an environment variable. In code, read it from the environment (os.environ["NAME"], process.env.NAME) — never write a value into a file. You never see the values; output that would show one is redacted.',
      parameters: { type: 'object', properties: {} },
      activity: () => tx('steps.listingSecrets', 'Checking which secrets can be used'),
      async run() {
        const names = await allowedSecretNames();
        return names.length ? `You may use: ${names.map(n => `$${n}`).join(', ')}` : 'No secrets are allowed for assistants. The user can allow one in Settings → Passwords & secrets.';
      },
  }],
};
