/**
 * "Answers with": an ordered list of models, as long as the user wants.
 *
 *   value = [{ connectionId, model?, localModelId? }, …]
 *     #1 answers; if it fails, #2 is tried, and so on (registry tierChain).
 *     Empty = follow the app's "Assistant replies" setting.
 *
 * Each tier: a provider connection + optional specific model (fetched or
 * typed), or the device + optional specific downloaded model.
 * Below: capability chips — what the assistant may use when it answers —
 * and, with Commands on, how often it asks before running one.
 */
import { isWebEngineKind } from '../../services/search/engines';
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSelector } from 'react-redux';

const NO_SERVERS = [];

import { LOCAL_CONNECTION } from '../../services/llm/registry';
import { cloudMachines } from '../../services/machines/cloudMachines';
import { ModelChooser, useConnectionLabel, useDownloadedLLMs, localModelLabel } from './ProviderPicker';
import { assistantStyles } from './styles';
import FolderPicker from '../settings/FolderPicker';
import { modelWeight, weightName, WEIGHTS } from '../../services/llm/routing';
import { t as tx } from '../../i18n';

const label = (c) => c?.label || c?.kind || '?';
const SIZE_LABEL = (w, t) => (w === 'light' ? t('assistant.tiers.sizeLight', 'Light') : w === 'strong' ? t('assistant.tiers.sizeStrong', 'Strong') : t('assistant.tiers.sizeNormal', 'Normal'));

// services/approvals.js APPROVAL_MODES, in the order shown.
const POSTING_OPTIONS = [
  { id: 'off', key: 'assistant.cap.postingOff', label: 'Never' },
  { id: 'ask', key: 'assistant.cap.postingAsk', label: 'Draft for me to approve' },
  { id: 'trusted', key: 'assistant.cap.postingTrusted', label: 'Send when I say now' },
];
const APPROVAL_OPTIONS = [
  { id: 'always', key: 'assistant.cap.approvalAlways', label: 'Every command' },
  { id: 'risky', key: 'assistant.cap.approvalRisky', label: 'Only risky ones' },
  { id: 'never', key: 'assistant.cap.approvalNever', label: 'Never' },
];

function Chip({ icon, text, on, onPress, theme, disabled }) {
  const c = theme.colors;
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="switch" accessibilityState={{ checked: on }}
      style={({ pressed }) => [st.chip, {
        borderColor: on ? c.accent : c.border, backgroundColor: on ? `${c.accent}1F` : 'transparent',
      }, pressed && { opacity: 0.75 }]}>
      <Feather name={icon} size={13} color={on ? c.accent : c.textGhost} />
      <Text style={[st.chipTxt, { color: on ? c.accent : c.textSecondary }]}>{text}</Text>
    </Pressable>
  );
}

/**
 * `part` (round 41 P5): 'models' — the models and their order (the Model
 * tab); 'permissions' — what it may do and use (the Permissions tab: web,
 * documents, commands, MCP servers, Library folders); 'all' — both.
 */
export default function ModelTiers({
  value = [], onChange, capabilities = {}, onCapabilities, disabled, theme, t, part = 'all', hideFolders = false,
}) {
  const showModels = part !== 'permissions';
  const showPerms = part !== 'models';
  const s = assistantStyles(theme);
  const c = theme.colors;
  const mcpServers = useSelector(st0 => st0.mcp?.servers || NO_SERVERS);
  const { connections, defaultConnection } = useConnectionLabel(null);
  const downloaded = useDownloadedLLMs();
  const [open, setOpen] = useState(null);     // index whose model chooser is open
  const [adding, setAdding] = useState(false);

  const byId = useMemo(() => new Map([[LOCAL_CONNECTION.id, LOCAL_CONNECTION], ...connections.map(x => [x.id, x])]), [connections]);
  // Round 56: your machines (runners) and your web search engines, to pick from.
  const allConns = useSelector(st0 => st0.connections?.connections || NO_SERVERS);
  const machineList = useMemo(() => allConns.filter(x => x.kind === 'runner'), [allConns]);
  const engines = useMemo(() => allConns.filter(x => x.id !== 'local' && isWebEngineKind(x.kind)), [allConns]);
  // Round 122: your CLOUD machines too — an assistant answering on the host runs its commands there,
  // but this list showed only machines paired through a runner ("I have a cloud machine running and
  // it shows no machine it can use").
  const hosts = useSelector(st0 => st0.instances?.list || NO_SERVERS);
  const [cloud, setCloud] = useState([]);
  const wantCloud = showPerms && capabilities.commands === true;
  useEffect(() => {
    if (!wantCloud || !hosts.length) return undefined;
    let on = true;
    Promise.all(hosts.map(h => cloudMachines(h.id).then(r => (r?.machines || []).map(m => ({ ...m, host: h.label || h.name || h.url || '' }))).catch(() => [])))
      .then(lists => { if (on) setCloud(lists.flat()); });
    return () => { on = false; };
  }, [wantCloud, hosts]);
  const tiers = value || [];
  const set = (next) => onChange(next);
  const patch = (i, p) => set(tiers.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= tiers.length) return;
    const next = tiers.slice(); const [x] = next.splice(i, 1); next.splice(j, 0, x); set(next);
  };
  const add = (tier) => { set([...tiers, tier]); setAdding(false); };

  const subtitleOf = (tr, conn) => {
    if (tr.connectionId === 'local') {
      return tr.localModelId ? localModelLabel(tr.localModelId) : t('assistant.tiers.inUse', 'Model in use');
    }
    return tr.model || conn?.model || t('assistant.tiers.default', 'Provider default');
  };

  return (
    <View style={s.section}>
      {showModels && (<>
      <View style={st.head}>
        <Text style={s.label}>{t('assistant.provider.title', 'Answers with')}</Text>
        <Text style={[s.hint, { flex: 1, textAlign: 'right' }]}>
          {tiers.length > 1 ? t('assistant.tiers.order', 'Tried in order') : ''}
        </Text>
      </View>

      {!tiers.length && (
        <View style={[st.card, st.dashed, { borderColor: c.border, backgroundColor: c.bgSurface || c.bgElevated }]}>
          <Feather name="link" size={16} color={c.textSecondary} />
          <View style={{ flex: 1 }}>
            <Text style={[st.title, { color: c.textPrimary }]}>{t('assistant.provider.default', 'Same as the app')}</Text>
            <Text style={[st.sub, { color: c.textGhost }]}>
              {`${label(defaultConnection)}${defaultConnection.model ? ` · ${defaultConnection.model}` : ''}`}
            </Text>
          </View>
        </View>
      )}

      {tiers.map((tr, i) => {
        const conn = byId.get(tr.connectionId);
        const local = tr.connectionId === 'local';
        return (
          <View key={`${tr.connectionId}_${i}`} style={[st.card, { borderColor: i === 0 ? c.accent : c.border, backgroundColor: c.bgSurface || c.bgElevated }]}>
            <View style={st.row}>
              <View style={[st.badge, { backgroundColor: i === 0 ? c.accent : `${c.textGhost}33` }]}>
                <Text style={[st.badgeTxt, { color: i === 0 ? c.bgBase : c.textSecondary }]}>{i + 1}</Text>
              </View>
              <Feather name={local ? 'cpu' : 'cloud'} size={15} color={c.textSecondary} />
              <Pressable style={{ flex: 1, minWidth: 0 }} onPress={() => setOpen(open === i ? null : i)} disabled={disabled}>
                <Text style={[st.title, { color: conn ? c.textPrimary : c.danger }]} numberOfLines={1}>
                  {conn ? label(conn) : t('assistant.tiers.missing', 'Removed connection')}
                </Text>
                <Text style={[st.sub, { color: c.textGhost }]} numberOfLines={1}>
                  {subtitleOf(tr, conn)}  <Text style={{ color: c.accent }}>{open === i ? '▲' : t('assistant.tiers.change', 'change')}</Text>
                </Text>
              </Pressable>
              {tiers.length > 1 && (() => {
                // Size: detected from the name; a tap cycles auto → light → normal → strong.
                const w = weightName(modelWeight(tr, conn, local && tr.localModelId ? localModelLabel(tr.localModelId) : null));
                const next = WEIGHTS[(WEIGHTS.indexOf(tr.weight || 'auto') + 1) % WEIGHTS.length];
                return (
                  <Pressable onPress={() => patch(i, { weight: next === 'auto' ? undefined : next })} disabled={disabled} hitSlop={6}
                    accessibilityLabel={t('assistant.tiers.sizeA11y', 'Model size: {{size}}. Tap to change', { size: SIZE_LABEL(w, t) })}
                    style={[st.size, { borderColor: tr.weight ? c.accent : c.border }]}>
                    <Text style={[st.sizeTxt, { color: tr.weight ? c.accent : c.textGhost }]}>{SIZE_LABEL(w, t)}</Text>
                  </Pressable>
                );
              })()}
              <Pressable accessibilityRole="button" accessibilityLabel={tx('common.moveUp', 'Move up')} onPress={() => move(i, -1)} disabled={disabled || i === 0} hitSlop={6}>
                <Feather name="arrow-up" size={16} color={i === 0 ? c.border : c.textSecondary} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={tx('common.remove', 'Remove')} onPress={() => set(tiers.filter((_, j) => j !== i))} disabled={disabled} hitSlop={6}>
                <Feather name="x" size={16} color={c.textGhost} />
              </Pressable>
            </View>
            {open === i && conn && !local && (
              <ModelChooser connection={conn} model={tr.model || null} onModel={m => patch(i, { model: m })}
                disabled={disabled} theme={theme} t={t} s={s} />
            )}
            {open === i && local && (
              <View style={[s.chipRow, { paddingLeft: 36, paddingTop: 8 }]}>
                <Pressable onPress={() => patch(i, { localModelId: null })} style={[s.chip, !tr.localModelId && s.chipOn]}>
                  <Text style={[s.chipText, !tr.localModelId && s.chipTextOn]}>{t('assistant.tiers.inUse', 'Model in use')}</Text>
                </Pressable>
                {downloaded.map(id => (
                  <Pressable key={id} onPress={() => patch(i, { localModelId: id })} style={[s.chip, tr.localModelId === id && s.chipOn]}>
                    <Text style={[s.chipText, tr.localModelId === id && s.chipTextOn]} numberOfLines={1}>{localModelLabel(id)}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        );
      })}

      {adding ? (
        <View style={[st.card, { borderColor: c.border, gap: 6 }]}>
          <Text style={[st.sub, { color: c.textGhost }]}>{t('assistant.tiers.pick', 'Add which model?')}</Text>
          {[LOCAL_CONNECTION, ...connections].map(cn => (
            <Pressable key={cn.id} onPress={() => add({ connectionId: cn.id, model: null, localModelId: null })}
              style={({ pressed }) => [st.row, st.option, pressed && { opacity: 0.7 }]}>
              <Feather name={cn.id === 'local' ? 'cpu' : 'cloud'} size={15} color={c.textSecondary} />
              <Text style={[st.title, { color: c.textPrimary, flex: 1 }]} numberOfLines={1}>{label(cn)}</Text>
              <Text style={[st.sub, { color: c.textGhost }]} numberOfLines={1}>{cn.id === 'local' ? t('assistant.tiers.offline', 'offline') : (cn.model || '')}</Text>
            </Pressable>
          ))}
          <Pressable onPress={() => setAdding(false)} style={{ alignSelf: 'flex-end', padding: 4 }}>
            <Text style={[st.sub, { color: c.textSecondary }]}>{t('common.cancel', 'Cancel')}</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable onPress={() => setAdding(true)} disabled={disabled}
          style={({ pressed }) => [st.addBtn, { borderColor: c.border }, pressed && { backgroundColor: c.bgElevated }]}>
          <Feather name="plus" size={15} color={c.accent} />
          <Text style={[st.title, { color: c.accent }]}>
            {tiers.length ? t('assistant.tiers.addFallback', 'Add a fallback model') : t('assistant.tiers.add', 'Choose a model')}
          </Text>
        </Pressable>
      )}

      {/* Two or more models: the task may pick which goes first. */}
      {onCapabilities && tiers.length > 1 && (
        <Pressable onPress={() => onCapabilities({ ...capabilities, routeByTask: capabilities.routeByTask === false })} disabled={disabled}
          accessibilityRole="switch" accessibilityState={{ checked: capabilities.routeByTask !== false }}
          style={({ pressed }) => [st.route, { borderColor: capabilities.routeByTask !== false ? c.accent : c.border }, pressed && { opacity: 0.8 }]}>
          <Feather name="shuffle" size={15} color={capabilities.routeByTask !== false ? c.accent : c.textGhost} />
          <View style={{ flex: 1 }}>
            <Text style={[st.title, { color: c.textPrimary }]}>{t('assistant.tiers.routeTitle', 'Pick the model per task')}</Text>
            <Text style={[st.sub, { color: c.textGhost }]}>
              {t('assistant.tiers.routeHint', 'Light tasks (running a saved workflow, a simple command, "send more") start on the lightest model; documents and code on the strongest. A light model hands over to a stronger one when needed.')}
            </Text>
          </View>
          <Feather name={capabilities.routeByTask !== false ? 'check-circle' : 'circle'} size={18} color={capabilities.routeByTask !== false ? c.accent : c.textGhost} />
        </Pressable>
      )}

      </>)}

      {showPerms && onCapabilities && (
        <View style={st.caps}>
          <Chip theme={theme} icon="globe" text={t('assistant.cap.web', 'Web')} on={capabilities.webSearch !== false}
            disabled={disabled} onPress={() => onCapabilities({ ...capabilities, webSearch: capabilities.webSearch === false })} />
          <Chip theme={theme} icon="file-text" text={t('assistant.cap.docs', 'Documents')} on={capabilities.documents !== false}
            disabled={disabled} onPress={() => onCapabilities({ ...capabilities, documents: capabilities.documents === false })} />
          {/* Off unless switched on: runs commands on your machines (each approved). */}
          <Chip theme={theme} icon="terminal" text={t('assistant.cap.commands', 'Commands')} on={capabilities.commands === true}
            disabled={disabled} onPress={() => onCapabilities({ ...capabilities, commands: capabilities.commands !== true })} />
        </View>
      )}
      {/* Web on (round 56): which search engines, in order — #1 preferred, the next when it fails. */}
      {showPerms && onCapabilities && capabilities.webSearch !== false && engines.length > 1 && (
        <View style={st.approval}>
          <Text style={[s.hint, { marginBottom: 6 }]}>{t('assistant.cap.enginesTitle', 'Search engines it may use (tap in order: 1 is preferred)')}</Text>
          <View style={s.chipRow}>
            {engines.map(e => {
              const list = capabilities.searchEngines || [];
              const at = list.indexOf(e.id);
              return (
                <Pressable key={e.id} disabled={disabled}
                  onPress={() => onCapabilities({ ...capabilities, searchEngines: at >= 0 ? list.filter(x => x !== e.id) : [...list, e.id] })}
                  accessibilityRole="checkbox" accessibilityState={{ checked: at >= 0 }}
                  style={({ pressed }) => [s.chip, at >= 0 && s.chipOn, pressed && { opacity: 0.75 }]}>
                  <Text style={[s.chipText, at >= 0 && s.chipTextOn]}>{at >= 0 ? `${at + 1} · ` : ''}{e.label || e.kind}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[s.hint, { marginTop: 6 }]}>
            {(capabilities.searchEngines || []).length
              ? t('assistant.cap.enginesHint', 'It searches with #1; when that fails or does not answer, the next. You can also name one in your message.')
              : t('assistant.cap.enginesAllHint', 'None picked: all of them — the one in Routing first, the others if it fails.')}
          </Text>
        </View>
      )}
      {/* Commands on: which of your machines (round 56). */}
      {showPerms && onCapabilities && capabilities.commands === true && (machineList.length > 0 || cloud.length > 0) && (
        <View style={st.approval}>
          <Text style={[s.hint, { marginBottom: 6 }]}>{t('assistant.cap.machinesTitle', 'Machines it may use')}</Text>
          {cloud.map(m => (
            <View key={`cloud:${m.id}`} style={st.cloudRow}>
              <Feather name="cloud" size={15} color={m.state === 'running' ? c.accent : c.textGhost} />
              <Text style={{ flex: 1, color: c.textPrimary, fontSize: 14 }} numberOfLines={1}>{m.name}</Text>
              <Text style={{ color: m.state === 'running' ? c.accent : c.textGhost, fontSize: 12 }}>{m.state === 'running' ? t('machines.running', 'running') : t('machines.stopped', 'stopped')}</Text>
            </View>
          ))}
          {cloud.length > 0 && <Text style={[s.hint, { marginBottom: machineList.length ? 8 : 0 }]}>{t('assistant.cap.cloudHint', 'Your cloud machine: when it answers on your host, it runs commands there (it starts by itself when stopped).')}</Text>}
          {machineList.length > 0 && <View style={s.chipRow}>
            {machineList.map(m => {
              const list = capabilities.machines || [];
              const on = list.includes(m.id);
              return (
                <Pressable key={m.id} disabled={disabled}
                  onPress={() => onCapabilities({ ...capabilities, machines: on ? list.filter(x => x !== m.id) : [...list, m.id] })}
                  accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                  style={({ pressed }) => [s.chip, on && s.chipOn, pressed && { opacity: 0.75 }]}>
                  <Text style={[s.chipText, on && s.chipTextOn]}>{m.label || m.baseUrl}</Text>
                </Pressable>
              );
            })}
          </View>}
          {machineList.length > 0 && <Text style={[s.hint, { marginTop: 6 }]}>
            {(capabilities.machines || []).length ? t('assistant.cap.machinesHint', 'Only these. Others are not offered to it.') : t('assistant.cap.machinesAllHint', 'None picked: every machine you have.')}
          </Text>}
        </View>
      )}
      {/* Commands on: how much it may do on its own. Critical commands always ask. */}
      {showPerms && onCapabilities && capabilities.commands === true && (
        <View style={st.approval}>
          <Text style={[s.hint, { marginBottom: 6 }]}>{t('assistant.cap.approvalTitle', 'Ask before running a command')}</Text>
          <View style={s.chipRow}>
            {APPROVAL_OPTIONS.map(o => {
              const on = (capabilities.commandApproval || 'always') === o.id;
              return (
                <Pressable key={o.id} onPress={() => onCapabilities({ ...capabilities, commandApproval: o.id })} disabled={disabled}
                  accessibilityRole="radio" accessibilityState={{ checked: on }}
                  style={({ pressed }) => [s.chip, on && s.chipOn, pressed && { opacity: 0.75 }]}>
                  <Text style={[s.chipText, on && s.chipTextOn]}>{t(o.key, o.label)}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[s.hint, { marginTop: 6 }]}>
            {(capabilities.commandApproval || 'always') === 'never'
              ? t('assistant.cap.approvalNeverHint', 'Runs commands and scripts on your machines by itself. Commands that could wipe a disk, your home folder or shut the machine down still ask.')
              : (capabilities.commandApproval || 'always') === 'risky'
                ? t('assistant.cap.approvalRiskyHint', 'Read-only commands run at once. Anything that deletes, moves, installs, pushes, writes files or sends data asks first.')
                : t('assistant.cap.approvalAlwaysHint', 'Every command waits for your Approve.')}
          </Text>
        </View>
      )}
      {/* Posting to other rooms it is in (round 55): never without you. */}
      {showPerms && onCapabilities && (
        <View style={st.approval}>
          <Text style={[s.hint, { marginBottom: 6 }]}>{t('assistant.cap.postingTitle', 'Posting to other rooms it is in')}</Text>
          <View style={s.chipRow}>
            {POSTING_OPTIONS.map(o => {
              const on = (capabilities.roomPosting || 'ask') === o.id;
              return (
                <Pressable key={o.id} onPress={() => onCapabilities({ ...capabilities, roomPosting: o.id })} disabled={disabled}
                  accessibilityRole="radio" accessibilityState={{ checked: on }}
                  style={({ pressed }) => [s.chip, on && s.chipOn, pressed && { opacity: 0.75 }]}>
                  <Text style={[s.chipText, on && s.chipTextOn]}>{t(o.key, o.label)}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[s.hint, { marginTop: 6 }]}>
            {(capabilities.roomPosting || 'ask') === 'off'
              ? t('assistant.cap.postingOffHint', 'It never posts anywhere but here.')
              : (capabilities.roomPosting || 'ask') === 'trusted'
                ? t('assistant.cap.postingTrustedHint', 'When you tell it to send now, it sends without a draft. Otherwise you approve a draft first. Every post is listed in the room\'s info.')
                : t('assistant.cap.postingAskHint', 'Each post is a draft you approve here before it goes. Every post is listed in the room\'s info.')}
          </Text>
        </View>
      )}
      {/* MCP servers: the ones marked "every assistant" are on (and fixed);
          the others are this assistant's choice. */}
      {showPerms && onCapabilities && mcpServers.length > 0 && (
        <View style={st.approval}>
          <Text style={[s.hint, { marginBottom: 6 }]}>{t('assistant.cap.mcpTitle', 'MCP servers it may use')}</Text>
          <View style={s.chipRow}>
            {mcpServers.map((sv) => {
              const chosen = (capabilities.mcpServers || []).includes(sv.id);
              const on = sv.everyone || chosen;
              return (
                <Pressable key={sv.id} disabled={disabled || sv.everyone}
                  onPress={() => onCapabilities({ ...capabilities, mcpServers: chosen ? (capabilities.mcpServers || []).filter(x => x !== sv.id) : [...(capabilities.mcpServers || []), sv.id] })}
                  accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: sv.everyone }}
                  style={({ pressed }) => [s.chip, on && s.chipOn, pressed && { opacity: 0.75 }, sv.enabled === false && { opacity: 0.5 }]}>
                  <Text style={[s.chipText, on && s.chipTextOn]}>{`${sv.name || sv.url}${sv.everyone ? ` · ${t('assistant.cap.mcpEveryone', 'all')}` : ''}`}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[s.hint, { marginTop: 6 }]}>{t('assistant.cap.mcpHint', 'Servers marked "every assistant" are always on. Settings → MCP servers adds servers and sets how calls are approved.')}</Text>
        </View>
      )}
      {showPerms && onCapabilities && !hideFolders && <FolderAccess capabilities={capabilities} onCapabilities={onCapabilities} disabled={disabled} theme={theme} t={t} s={s} />}
      {showPerms && <Text style={s.hint}>
        {t('assistant.tiers.hint', 'Web: may search Wikipedia and the web. Documents: may write long results to the Library. Both need a model that supports tools.')}
      </Text>}
    </View>
  );
}

const NO_FOLDERS = [];
/** Your Library folders it may always read (round 41 P5) — the same control as a server's (round 42 A5). */
function FolderAccess({ capabilities, onCapabilities, disabled, theme, t, s }) {
  const folders = useSelector(st0 => st0.notebook?.folders || NO_FOLDERS);
  const own = useMemo(() => folders.filter(f => !f.serverId), [folders]);
  const picked = capabilities.folders || [];
  const [some, setSome] = useState(picked.length > 0);
  return (
    <View style={st.approval}>
      <Text style={[s.hint, { marginBottom: 2 }]}>{t('assistant.cap.foldersTitle', 'Library folders it can read')}</Text>
      <FolderPicker folders={own} value={some ? picked : null} disabled={disabled} c={theme.colors} t={t}
        onChange={(v) => { setSome(Array.isArray(v)); onCapabilities({ ...capabilities, folders: v || [] }); }}
        allLabel={t('assistant.cap.foldersDefault', 'What it made and its conversations')}
        someLabel={t('assistant.cap.foldersAlso', 'Also everything in these folders')} />
    </View>
  );
}

const st = StyleSheet.create({
  cloudRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  head: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  // Round 133: the cards of Settings and Routing — hairline, the same corners and inner room (no dashed
  // boxes stacked on each other).
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 8 },
  dashed: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  option: { paddingVertical: 8, paddingHorizontal: 4 },
  badge: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  badgeTxt: { fontSize: 11, fontWeight: '800' },
  title: { fontSize: 14, fontWeight: '600' },
  sub: { fontSize: 12, marginTop: 1 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, height: 44, paddingHorizontal: 14, marginBottom: 4 },
  caps: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 6 },
  approval: { marginBottom: 10 },
  size: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, height: 22, justifyContent: 'center' },
  sizeTxt: { fontSize: 11, fontWeight: '700' },
  route: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 14, padding: 10, marginBottom: 10 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  chipTxt: { fontSize: 12.5, fontWeight: '600' },
});
