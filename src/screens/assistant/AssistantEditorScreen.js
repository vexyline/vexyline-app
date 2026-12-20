import { ScreenHeader, PillButton } from '../../components/chrome/BarKit';
import { EditorSections } from '../../components/settings/SettingsPrimitives';
import { afterInteractions } from '../../utils/afterInteractions';
import TabBar from '../../components/ui/TabBar';
import Skeleton from '../../components/ui/Skeleton';
/**
 * AssistantEditorScreen — create, edit, or customise a copy.
 *
 *   navigate('AssistantEditor')                           create: one prompt
 *   navigate('AssistantEditor', { assistantId })          edit
 *   navigate('AssistantEditor', { cloneFrom })            copy of any assistant
 *   navigate('AssistantEditor', { draftJobId })           a finished design job
 *
 * Designing runs as a JOB (services/assistants/designJob.js). Closing this
 * screen does not stop it; it shows in the Notebook's dock and opens back
 * here when tapped. "Answers with" is chosen BEFORE designing, and the design
 * runs on that connection (then the app's, then any provider added).
 *
 * CREATE is one description. The generator turns it into a blueprint (kind,
 * persona, goals, style, what to track, memory strategy); the app compiles
 * the actual system prompt and note-taking instruction from it with its own
 * rules. The user sees the result and can edit fields directly or describe a
 * change in words.
 *
 * Permissions decide what's editable: built-ins and installed assistants show
 * the design read-only but still let you switch the provider and manage your
 * notes (they're about you, not the assistant).
 *
 * Speed: nothing here touches SQLite on the first frame (notes load after the
 * transition), styles are cached per theme, and create mode renders only the
 * composer.
 */
import { instantBack } from '../../features/navigation/instantBack';
import { copyName } from '../../utils/copyName';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { notify } from '../../ui/notifyStore';
import { serverText } from '../../services/server/protocol';
import { View, Text, StyleSheet, Pressable, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { useDispatch, useSelector, useStore } from 'react-redux';

import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { addContact, updateContact, removeContact } from '../../store/slices/contactsSlice';
import { forgetAssistant } from '../../db/snapshots';
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';
import { SectionHeader, Card, Row } from '../../components/settings/SettingsPrimitives';

import { blueprintOf, normalizeBlueprint } from '../../features/assistants/blueprint';
import { toContactRecord } from '../../features/assistants/record';
import { canEditAssistant, canChangeModel } from '../../features/assistants/permissions';
import { useAssistantDraft } from '../../features/assistants/useAssistantDraft';
import { useAssistantNotes } from '../../features/assistants/useAssistantNotes';
import PromptComposer from '../../components/assistants/PromptComposer';
import BlueprintEditor from '../../components/assistants/BlueprintEditor';
import ModelTiers from '../../components/assistants/ModelTiers';
import ModelRequiredBanner from '../../components/assistants/ModelRequiredBanner';
import HostAnswering from '../../components/assistants/HostAnswering';
import AssistantRouting, { cleanRoles } from '../../components/assistants/AssistantRouting';
import { openAssistantSettings, assistantSettingsAccess } from '../../features/servers/openAssistantSettings';
import AppAccess from '../../components/assistants/AppAccess';
import ServerAssistantAccess from '../../components/servers/ServerAssistantAccess';
import ServerAnswering from '../../components/servers/ServerAnswering';
import { useLLMStatus } from '../../features/llm/useLLMStatus';
import { assistantStyles } from '../../components/assistants/styles';
import { t as tx } from '../../i18n';


export default function AssistantEditorScreen({ route, navigation }) {
  const [tab, setTab] = useState(route?.params?.tab || 'profile');
  // Render the heavy body after the navigation transition: entering and
  // leaving no longer stall on it (visible on mid-range phones).
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const task = afterInteractions(() => setReady(true));
    return () => task.cancel();
  }, []);
  const theme = useTheme();
  const t = useT();
  const dispatch = useDispatch();
  const insets = useSafeAreaInsets();
  const s = makeStyles(theme);
  const a = assistantStyles(theme);
  const c = theme.colors;

  const assistantId = route.params?.assistantId || null;
  const draftJobId = route.params?.draftJobId || null;
  const cloneFrom = route.params?.cloneFrom || null;
  const editServerId = route.params?.serverId || null;
  const editServer = useSelector(st => (editServerId ? (st.contacts?.servers || []).find(x => x.id === editServerId) : null)) || null;
  const existing = useSelector(st => (assistantId ? st.contacts.contacts.find(x => x.id === assistantId) : null));
  const source = useSelector(st => (cloneFrom ? st.contacts.contacts.find(x => x.id === cloneFrom) : null));
  const storeRef = useStore();
  const userId = useSelector(st => st.auth?.user?.id || null);

  const editable = existing ? canEditAssistant(existing, userId) : true;
  const providerEditable = existing ? canChangeModel(existing, userId) : true;
  // Round 98: in a server's context the editor is its OWNER's only (an assistant added from a server
  // or from search is someone else's): others go to the server's part — or nowhere.
  const notOwnerHere = !!editServer && !!existing && (!!existing.serverRef || existing.source === 'installed' || !editable);
  useEffect(() => {
    if (!notOwnerHere) return;
    navigation.goBack();
    setTimeout(() => openAssistantSettings(navigation, { server: editServer, assistantId: existing.id, access: assistantSettingsAccess({ server: editServer, assistantId: existing.id, contacts: [], userId }) }), 0);
  }, [notOwnerHere]);   // eslint-disable-line react-hooks/exhaustive-deps

  // Initial blueprint is read once; later store changes don't clobber edits.
  const [initial] = useState(() => {
    if (existing) return blueprintOf(existing);
    if (source) {
      const bp = blueprintOf(source);
      // "(copy)", then "(copy 2)", "(copy 3)"… — never two with the same name.
      const taken = (storeRef.getState().contacts?.contacts || []).map(x => x.name);
      return { ...bp, name: copyName(bp.name, taken, t('assistant.copySuffix', 'copy'), 40) };
    }
    return null;
  });
  const [connectionId, setConnectionId] = useState(
    () => (existing ? existing.connectionId ?? null : source?.connectionId ?? null),
  );
  const [model, setModel] = useState(() => (existing ? existing.model ?? null : source?.model ?? null));
  const [localModelId, setLocalModelId] = useState(() => (existing ? existing.localModelId ?? null : source?.localModelId ?? null));
  const [webSearch, setWebSearch] = useState(() => (existing ? existing.webSearch !== false : source?.webSearch !== false));
  const [documents, setDocuments] = useState(() => ((existing || source)?.documents !== false));
  const [commands, setCommands] = useState(() => ((existing || source)?.commands === true));
  const [commandApproval, setCommandApproval] = useState(() => (existing || source)?.commandApproval || 'always');
  // Round 55: may it post to other rooms it is in — off / ask (drafts) / trusted (sends when you say "now").
  const [roomPosting, setRoomPosting] = useState(() => (existing || source)?.roomPosting || 'ask');
  // Round 56: which of your machines it may run commands on, and which web search engines (in order).
  const [machines, setMachines] = useState(() => (existing || source)?.machines || []);
  const [searchEngines, setSearchEngines] = useState(() => (existing || source)?.searchEngines || []);
  // With 2+ models: light tasks go to the lightest one (services/llm/routing).
  const [routeByTask, setRouteByTask] = useState(() => (existing || source)?.routeByTask !== false);
  const [mcpServers, setMcpServers] = useState(() => (existing || source)?.mcpServers || []);
  const [folders, setFolders] = useState(() => (existing || source)?.folders || []);   // round 41 P5
  // Round 132: its own routing (seeing, making pictures, its voice) — unset jobs follow Settings → Routing.
  const [roles, setRoles] = useState(() => (existing || source)?.roles || {});
  const allConnections = useSelector(st => st.connections.connections);
  // Fallback tiers. Older records have one connection/model: that is tier #1.
  const [tiers, setTiersState] = useState(() => {
    const r = existing || source;
    if (r?.models?.length) return r.models;
    return r?.connectionId ? [{ connectionId: r.connectionId, model: r.model || null, localModelId: r.localModelId || null }] : [];
  });
  // Tier #1 also fills the single-connection fields older code reads.
  const setTiers = useCallback((next) => {
    setTiersState(next);
    const first = next[0] || null;
    setConnectionId(first?.connectionId || null);
    setModel(first?.model || null);
    setLocalModelId(first?.localModelId || null);
  }, []);
  const caps = { webSearch, documents, commands, commandApproval, roomPosting, machines, searchEngines, routeByTask, mcpServers, folders };
  const setCaps = useCallback((v) => {
    setWebSearch(v.webSearch !== false); setDocuments(v.documents !== false); setCommands(v.commands === true);
    setCommandApproval(v.commandApproval || 'always');
    setRoomPosting(v.roomPosting || 'ask');
    setMachines(Array.isArray(v.machines) ? v.machines : []);
    setSearchEngines(Array.isArray(v.searchEngines) ? v.searchEngines : []);
    setRouteByTask(v.routeByTask !== false);
    setMcpServers(Array.isArray(v.mcpServers) ? v.mcpServers : []);
    setFolders(Array.isArray(v.folders) ? v.folders : []);
  }, []);
  const draft = useAssistantDraft(initial, { draftJobId, connectionId, model, localModelId, tiers });
  const [prompt, setPrompt] = useState('');

  // A new assistant designed by a provider while the device has no model:
  // pre-select that provider, or "Same as the app" would answer on a device
  // that can't — and the first message would fail. Visible and changeable.
  const localStatus = useLLMStatus('chat', null);
  const answeredById = draft.outcome?.answeredBy?.connectionId || null;
  useEffect(() => {
    if (existing || connectionId || !answeredById || answeredById === 'local') return;
    if (localStatus.kind === 'hosted' && !localStatus.fallback) return;   // the app already uses a provider
    setTiers([{ connectionId: answeredById, model: null, localModelId: null }]);
  }, [answeredById]); // eslint-disable-line react-hooks/exhaustive-deps

  const { notes, remove: dropNote } = useAssistantNotes(existing?.id || null);
  const trackLabel = useCallback(
    key => draft.blueprint?.tracks?.find(tr => tr.key === key)?.label || null,
    [draft.blueprint],
  );

  const hasDesign = !!draft.blueprint;
  const canSave = hasDesign && !draft.working
    && (editable ? !!draft.blueprint.name?.trim() : providerEditable);

  // The ✓ saves EVERYTHING on the screen (round 52), wherever it belongs: the assistant here, where it
  // answers (your host), and — opened from a server — how it answers in that server.
  const hostRef = useRef(null);
  const serverRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const save = useCallback(async () => {
    if (!canSave || saving) return;
    setSaving(true);
    const parts = await Promise.allSettled([hostRef.current?.saveIfChanged?.(), serverRef.current?.saveIfChanged?.()]);
    setSaving(false);
    const failed = parts.find(x => x.status === 'rejected');
    if (failed) {
      notify({ kind: 'error', icon: 'alert-triangle', text: t('assistant.saveFailed', 'Not saved'), detail: serverText(failed.reason) || failed.reason?.message || null });
      return;
    }
    if (existing && !editable) {
      dispatch(updateContact({ id: existing.id, connectionId, model, localModelId, webSearch, documents, commands, commandApproval, roomPosting, machines, searchEngines, routeByTask, mcpServers, folders, models: tiers, roles: cleanRoles(roles, allConnections) }));
    } else {
      const bp = normalizeBlueprint(draft.blueprint);
      const record = {
        ...toContactRecord(bp, { existing, ownerId: userId, connectionId }),
        model, localModelId, webSearch, documents, commands, commandApproval, roomPosting, machines, searchEngines, routeByTask, mcpServers, folders, models: tiers,
        roles: cleanRoles(roles, allConnections),
      };
      dispatch(existing ? updateContact(record) : addContact(record));
    }
    instantBack(navigation);
  }, [canSave, saving, t, existing, editable, connectionId, model, localModelId, webSearch, documents, commands, commandApproval, roomPosting, machines, searchEngines, routeByTask, mcpServers, folders, tiers, roles, allConnections, draft.blueprint, userId, dispatch, navigation]);

  const destroy = useCallback(() => {
    if (!existing) return;
    ConfirmDialogService.show({
      title: t('assistant.deleteTitle', 'Delete {{name}}?', { name: existing.name }),
      message: t('assistant.deleteBody',
        'Its notes about you are deleted too. Rooms stay, and show it as removed.'),
      confirmLabel: t('common.delete', 'Delete'),
      destructive: true,
      onConfirm: () => {
        forgetAssistant(existing.id).catch(() => {});
        dispatch(removeContact(existing.id));
        instantBack(navigation);
      },
    });
  }, [dispatch, existing, navigation, t]);

  // Closing does NOT stop a running design: it continues as a job and can be
  // reopened from the Notebook.
  const close = useCallback(() => instantBack(navigation), [navigation]);

  const title = existing
    ? (editable ? t('assistant.editTitle', 'Edit assistant') : existing.name)
    : cloneFrom
      ? t('assistant.cloneTitle', 'Customise a copy')
      : t('assistant.createTitle', 'New assistant');

  return (
    <View style={[s.container, { paddingTop: insets.top }]}>
      {/* The app's own header, like every other screen. */}
      <ScreenHeader
        theme={theme}
        onBack={close}
        backLabel={t('common.close', 'Close')}
        title={title}
        // Round 133: whose settings these are — its name under "Edit assistant" (it said "Assistant").
        subtitle={existing ? (editable ? (draft.blueprint?.name || existing.name || t('assistant.subtitleEdit', 'Assistant')) : t('assistant.subtitleEdit', 'Assistant')) : t('assistant.subtitleNew', 'Describe it, then adjust')}
        icon="zap"
        right={<PillButton theme={theme} icon={saving ? 'loader' : 'check'} tint={canSave ? c.accent : c.textGhost} label={t('common.save', 'Save')} onPress={save} disabled={!canSave || saving} />}
      />
      {/* Editing: sections as tabs instead of one long page. */}
      {ready && hasDesign && (
        // Taller, and a row that scrolls: more tabs keep coming (round 41 P5).
        <TabBar theme={theme} value={tab} onChange={setTab} style={{ marginHorizontal: 12, marginTop: -6 }} scrollable tall
          tabs={[
            { id: 'profile', icon: 'user', label: t('assistant.tab.profile', 'Profile') },
            { id: 'behaviour', icon: 'sliders', label: t('assistant.tab.behaviour', 'Behaviour') },
            { id: 'memory', icon: 'book-open', label: t('assistant.tab.memory', 'Memory') },
            { id: 'model', icon: 'cpu', label: t('assistant.tab.model', 'Model') },
            { id: 'permissions', icon: 'shield', label: t('assistant.tab.permissions', 'Permissions') },
            // Round 66: tokens for apps, websites and agents (MCP) — like a bot's — once it answers on a host.
            // Round 98: in a server too (your own assistant): its keys there send conversations to that server.
            ...(existing && (editServer ? editable : providerEditable) ? [{ id: 'connect', icon: 'link', label: t('assistant.tab.connect', 'Connect') }] : []),
          ]} />
      )}

      <KeyboardAvoidingView
        style={s.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[s.scroll, { paddingBottom: insets.bottom + 40 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Round 133: settings blocks inside take the editor's own section style. */}
          <EditorSections>
          {!ready ? (
            <View style={{ gap: 14, paddingTop: 8 }}>
              <Skeleton.Block h={72} r={14} />
              <Skeleton.Rows rows={6} rowH={48} inset={0} />
            </View>
          ) : draft.loading ? (
            <Text style={a.hint}>{t('assistant.loadingDraft', 'Loading the design…')}</Text>
          ) : !hasDesign ? (
            <>
              <ModelRequiredBanner navigation={navigation} theme={theme} t={t} connectionId={connectionId} />
              <PromptComposer
                value={prompt}
                onChange={setPrompt}
                onSubmit={draft.create}
                working={draft.working}
                onStop={draft.stop}
                failed={draft.phase === 'error'}
                failedText={draft.outcome?.error}
                status={draft.status}
                theme={theme}
                t={t}
              />
              <ModelTiers
                value={tiers}
                onChange={setTiers}
                capabilities={caps}
                onCapabilities={setCaps}
                disabled={draft.working}
                theme={theme}
                t={t}
              />
            </>
          ) : (
            <>
              {draft.notice === 'offline' && (
                <View style={a.banner}>
                  <Feather name="wifi-off" size={15} color={c.textSecondary} />
                  <Text style={a.bannerTxt}>
                    {t('assistant.offlineNotice',
                      'No model could design it, so it was set up from keywords in your description. Check every field below.')}
                    {draft.outcome?.error ? `\n${draft.outcome.error}` : ''}
                  </Text>
                </View>
              )}
              {draft.notice === 'unchanged' && (
                <View style={a.banner}>
                  <Feather name="alert-circle" size={15} color={c.textSecondary} />
                  <Text style={a.bannerTxt}>
                    {t('assistant.unchangedNotice', "That change couldn't be applied. Try wording it differently, or edit the fields directly.")}
                    {draft.outcome?.error ? `\n${draft.outcome.error}` : ''}
                  </Text>
                </View>
              )}
              {draft.outcome?.source === 'model' && !!draft.outcome.answeredBy && (
                <Text style={[a.hint, { textAlign: 'center' }]}>
                  {t('assistant.designedBy', 'Designed by')} {draft.outcome.answeredBy.label}
                  {draft.outcome.answeredBy.model ? ` · ${draft.outcome.answeredBy.model}` : ''}
                </Text>
              )}

              {tab !== 'model' && tab !== 'permissions' && tab !== 'connect' && (<BlueprintEditor
                tab={tab}
                blueprint={draft.blueprint}
                editable={editable}
                onPatch={draft.patch}
                onRefine={draft.refine}
                working={draft.working}
                onStop={draft.stop}
                review={editable ? draft.review : []}
                status={draft.status}
                theme={theme}
                t={t}
              />)}

              {/* Opened from a server (round 56): its models are the SERVER's (below, Server's models) — this
                  phone's connections are not shown there; only the permissions part. */}
              {(editServer ? (tab === 'permissions' || (!hasDesign && tab === 'model')) : (tab === 'model' || tab === 'permissions')) && <ModelTiers
                value={tiers}
                onChange={setTiers}
                capabilities={caps}
                onCapabilities={setCaps}
                disabled={!providerEditable}
                theme={theme}
                t={t}
                part={editServer ? 'permissions' : hasDesign ? (tab === 'model' ? 'models' : 'permissions') : 'all'}
                // Opened from a server (round 42 A5): its permissions are the server's folders, below.
                hideFolders={!!editServer}
              />}
              {!!existing && !!editServer && (tab === 'permissions' || !hasDesign) && (
                <View style={s.settingsBlock}><ServerAssistantAccess server={editServer} assistantId={existing.id} c={c} t={t} onRemoved={() => navigation.goBack()} /></View>
              )}

              {/* Round 132: its own routing — on this device (a server's assistant routes on the server). */}
              {!editServer && tab === 'model' && <View style={s.settingsBlock}><AssistantRouting value={roles} onChange={setRoles} searchEngines={searchEngines} onSearchEngines={setSearchEngines} disabled={!providerEditable} t={t} /></View>}
              {/* Where it answers in YOUR rooms — not in a server's settings: there it answers on the server's host by itself (round 52). */}
              {!!existing && providerEditable && !editServer && tab === 'model' && <View style={s.settingsBlock}><HostAnswering ref={hostRef} assistant={existing} theme={theme} t={t} /></View>}
              {/* Round 63: keys for other apps and websites, and the app's own tools. */}
              {!!existing && (editServer ? editable : providerEditable) && tab === 'connect' && <View style={s.settingsBlock}><AppAccess assistant={existing} server={editServer} theme={theme} t={t} /></View>}
              {/* Opened from a server (round 39 S5): how it answers THERE — the server's providers, secrets, MCP, public. */}
              {!!existing && !!editServer && tab === 'model' && <View style={s.settingsBlock}><ServerAnswering ref={serverRef} server={editServer} assistantId={existing.id} isOwner theme={theme} t={t} commands={commands === true} /></View>}

              {!!existing && tab === 'memory' && (
                <View style={s.settingsBlock}>
                  <SectionHeader
                    title={t('assistant.notes', 'Notes about you')}
                    hint={notes.length
                      ? t('assistant.notesCount', '{{length}} kept', { length: notes.length })
                      : t('assistant.notesEmpty', 'Nothing yet')}
                  />
                  {notes.length > 0 && (
                    <Card>
                      {notes.map(n => (
                        <Row
                          key={n.id}
                          icon="bookmark"
                          label={n.text}
                          value={trackLabel(n.track) || new Date(n.created_at).toLocaleDateString()}
                          right={(
                            <Pressable accessibilityRole="button" accessibilityLabel={tx('common.remove', 'Remove')} onPress={() => dropNote(n.id)} hitSlop={10}>
                              <Feather name="x" size={16} color={c.textGhost} />
                            </Pressable>
                          )}
                        />
                      ))}
                    </Card>
                  )}
                </View>
              )}

              {!existing && !cloneFrom && (
                <Pressable onPress={draft.reset} hitSlop={8} style={s.startOver}>
                  <Text style={a.link}>{t('assistant.startOver', 'Start over with a new description')}</Text>
                </Pressable>
              )}

              {/* Delete sits at the end of the Model tab: out of the way, still easy to find. */}
              {!!existing && editable && tab === 'model' && (
                <Pressable
                  onPress={destroy}
                  style={({ pressed }) => [s.deleteBtn, { borderColor: c.danger }, pressed && { opacity: 0.7 }]}
                >
                  <Feather name="trash-2" size={16} color={c.danger} />
                  <Text style={[s.deleteTxt, { color: c.danger }]}>
                    {t('assistant.delete', 'Delete assistant')}
                  </Text>
                </Pressable>
              )}
            </>
          )}
          </EditorSections>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const cache = new WeakMap();
function makeStyles(theme) {
  let s = cache.get(theme);
  if (!s) { s = build(theme); cache.set(theme, s); }
  return s;
}

function build(theme) {
  const c = theme.colors;
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.bgBase },
    fill: { flex: 1 },
    header: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12,
      paddingHorizontal: 16, paddingVertical: 12,
      borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border,
    },
    headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '600', color: c.textPrimary },
    saveBtn: { borderRadius: 8, paddingHorizontal: 14, paddingVertical: 7 },
    saveTxt: { fontSize: 14, fontWeight: '700' },
    scroll: { padding: 20, gap: 22 },
    // Settings-style blocks (SectionHeader + Card, which bring their own 16 px
    // margins) inside the editor's 20 px padding: their cards line up with
    // the editor's own fields (round 42 A6 — they sat 16 px further in).
    settingsBlock: { marginHorizontal: -16 },
    startOver: { alignSelf: 'center', paddingVertical: 6 },
    deleteBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
      borderWidth: 1, borderRadius: 12, paddingVertical: 14,
    },
    deleteTxt: { fontSize: 15, fontWeight: '500' },
  });
}
