/**
 * ADD A MACHINE (round 90, asked for: "in add machine there should be two options in pills —
 * Vexyline Cloud first, and it shows what the bottom sheet shows now"). Two pills:
 *   · Vexyline Cloud — a computer of yours on the Cloud: the plan's pool and a new machine's size;
 *   · Your own computer — a PC running the command runner (the runner's editor).
 * Without Vexyline Cloud linked, only the second.
 */
import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import BottomSheet from '../ui/BottomSheet';
import { SheetScroll } from '../sheets/EntitySheetKit';
import CloudMachinesSheet from './CloudMachinesSheet';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';

export default function AddMachineSheet({ visible, onClose, cloudId = null, onOwn, onPlans }) {
  const c = useTheme().colors;
  const t = useT();
  const [kind, setKind] = useState(cloudId ? 'cloud' : 'own');
  if (!visible) return null;
  const pills = [
    ...(cloudId ? [{ id: 'cloud', icon: 'cloud', label: t('machines.add.cloud', 'Vexyline Cloud') }] : []),
    { id: 'own', icon: 'monitor', label: t('machines.add.own', 'Your own computer') },
  ];
  const header = (
    <View style={st.head}>
      <View style={st.headBtn} />
      <Text style={[st.title, { color: c.textPrimary }]} numberOfLines={1}>{t('settings.providers.addRunner', 'Add a machine')}</Text>
      <Pressable onPress={onClose} hitSlop={10} style={st.headBtn} accessibilityRole="button" accessibilityLabel={t('common.close', 'Close')}><Feather name="x" size={20} color={c.textSecondary} /></Pressable>
    </View>
  );
  return (
    <BottomSheet visible onClose={onClose} header={header} snapTo={0.85} eager>
      <SheetScroll>
        <View style={st.pad}>
          <View style={[st.pills, { backgroundColor: c.bgElevated }]} accessibilityRole="tablist">
            {pills.map(p => {
              const on = p.id === kind;
              return (
                <Pressable key={p.id} onPress={() => setKind(p.id)} accessibilityRole="tab" accessibilityState={{ selected: on }}
                  style={[st.pill, on && { backgroundColor: c.bgBase }]}>
                  <Feather name={p.icon} size={15} color={on ? c.accent : c.textSecondary} />
                  <Text style={{ fontSize: 14, fontWeight: '700', color: on ? c.textPrimary : c.textSecondary }} numberOfLines={1}>{p.label}</Text>
                </Pressable>
              );
            })}
          </View>
          {kind === 'cloud' && cloudId ? (
            <CloudMachinesSheet visible embedded adding instanceId={cloudId} onClose={onClose} onPlans={onPlans} />
          ) : (
            <View style={{ gap: 12 }}>
              <Text style={{ color: c.textSecondary, lineHeight: 20, fontSize: 13.5 }}>
                {t('machines.own.about', 'A computer of yours — at home, at work, a server you rent — runs the small command runner. Your assistants then run commands, build and keep files there, and you can put projects online from it.')}
              </Text>
              <Pressable onPress={onOwn} accessibilityRole="button" style={({ pressed }) => [st.cta, { backgroundColor: c.accent }, pressed && { opacity: 0.85 }]}>
                <Text style={{ color: c.bgBase, fontWeight: '800', fontSize: 15.5 }}>{t('machines.own.setUp', 'Set it up')}</Text>
              </Pressable>
            </View>
          )}
        </View>
      </SheetScroll>
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 10 },
  headBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '800' },
  pad: { paddingHorizontal: 16, paddingBottom: 24, gap: 14 },
  pills: { flexDirection: 'row', borderRadius: 22, padding: 4, gap: 4 },
  pill: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, height: 38, borderRadius: 19 },
  cta: { height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
});
