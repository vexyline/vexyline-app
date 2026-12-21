/**
 * Settings → Data and storage: where the app's space goes (a Skia donut and
 * a legend), what can be cleaned up, and where downloads are saved.
 * Sizes are read after the page has opened (a skeleton until then).
 */
import { afterInteractions } from '../../utils/afterInteractions';
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Platform } from 'react-native';
import { useTheme } from '../../theme';
import useT from '../../i18n/useT';
import SettingsPage from '../../components/settings/SettingsPage';
import { SectionHeader, Card, Row, Footnote } from '../../components/settings/SettingsPrimitives';
import Skeleton from '../../components/ui/Skeleton';
import StoragePie from '../../components/settings/StoragePie';
import { storageUsage, clearCache, fmtBytes, lastUsage as savedUsage } from '../../services/storage/usage';
import { saveFolder, chooseSaveFolder } from '../../services/storage/saveFolder';
import { notice } from '../../ui/notice';
import { IS_WEB, IS_DESKTOP, can } from '../../platform/capabilities';
import { invoke } from '../../platform/desktop';

const LABEL = {
  notebook: ['settings.data.notebook', 'Library files'],
  workspaces: ['settings.data.workspaces2', 'Workspaces and apps'],
  synced: ['settings.data.synced', 'From hosts and servers'],
  speech: ['settings.data.speech', 'Generated speech'],
  models: ['settings.data.models', 'On-device models'],
  cache: ['settings.data.cache', 'Cache'],
  other: ['settings.data.other', 'App data (database, settings)'],
};

// The last reading: coming back shows it at once (and refreshes underneath) —
// after a restart too (kept in a small file).
let lastUsage = null;

/** The legend's skeleton: the SAME 6 lines (dot · name · size) at the same height. */
function LegendSkeleton() {
  return (
    <Skeleton.Pulse>
      <View style={{ paddingHorizontal: 16, gap: 8 }}>
        {Object.keys(LABEL).map((id, i) => (
          <View key={id} style={{ height: 19, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Skeleton.Block w={10} h={10} r={5} />
            <View style={{ flex: 1 }}><Skeleton.Block w={`${58 - (i % 3) * 12}%`} h={11} /></View>
            <Skeleton.Block w={52} h={11} />
          </View>
        ))}
      </View>
    </Skeleton.Pulse>
  );
}

export default function DataStorageScreen({ navigation }) {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const [usage, setUsageRaw] = useState(() => lastUsage || (lastUsage = savedUsage()));
  const setUsage = useCallback((u) => { if (u) lastUsage = u; setUsageRaw(u); }, []);
  const [busy, setBusy] = useState(false);
  const [folder, setFolder] = useState(() => saveFolder());
  // THE WEB (round 73): a browser may clear a site's data when space runs low unless the site asks to
  // keep it ("persistent storage"). Whether it is kept, and the button that asks.
  const [kept, setKept] = useState(null);
  const [filesDir, setFilesDir] = useState(null);
  useEffect(() => { if (IS_DESKTOP) invoke('vxfs_root').then(setFilesDir).catch(() => {}); }, []);
  useEffect(() => {
    if (!IS_WEB || IS_DESKTOP) return;
    navigator.storage?.persisted?.().then(p => setKept(!!p)).catch(() => setKept(false));
  }, []);
  const askKeep = async () => {
    const ok = await navigator.storage?.persist?.().catch(() => false);
    setKept(!!ok);
    notice(ok ? t('settings.data.keptOk', 'This browser will keep your data') : t('settings.data.keptNo', 'The browser said no — it decides by how often you use the site. Installing it as an app helps.'));
  };
  // Parts that can't exist here (on-device models in a browser) are left out of the legend.
  const parts = usage?.buckets?.filter(b => b.id !== 'models' || can('localModels')) || [];

  const load = useCallback(() => storageUsage().then(setUsage).catch(() => setUsage({ buckets: [], total: 0, free: null })), [setUsage]);
  useEffect(() => {
    // After the screen has slid in, and only when the reading is old: a fresh
    // one (< 30 s) is not worth the work.
    if (usage?.at && Date.now() - usage.at < 30000) return undefined;
    let timer = null;
    const task = afterInteractions(() => { timer = setTimeout(load, 120); });
    return () => { task.cancel(); clearTimeout(timer); };
  }, [load]);   // eslint-disable-line react-hooks/exhaustive-deps

  const doClearCache = async () => {
    setBusy(true);
    try {
      const freed = await clearCache();
      notice(t('settings.data.freed', 'Freed {{size}}', { size: fmtBytes(freed) }));
    } finally { setBusy(false); setUsageRaw(null); load(); }
  };

  return (
    <SettingsPage title={t('settings.nav.data', 'Data and storage')} subtitle={IS_DESKTOP ? t('settings.data.subtitleDesktop', 'What the app keeps on this computer, and cleaning up') : IS_WEB ? t('settings.data.subtitleWeb', 'What the app keeps in this browser, and cleaning up') : t('settings.data.subtitle', 'What the app keeps on this phone, and cleaning up')} icon="hard-drive">
      <Card>
        <View style={{ paddingVertical: 18, gap: 16 }}>
          {!usage ? (
            <View style={{ gap: 16 }}>
              <View style={{ alignItems: 'center' }}><Skeleton.Block w={180} h={180} r={90} /></View>
              <LegendSkeleton />
            </View>
          ) : (<>
            <StoragePie parts={parts} theme={theme} centerTop={fmtBytes(usage.total)}
              centerBottom={usage.free != null ? (IS_WEB && !IS_DESKTOP ? t('settings.data.freeWeb', '{{size}} allowed more', { size: fmtBytes(usage.free) }) : t('settings.data.free', '{{size}} free', { size: fmtBytes(usage.free) })) : null} />
            <View style={{ paddingHorizontal: 16, gap: 8 }}>
              {parts.map(b => (
                <View key={b.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: b.color }} />
                  <Text style={{ flex: 1, fontSize: 14, color: c.textPrimary }}>{LABEL[b.id] ? t(LABEL[b.id][0], LABEL[b.id][1]) : b.id}</Text>
                  <Text style={{ fontSize: 13, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{fmtBytes(b.bytes)}</Text>
                </View>
              ))}
            </View>
          </>)}
        </View>
      </Card>

      <SectionHeader title={t('settings.data.cleanUp', 'Clean up')} />
      <Card>
        <Row icon="trash-2" label={t('settings.data.clearCache', 'Clear cache')}
          value={usage ? fmtBytes(usage.buckets.find(b => b.id === 'cache')?.bytes || 0) : '…'}
          onPress={busy ? undefined : doClearCache} />
        {can('localModels') && (
          <Row icon="cpu" label={t('settings.data.manageModels', 'On-device models')}
            value={t('settings.data.manageModelsHint', 'Delete the ones you don\'t use')}
            onPress={() => navigation.navigate('SettingsModels')} />
        )}
        <Row icon="book" label={t('settings.data.manageNotebook', 'Library')}
          value={t('settings.data.manageNotebookHint', 'Delete entries and workspaces there')}
          onPress={() => navigation.navigate('Notebook', { screen: 'NotebookMain' })} />
      </Card>

      {/* Round 181: the desktop app said "In this browser … Ask the browser" (seen in the Linux app):
          its storage is its own, on this computer — no browser clears it. */}
      {IS_DESKTOP && (<>
        <SectionHeader title={t('settings.data.onComputer', 'On this computer')} />
        <Card>
          {/* Round 185: where the files are — to look at them, or to back them up. */}
          <Row icon="folder" label={t('settings.data.openFolder', 'Open the folder')} value={filesDir || '…'}
            onPress={() => invoke('vxfs_reveal').catch(() => notice(t('settings.data.openFolderFailed', 'This computer has no file manager to open it with')))} />
        </Card>
        <Footnote>{t('settings.data.desktopHint', 'Rooms, the Library and settings live in the app\'s own storage on this computer: no browser can clear them. To keep a copy elsewhere, export entries from the Library or sync to a host.')}</Footnote>
      </>)}
      {IS_WEB && !IS_DESKTOP && (<>
        <SectionHeader title={t('settings.data.browser', 'In this browser')} />
        <Card>
          <Row icon={kept ? 'shield' : 'alert-triangle'} label={t('settings.data.keep', 'Keep my data')}
            value={kept == null ? '…' : kept ? t('settings.data.keepOn', 'Kept') : t('settings.data.keepAsk', 'Ask the browser')}
            onPress={kept ? undefined : askKeep} />
        </Card>
        <Footnote>{t('settings.data.keepHint', 'Rooms, the Library and settings live in this browser only. Without "Keep", the browser may clear them when the disk is nearly full. Clearing this site\'s data in the browser deletes them.')}</Footnote>
      </>)}

      {Platform.OS === 'android' && (<>
        <SectionHeader title={t('settings.data.saving', 'Saving files')} />
        <Card>
          <Row icon="download" label={t('settings.data.saveTo', 'Save downloads to')}
            value={folder?.name || t('settings.data.askFirst', 'Asked the first time (Downloads)')}
            onPress={async () => { await chooseSaveFolder(); setFolder(saveFolder()); }} />
        </Card>
        <Footnote>{t('settings.data.saveToHint', 'Make a "Vexyline" folder in Downloads and choose it: every Download from the app goes there, like Telegram does.')}</Footnote>
      </>)}
    </SettingsPage>
  );
}
