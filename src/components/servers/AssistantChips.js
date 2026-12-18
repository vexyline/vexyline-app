/**
 * A server's assistants as chips to pick (round 41 E8): a space's default
 * assistants — when making it and in its settings, the same control.
 */
import React from 'react';
import { View, Text, Pressable } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { st as form } from '../../screens/servers/CreateServerScreen';

export default function AssistantChips({ assistants = [], picked, onToggle, disabled = false, c, t }) {
  return (
    <View style={form.chips}>
      {assistants.length === 0 && <Text style={{ color: c.textGhost }}>{t('servers.people.noAssistants', 'No assistants yet')}</Text>}
      {assistants.map(a => {
        const on = picked.has(a.id);
        return (
          <Pressable key={a.id} disabled={disabled} onPress={() => onToggle(a.id)}
            accessibilityRole="checkbox" accessibilityState={{ checked: on }}
            style={[form.chip, { borderColor: on ? (a.color || c.llm) : c.border, backgroundColor: on ? `${a.color || c.llm}22` : 'transparent' }]}>
            <Feather name={on ? 'check' : 'zap'} size={13} color={on ? (a.color || c.llm) : c.textSecondary} />
            <Text style={{ fontSize: 13, fontWeight: '700', color: on ? c.textPrimary : c.textSecondary }}>{a.name}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A Set toggle for the picker. */
export const toggleIn = (set, id) => { const n = new Set(set); if (n.has(id)) n.delete(id); else n.add(id); return n; };
