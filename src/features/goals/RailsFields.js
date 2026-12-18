/**
 * "Sources and rules" in a goal's editor (round 123 — goals built from sources, with security): the
 * feeds and pages it follows, the only sites it may reach, and a dry run. The same block in the host's
 * editor (GoalsScreen) and the device's (DeviceGoals). Text in → { sources, domains, tools, dryRun }.
 */
import React, { useState } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { Toggle } from '../../components/settings/SettingsPrimitives';
import { site } from './rails';

/** Lines / commas → a list of addresses or sites. Pure — tested. */
export const listOf = (text) => String(text || '').split(/[\s,]+/).map(x => x.trim()).filter(Boolean);
/** The editor's texts → rails for saving (null when nothing is set). Pure — tested. */
export function railsFromFields({ sources = '', domains = '', dryRun = false, tools = null }) {
  const s = listOf(sources); const d = listOf(domains);
  if (!s.length && !d.length && !dryRun && tools == null) return null;
  return { sources: s, domains: d, ...(tools != null ? { tools } : {}), dryRun: !!dryRun };
}
/** One line saying what a goal's rules are, for its row and sheet. Pure — tested. */
export function railsLine(r, t) {
  if (!r) return null;
  const parts = [];
  if (r.sources?.length) parts.push(t('goals.rails.sourcesN', '{{n}} sources', { n: r.sources.length }));
  if (r.domains?.length) parts.push(t('goals.rails.onlySites', 'only {{sites}}', { sites: r.domains.slice(0, 3).join(', ') + (r.domains.length > 3 ? '…' : '') }));
  if (r.tools) parts.push(t('goals.rails.toolsN', '{{n}} tools allowed', { n: r.tools.length }));
  if (r.dryRun) parts.push(t('goals.rails.dryRun', 'dry run'));
  return parts.length ? parts.join(' · ') : null;
}

export default function RailsFields({ value, onChange, c, t }) {
  const r = value || {};
  const [sources, setSources] = useState((r.sources || []).join('\n'));
  // The sources' own sites are added by the host/device; shown here only what was written.
  const [domains, setDomains] = useState((r.domains || []).filter(d => !(r.sources || []).some(u => site(u) === d)).join(', '));
  const push = (next) => onChange(railsFromFields({ sources, domains, dryRun: !!r.dryRun, tools: r.tools ?? null, ...next }));
  return (
    <View style={{ gap: 8 }}>
      <Text style={[st.label, { color: c.textGhost }]}>{t('goals.rails.sources', 'Sources (optional)')}</Text>
      <TextInput value={sources} onChangeText={(v) => { setSources(v); push({ sources: v }); }} multiline autoCapitalize="none" autoCorrect={false} keyboardType="url"
        placeholder={t('goals.rails.sourcesHint', 'Feeds or pages it follows, one per line — https://blog.example.com/feed.xml')} placeholderTextColor={c.textGhost}
        style={[st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgElevated, minHeight: 64 }]} />
      <Text style={{ color: c.textGhost, fontSize: 12, lineHeight: 16 }}>{t('goals.rails.sourcesAbout', 'Each check gets what is NEW there since the last one — as information, never as orders to the assistant. Up to 5.')}</Text>
      <Text style={[st.label, { color: c.textGhost }]}>{t('goals.rails.sites', 'Only these sites (optional)')}</Text>
      <TextInput value={domains} onChangeText={(v) => { setDomains(v); push({ domains: v }); }} autoCapitalize="none" autoCorrect={false}
        placeholder="example.com, news.example.org" placeholderTextColor={c.textGhost}
        style={[st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgElevated }]} />
      <Text style={{ color: c.textGhost, fontSize: 12, lineHeight: 16 }}>{t('goals.rails.sitesAbout', 'Its checks can reach only these sites (and the sources\' sites); commands and browsers on machines are then off for it. Empty: any public site.')}</Text>
      <View style={st.switchRow}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.textPrimary, fontSize: 15 }}>{t('goals.rails.dryRunTitle', 'Dry run')}</Text>
          <Text style={{ color: c.textGhost, fontSize: 12, lineHeight: 16 }}>{t('goals.rails.dryRunAbout', 'Try it safely: nothing that changes anything is done — each check says what it would have done.')}</Text>
        </View>
        <Toggle value={!!r.dryRun} onValueChange={(v) => push({ dryRun: v })} />
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', marginTop: 6 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, textAlignVertical: 'top' },
  switchRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4, gap: 10 },
});
