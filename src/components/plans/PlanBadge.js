/**
 * The PRO / PLUS mark beside your name (round 82: one look in the account box and in your profile).
 * Nothing for Free.
 */
import React from 'react';
import { View, Text } from 'react-native';

export default function PlanBadge({ plan, c, size = 'small' }) {
  if (plan !== 'plus' && plan !== 'pro') return null;
  const big = size === 'large';
  return (
    <View style={{ paddingHorizontal: big ? 7 : 5, paddingVertical: big ? 2 : 1, borderRadius: 999, backgroundColor: plan === 'pro' ? c.accent : c.accentMuted, alignSelf: 'center' }}>
      <Text style={{ fontSize: big ? 10.5 : 9, lineHeight: big ? 14 : 12, fontWeight: '800', letterSpacing: 0.5, color: plan === 'pro' ? c.bgBase : c.accent }}>{plan === 'pro' ? 'PRO' : 'PLUS'}</Text>
    </View>
  );
}
