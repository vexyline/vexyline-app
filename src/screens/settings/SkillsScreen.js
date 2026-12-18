/**
 * Settings → Skills: the know-how assistants read before a kind of work.
 * Built-in guides (read-only; "Make my own" copies one to edit) and yours
 * (Notebook entries of type 'skill', edited like any document), shown as a
 * TREE — a branch ("Parent: Building apps") sits under its parent and loads
 * only when the work needs it (services/skills/guides).
 *
 * From a server's settings (route.params.serverId): the skills of THAT
 * server only — assistants use them in its rooms, nowhere else.
 */
import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import { useSelector } from 'react-redux';
import Feather from '@expo/vector-icons/Feather';
import { useT } from '../../i18n/useT';
import { useTheme } from '../../theme';
import SettingsPage from '../../components/settings/SettingsPage';
import { SectionHeader, Card, Row, Footnote } from '../../components/settings/SettingsPrimitives';
import BottomSheet from '../../components/ui/BottomSheet';
import MessageContent from '../../components/room/bubble/MessageContent';
import { BUILTIN_SKILLS } from '../../generated/skills';
import { parseSkill, skillMarkdown } from '../../services/skills/guides';
import { generateLocalId } from '../../utils/guestId';
import { openOver } from '../../features/jobs/openJob';
import { PillButton } from '../../components/chrome/BarKit';

const BRANCH_STEP = 4;

/** Skills as a tree: tops (no parent, or a parent not in the list), each with its branches. */
export function skillTree(list) {
  const titles = new Map(list.map(s => [s.title.toLowerCase(), s]));
  const tops = list.filter(s => !s.parent || !titles.has(s.parent.toLowerCase()));
  return tops.map(t => ({ skill: t, branches: list.filter(s => s.parent && s.parent.toLowerCase() === t.title.toLowerCase()) }));
}

export default function SkillsScreen({ navigation, route }) {
  const t = useT();
  const theme = useTheme();
  const c = theme.colors;
  const serverId = route?.params?.serverId || null;
  const server = useSelector(st => (serverId ? (st.contacts?.servers || []).find(x => x.id === serverId) : null));
  const entries = useSelector(st => st.notebook.artifacts);
  const mine = useMemo(() => entries.filter(a => a.type === 'skill' && (serverId ? a.serverId === serverId : !a.serverId))
    .map(a => ({ ...parseSkill(a.content || '', a.id), mine: true, entryId: a.id })), [entries, serverId]);
  const builtin = useMemo(() => BUILTIN_SKILLS.map(s => parseSkill(s.text, s.id)), []);
  const [viewing, setViewing] = useState(null);

  const open = useCallback((s) => {
    if (s.entryId) openOver(navigation, 'Artifact', { artifactId: s.entryId });
    else setViewing(s);
  }, [navigation]);

  const create = useCallback((from = null, parent = null) => {
    const id = generateLocalId();
    const content = from
      ? skillMarkdown({ title: from.title, when: from.when, summary: from.summary, body: `${from.parent ? `Parent: ${from.parent}\n\n` : ''}${from.body}` })
      : skillMarkdown({
        title: t('settings.skills.newTitle', 'New skill'), when: [], summary: t('settings.skills.newSummary', 'What this helps with, in one line'),
        body: `${parent ? `Parent: ${parent}\n\n` : ''}${t('settings.skills.newBody', 'Write how this kind of work should be done: steps, rules, examples.')}`,
      });
    const draft = { id, type: 'skill', title: from?.title || t('settings.skills.newTitle', 'New skill'), content, createdAt: new Date().toISOString(), ...(serverId ? { serverId } : {}) };
    setViewing(null);
    // Straight into its editor (round 36 K1/K3) — as a draft: it joins the list
    // when saved there, so nothing is added here first (round 43 U9).
    navigation.navigate('SkillEdit', { artifactId: id, draft });
  }, [navigation, serverId, t]);

  // Many branches: a few, then "Show more" — more each tap (round 36 K6).
  const [shownBranches, setShownBranches] = useState({});
  const renderTree = (list, { builtIn }) => skillTree(list).map(({ skill, branches }) => {
    const limit = shownBranches[skill.id] || BRANCH_STEP;
    return (
    <View key={skill.id}>
      <Row icon={builtIn ? 'award' : 'edit-3'} label={skill.title} value={skill.summary} onPress={() => open(skill)} />
      {branches.slice(0, limit).map(b => (
        <Pressable key={b.id} onPress={() => open(b)} style={({ pressed }) => [st.branch, pressed && { backgroundColor: c.bgElevated }]}>
          <View style={[st.stem, { borderColor: c.border }]} />
          <Feather name="git-branch" size={13} color={c.textGhost} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, color: c.textPrimary, fontWeight: '600' }} numberOfLines={1}>{b.title}</Text>
            {!!b.summary && <Text style={{ fontSize: 12, color: c.textGhost }} numberOfLines={1}>{b.summary}</Text>}
          </View>
        </Pressable>
      ))}
      {branches.length > limit && (
        <Pressable onPress={() => setShownBranches(cur => ({ ...cur, [skill.id]: limit + BRANCH_STEP }))} style={({ pressed }) => [st.branch, pressed && { backgroundColor: c.bgElevated }]} accessibilityRole="button">
          <View style={[st.stem, { borderColor: c.border }]} />
          <Feather name="chevron-down" size={14} color={c.accent} />
          <Text style={{ fontSize: 13.5, fontWeight: '700', color: c.accent }}>{t('settings.skills.moreBranches', 'Show {{n}} more', { n: Math.min(BRANCH_STEP, branches.length - limit) })}</Text>
          <Text style={{ fontSize: 12, color: c.textGhost }}>{t('settings.skills.ofBranches', '({{n}} parts in all)', { n: branches.length })}</Text>
        </Pressable>
      )}
    </View>
    );
  });

  return (
    <SettingsPage
      title={server ? t('settings.skills.serverTitle', '{{name}} skills', { name: server.name }) : t('settings.nav.skills', 'Skills')}
      subtitle={server ? t('settings.skills.serverSubtitle', 'Know-how assistants use in this server\'s rooms only') : t('settings.skills.subtitle', 'Know-how assistants read before a kind of work')}
      icon="award"
      right={<PillButton theme={theme} icon="plus" label={t('settings.skills.new', 'New skill')} onPress={() => create()} />}>
      <SectionHeader title={server ? t('settings.skills.serverOwn', 'This server\'s skills') : t('settings.skills.mine', 'Your skills')}
        hint={t('settings.skills.mineHint', 'Edited like any document; a line "Parent: <skill>" makes one a branch of another')} />
      <Card>
        {renderTree(mine, { builtIn: false })}
        <Row icon="plus" iconColor={c.accent} label={t('settings.skills.new', 'New skill')} onPress={() => create()} />
      </Card>
      {!serverId && (<>
        <SectionHeader title={t('settings.skills.builtin', 'Built in')} hint={t('settings.skills.builtinHint', 'Read-only — make your own copy to change one (yours wins on the same title)')} />
        <Card>{renderTree(builtin, { builtIn: true })}</Card>
      </>)}
      <Footnote>
        {serverId
          ? t('settings.skills.serverNote2', 'Kept in the server\'s Library: members who may edit it can change them; assistants use them in this server\'s rooms.')
          : t('settings.skills.note', 'Assistants see a short list every turn and read a skill in full when the work matches it (or with use_skill). Branches load only when needed.')}
      </Footnote>

      <BottomSheet visible={!!viewing} onClose={() => setViewing(null)} snapTo={0.85} eager
        header={(
          <View style={{ paddingHorizontal: 20, paddingBottom: 8, gap: 4 }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: c.textPrimary }} numberOfLines={1}>{viewing?.title}</Text>
            {!!viewing?.parent && <Text style={{ fontSize: 12.5, color: c.textGhost }}>{t('settings.skills.branchOf', 'A part of {{p}}', { p: viewing.parent })}</Text>}
          </View>
        )}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 12 }}>
          {!!viewing?.when?.length && <Text style={{ fontSize: 12.5, color: c.textSecondary }}>{t('settings.skills.when', 'Used for: {{w}}', { w: viewing.when.slice(0, 14).join(', ') })}</Text>}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable onPress={() => create(viewing)} style={({ pressed }) => [st.btn, { backgroundColor: c.accent }, pressed && { opacity: 0.85 }]}>
              <Feather name="copy" size={15} color={c.bgBase} />
              <Text style={{ color: c.bgBase, fontWeight: '800' }}>{t('settings.skills.copy', 'Make my own')}</Text>
            </Pressable>
            {!viewing?.parent && (
              <Pressable onPress={() => create(null, viewing?.title)} style={({ pressed }) => [st.btn, { borderWidth: 1, borderColor: c.border }, pressed && { opacity: 0.7 }]}>
                <Feather name="git-branch" size={15} color={c.accent} />
                <Text style={{ color: c.textPrimary, fontWeight: '700' }}>{t('settings.skills.addBranch', 'Add a branch')}</Text>
              </Pressable>
            )}
          </View>
          {!!viewing && <MessageContent text={viewing.body} role="assistant" theme={theme} style={{ color: c.textPrimary, fontSize: 14, lineHeight: 20 }} />}
        </ScrollView>
      </BottomSheet>
    </SettingsPage>
  );
}

const st = StyleSheet.create({
  branch: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 40, paddingRight: 16, paddingVertical: 9 },
  stem: { position: 'absolute', left: 30, top: 0, bottom: 0, borderLeftWidth: StyleSheet.hairlineWidth },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 40, borderRadius: 12 },
});
