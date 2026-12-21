/**
 * AN ASSISTANT ON A HOST, FROM "ANSWERS WITH" (round 42 A1/A6) — no second
 * provider form: the host answers with the provider and model you already
 * chose for it (its first tier), the key read from this phone's keychain and
 * SEALED to that host (services/server/sealTo — only the host can open it).
 *
 *   hostSpecOf(assistant, connections)  pure: { provider, baseUrl, model, connectionId, keyName, needsKey } | null
 *                                       (null: its first model runs on this phone — a host cannot run it)
 *   pushHostConfig(instanceId, assistant, connections, opts)
 *                                       the host keeps its instructions and model and answers for it —
 *                                       in your synced rooms and in every server on that host it is in
 *
 * Called when it is added to a server (servers are host-first: any member
 * can ask it, whether or not its owner's phone is awake), from the Model
 * tab's "Answers on", and again when its instructions or model change.
 */
import { approvalModeOf } from '../../services/approvals';
import { getPreset } from '../../services/llm/types';
import { cleanKeyName, putKey, setHostConfig } from '../../services/server/hostRuns';
import { loadKey } from '../../services/llm/secrets';
import { systemPromptFor } from './blueprint';
import { t as tx } from '../../i18n';

// Vexyline Cloud too (round 85): "Answers with: Vexyline Cloud" said it "runs on this phone" — on the
// Cloud itself the host uses its own key for you (no device key that a restart replaces).
const CLOUD = ['openai', 'anthropic', 'groq', 'gemini', 'custom', 'vexyline'];

export function hostSpecOf(assistant, connections = []) {
  const tier = assistant?.models?.[0] || (assistant?.connectionId ? { connectionId: assistant.connectionId, model: assistant.model } : null);
  return tierSpec(tier, connections);
}

/** One tier of "Answers with" as the host takes it — or null (it runs on this phone). Pure. */
export function tierSpec(tier, connections = []) {
  const conn = tier ? connections.find(x => x.id === tier.connectionId) : null;
  if (!conn || !CLOUD.includes(conn.kind)) return null;
  const model = tier.model || conn.model || '';
  if (!model) return null;
  const preset = getPreset(conn.kind) || {};
  return {
    provider: conn.kind === 'anthropic' ? 'anthropic' : 'openai',
    // The preset's own address for OpenAI / Anthropic (the host knows them); the rest by address.
    baseUrl: conn.kind === 'openai' || conn.kind === 'anthropic' ? null : (conn.baseUrl || preset.baseUrl || null),
    model, connectionId: conn.id, label: conn.label || preset.label || conn.kind,
    keyName: conn.hasKey ? cleanKeyName(`${conn.label || preset.label || conn.kind}_KEY`) : null,
    needsKey: !!conn.hasKey,
  };
}

/**
 * Its NEXT tiers (round 43 A4): the host tries them in order, like the phone,
 * when the one before fails before writing a word. Tiers that run on this
 * phone are left out (a host cannot run them). Pure.
 */
export function fallbackSpecsOf(assistant, connections = []) {
  return (assistant?.models || []).slice(1).map(t => tierSpec(t, connections)).filter(Boolean).slice(0, 4);
}

/**
 * How its replies look (round 43 A1): "work" — its steps and the message's
 * info, like on a phone — or "person" — its words only (a companion). Its own
 * choice, else by its kind: companions and characters talk like people. Pure.
 */
export function replyStyleOf(assistant) {
  if (assistant?.replyStyle === 'work' || assistant?.replyStyle === 'person') return assistant.replyStyle;
  const kind = assistant?.blueprint?.kind;
  return kind === 'companion' || kind === 'character' ? 'person' : 'work';
}

/** Its machine on the host (round 43 A5): a command runner of yours — address and token. Pure. */
export function machineSpecOf(assistant, connections = []) {
  // Round 57: only with Commands ON in its permissions — and one of the machines it may use.
  if (assistant?.commands !== true) return null;
  const id = assistant?.hostMachine;
  if (id && Array.isArray(assistant.machines) && assistant.machines.length && !assistant.machines.includes(id)) return null;
  const m = id ? connections.find(x => x.id === id && x.kind === 'runner') : null;
  if (!m?.baseUrl) return null;
  return { connectionId: m.id, baseUrl: m.baseUrl, label: m.label || 'Machine', keyName: m.hasKey ? cleanKeyName(`${m.label || 'MACHINE'}_TOKEN`) : null };
}

/** → the host's saved config. Throws with a plain message when it cannot. */
export async function pushHostConfig(instanceId, assistant, connections, { answersOn = 'host', dailyTokens = null, withKeys = false } = {}) {
  const spec = hostSpecOf(assistant, connections);
  if ((answersOn === 'host' || withKeys) && !spec) throw new Error(tx('errors.answersOnPhone', 'Its first model in "Answers with" runs on this phone — choose a provider there to answer on a host.'));
  // withKeys: the host may answer for it now and then (a reply handed over — round 43 A7) though "Answers on" says this phone.
  if (spec?.needsKey && (answersOn === 'host' || withKeys)) {
    const key = await loadKey(spec.connectionId);
    if (key) await putKey(instanceId, spec.keyName, key);
  }
  // Its next tiers and its machine: their keys sealed to the host the same way.
  const fallbacks = answersOn === 'host' || withKeys ? fallbackSpecsOf(assistant, connections) : [];
  for (const f of fallbacks) {
    if (!f.needsKey) continue;
    const key = await loadKey(f.connectionId);
    if (key) await putKey(instanceId, f.keyName, key); else f.keyName = null;
  }
  const machine = machineSpecOf(assistant, connections);
  if (machine?.keyName) {
    const token = await loadKey(machine.connectionId);
    if (token) await putKey(instanceId, machine.keyName, token); else machine.keyName = null;
  }
  return setHostConfig(instanceId, {
    id: assistant.id, name: assistant.name,
    instructions: systemPromptFor(assistant) || assistant.systemPrompt || '',
    provider: spec?.provider || 'openai', baseUrl: spec?.baseUrl || null, model: spec?.model || '',
    key: spec?.keyName || null, answersOn,
    ...(dailyTokens != null ? { dailyTokens: Number(dailyTokens) || 0 } : {}),
    tools: ['notify'],
    style: replyStyleOf(assistant),
    fallbacks: fallbacks.map(f => ({ provider: f.provider, baseUrl: f.baseUrl, model: f.model, key: f.keyName || null })),
    machine: machine ? { baseUrl: machine.baseUrl, key: machine.keyName, label: machine.label } : null,
    // Round 57: the host refuses commands when this is false (it ran them anyway before).
    commands: assistant.commands === true,
    // Round 121: "Ask before running" holds on the host too — a command it says to ask about waits in Approvals.
    commandApproval: approvalModeOf(assistant),
  });
}
