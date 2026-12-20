/**
 * A SERVER PROJECT'S HISTORY, AT A GLANCE (round 161): in the project's panel, the newest change the
 * host keeps — what, who, when — with how many steps and branches there are; a tap opens the whole
 * timeline (ProjectHistoryScreen). For a project of a server's Library this replaces the phone's own
 * change list: the host's history is the one every phone, assistant and agent shares.
 */
import React, { useEffect, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useNavigation } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import { useT } from '../../i18n/useT';
import { loadHistory, titleOf, whoOf, agoOf, kindOf, MARKS } from '../../services/server/projectHistory';

export default function HostHistoryRow({ artifact, theme }) {
  const t = useT();
  const c = theme.colors;
  const navigation = useNavigation();
  const server = useSelector(st => (st.contacts?.servers || []).find(x => x.id === artifact.serverId) || null);
  const [h, setH] = useState(null);
  const stamp = artifact.updatedAt || '';

  useEffect(() => {
    let live = true;
    if (!server) return undefined;
    loadHistory(server, artifact.id).then((r) => { if (live) setH(r); }).catch(() => { if (live) setH(false); });
    return () => { live = false; };
  }, [server, artifact.id, stamp]);

  if (!server) return null;
  const newest = h?.commits?.[0] || null;
  const mark = MARKS[kindOf(newest)] || MARKS.person;
  const tint = c[mark.tone] || c.accent;
  const open = () => navigation.navigate('ProjectHistory', { serverId: artifact.serverId, entryId: artifact.id, title: artifact.title || null });
  return (
    <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={t('history.heading', 'History')}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }, pressed && { opacity: 0.7 }]}>
      <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: `${tint}22`, borderWidth: 1.5, borderColor: tint }}>
        <Feather name={newest ? mark.icon : 'clock'} size={12} color={tint} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 13, fontWeight: '600', color: c.textPrimary }} numberOfLines={1}>
          {newest ? titleOf(newest, t) : t('history.heading', 'History')}
        </Text>
        <Text style={{ fontSize: 11.5, color: c.textGhost }} numberOfLines={1}>
          {newest
            ? `${whoOf(newest, t)} · ${agoOf(newest.updatedAt, t)}`
            : h === false ? t('history.offline', 'The server is not connected — open it and try again.') : t('history.row.hint', 'Every change — who made it, when, which lines')}
        </Text>
      </View>
      {!!h?.commits?.length && (
        <Text style={{ fontSize: 11.5, color: c.textSecondary, fontWeight: '600' }}>
          {t('history.row.steps', '{{n}} steps', { n: h.commits.length })}{h.branches?.length ? ` · ${t('history.row.branches', '{{n}} branches', { n: h.branches.length })}` : ''}
        </Text>
      )}
      <Feather name="chevron-right" size={16} color={c.textGhost} />
    </Pressable>
  );
}
