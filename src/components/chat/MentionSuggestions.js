/**
 * "@" and "#" in the composer (round 36 S13): suggestions above the input.
 *
 *   @  people: the room's / server's members and your contacts on the same
 *      host, and assistants — all completed as @handle (an assistant's is its
 *      name as one word, round 41 S6); round 116: the ones you mention here most first
 *   #  in a server: its SPACES first, then servers you are in on that host;
 *      elsewhere: your servers (#handle)
 *
 * Tapping one completes the word. Messages show @handle / #tag as links
 * (MessageContent → features/people/mentions).
 */
import React, { memo } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
// Gesture-handler ScrollView + Pressables that do not take focus (round 42 R3):
// touching a pill to scroll the row closed the keyboard and the row would not move.
import { ScrollView } from 'react-native-gesture-handler';
import Feather from '@expo/vector-icons/Feather';
import AssistantAvatar from '../assistants/AssistantAvatar';
import { assistantHandle, tagOf } from '../../features/people/mentions';
import { rankMentions } from '../../services/chat/mentionRank';

/** The "@query" / "#query" being typed at the end of the text → { sigil, q } | null. */
export function mentionQuery(text) {
  const m = /(^|\s)([@#])([^\s@#]{0,32})$/.exec(String(text || ''));
  return m ? { sigil: m[2], q: m[3] } : null;
}

/** Replace the trailing "@query" / "#query" with the picked token and a space. */
export const completeMention = (text, token) => String(text).replace(/[@#]([^\s@#]{0,32})$/, `${token} `);

const match = (low, ...xs) => !low || xs.some(x => String(x || '').toLowerCase().includes(low));

function MentionSuggestions({ text, people = [], tags = [], onPick, theme, labels = {}, scope = null }) {
  const mq = mentionQuery(text);
  if (!mq) return null;
  const low = mq.q.toLowerCase();
  const c = theme.colors;
  let groups;
  if (mq.sigil === '@') {
    // Round 116: the most likely first — who you mention in this room, then this server (mentionRank).
    const withHandle = people.map(p => ({ ...p, handle: p.handle || (p.isAssistant ? assistantHandle(p) : tagOf(p.name)) }));
    const list = rankMentions(withHandle, low, scope || {}).slice(0, 12);
    groups = [{ id: 'people', items: list.map(p => ({ ...p, token: `@${p.handle}` })) }];
  } else {
    const byGroup = new Map();
    for (const tg of tags.filter(x => match(low, x.label, x.token))) {
      if (!byGroup.has(tg.group)) byGroup.set(tg.group, []);
      if (byGroup.get(tg.group).length < 10) byGroup.get(tg.group).push(tg);
    }
    groups = [...byGroup].map(([id, items]) => ({ id, items }));
  }
  if (!groups.some(g => g.items.length)) return null;
  return (
    <View style={[st.bar, { borderTopColor: c.border, backgroundColor: c.bgBase }]}>
      <ScrollView horizontal keyboardShouldPersistTaps="always" keyboardDismissMode="none" showsHorizontalScrollIndicator={false} contentContainerStyle={st.row} disallowInterruption>
        {groups.filter(g => g.items.length).map((g, gi) => (
          <React.Fragment key={g.id}>
            {gi > 0 && <View style={[st.sep, { backgroundColor: c.border }]} />}
            {!!labels[g.id] && <Text style={[st.label, { color: c.textGhost }]}>{labels[g.id]}</Text>}
            {g.items.map(p => (
              <Pressable key={`${g.id}:${p.id}`} onPress={() => onPick(p.token, p)}
                style={({ pressed }) => [st.chip, { borderColor: c.border, backgroundColor: c.bgElevated }, pressed && { opacity: 0.7 }]}>
                {p.isAssistant
                  ? <AssistantAvatar icon={p.icon || 'zap'} color={p.color || c.llm} uri={p.uri} size={20} />
                  : p.icon ? <Feather name={p.icon} size={13} color={c.textSecondary} />
                    : <View style={[st.dot, { backgroundColor: p.color || c.accent }]}><Text style={st.dotTxt}>{String(p.name || '?').replace(/^[@#]/, '').slice(0, 1).toUpperCase()}</Text></View>}
                <Text style={{ color: c.textPrimary, fontSize: 13, fontWeight: '600' }} numberOfLines={1}>{p.label || p.name}</Text>
                {!!p.handle && <Text style={{ color: c.textGhost, fontSize: 12 }} numberOfLines={1}>@{p.handle}</Text>}
              </Pressable>
            ))}
          </React.Fragment>
        ))}
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  bar: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 6 },
  row: { gap: 6, paddingHorizontal: 10, alignItems: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  dot: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  dotTxt: { color: '#fff', fontSize: 11, fontWeight: '800' },
  sep: { width: StyleSheet.hairlineWidth * 2, height: 22, marginHorizontal: 4 },
  label: { fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4 },
});

export default memo(MentionSuggestions);
