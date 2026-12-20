import CharCount from '../ui/CharCount';
/**
 * Step two: the designed assistant, editable directly or by describing a
 * change. Read-only when `editable` is false (built-ins, installed).
 *
 * EVERY generated field is shown and editable — name, line, picture, kind,
 * personality, what it helps with, tone/length/language, rules, note
 * categories, memory, greeting and starters. Before, half of the design was
 * generated but invisible, so a field the model skipped looked fine.
 *
 * `review` (features/assistants/blueprint.js reviewBlueprint) lists what is
 * missing or worth checking; it renders as a card at the top and as a marker
 * on each affected section, and updates as the user types.
 */
import { t as tx } from '../../i18n';
import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, TextInput, Pressable, ActivityIndicator } from 'react-native';
import Feather from '@expo/vector-icons/Feather';

import { KIND_IDS, AVATAR_ICONS, AVATAR_COLORS, kindOf } from '../../features/assistants/kinds';
import { STRATEGIES, STRATEGY_IDS } from '../../features/assistants/rules';
import { compileSystemPrompt, normalizeBlueprint, reviewFields } from '../../features/assistants/blueprint';
import AssistantAvatar from './AssistantAvatar';
import { SKILLS, suggestSkills } from '../../services/skills';
import * as ImagePicker from 'expo-image-picker';
import { File, Directory, Paths } from 'expo-file-system';

/**
 * Pick a photo for an assistant: square-cropped, and COPIED into the app's
 * own storage (avatars/), so it survives the original being deleted.
 */
async function pickAvatarPhoto() {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return null;
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
  if (r.canceled || !r.assets?.[0]?.uri) return null;
  try {
    const dir = new Directory(Paths.document, 'avatars');
    if (!dir.exists) dir.create();
    const dest = new File(dir, `a_${Date.now()}.jpg`);
    new File(r.assets[0].uri).copy(dest);
    return dest.uri;
  } catch { return r.assets[0].uri; }
}
import ChoiceRow from './ChoiceRow';
import ColorSwatches from '../ui/ColorSwatches';
import { pickPicture } from '../../services/media/prepareImage';
import { assistantStyles } from './styles';

const LENGTHS = [
  { id: 'short', get label() { return tx('assistant.ui.blueprintEditor.short', 'Short'); } },
  { id: 'medium', get label() { return tx('assistant.ui.blueprintEditor.medium', 'Medium'); } },
  { id: 'long', get label() { return tx('assistant.ui.blueprintEditor.long', 'Long'); } },
];

// Which tab of the editor is showing ('all' when the editor is not tabbed).
export const EditorTab = React.createContext('all');

/** Which tab each reviewed field is on; 'all' items go everywhere (pure — tested). */
const FIELD_TAB = { name: 'profile', description: 'profile', persona: 'profile', goals: 'profile', greeting: 'profile', look: 'profile', kind: 'profile', style: 'behaviour', tracks: 'memory', strategy: 'memory' };
export const reviewForTab = (review = [], tab = 'all') => (tab === 'all' ? review : review.filter(r => r.field === 'all' || (FIELD_TAB[r.field] || 'profile') === tab));

function Section({ s, label, hint, flag, theme, tab = null, children }) {
  const active = React.useContext(EditorTab);
  const c = theme?.colors;
  if (tab && active !== 'all' && tab !== active) return null;
  return (
    <View style={s.section}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Text style={s.label}>{label}</Text>
        {!!flag && (
          <Feather
            name={flag === 'missing' ? 'alert-circle' : 'eye'}
            size={13}
            color={flag === 'missing' ? (c?.warning || c?.accent) : c?.textGhost}
          />
        )}
      </View>
      {children}
      {!!hint && <Text style={s.hint}>{hint}</Text>}
    </View>
  );
}

/** Editable list of short lines: each row removable, one input to add. */
function ListField({ s, theme, t, items, onChange, editable, placeholder, max = 6 }) {
  const c = theme.colors;
  const [draft, setDraft] = useState('');
  const add = () => {
    const v = draft.trim();
    if (!v || items.length >= max) return;
    onChange([...items, v]);
    setDraft('');
  };
  if (!editable) {
    return items.length
      ? items.map((it, i) => <Text key={i} style={s.body}>{`• ${it}`}</Text>)
      : <Text style={s.hint}>{t('assistant.none', 'None')}</Text>;
  }
  return (
    <View style={{ gap: 8 }}>
      {items.map((it, i) => (
        <View key={`${i}_${it}`} style={s.trackRow}>
          <>
          <TextInput
            style={[s.input, { flex: 1 }]}
            value={it}
            onChangeText={v => onChange(items.map((x, j) => (j === i ? v : x)))}
            placeholderTextColor={c.textGhost}
            maxLength={160}
          />
          <CharCount value={it} max={160} />
          </>
          <Pressable accessibilityRole="button" accessibilityLabel={tx('common.remove', 'Remove')} onPress={() => onChange(items.filter((_, j) => j !== i))} hitSlop={10}>
            <Feather name="x" size={16} color={c.textGhost} />
          </Pressable>
        </View>
      ))}
      {items.length < max && (
        <View style={s.trackRow}>
          <>
          <TextInput
            style={[s.input, { flex: 1 }]}
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={add}
            placeholder={placeholder}
            placeholderTextColor={c.textGhost}
            returnKeyType="done"
            maxLength={160}
          />
          <CharCount value={draft} max={160} />
          </>
          <Pressable accessibilityRole="button" accessibilityLabel={tx('common.add', 'Add')} onPress={add} hitSlop={10} disabled={!draft.trim()}>
            <Feather name="plus" size={18} color={draft.trim() ? c.accent : c.textGhost} />
          </Pressable>
        </View>
      )}
    </View>
  );
}

export default function BlueprintEditor({
  blueprint: bp, editable = true, onPatch, onRefine, working = false, onStop, theme, t,
  review = [], status = null, tab = 'all',
}) {
  const s = assistantStyles(theme);
  const c = theme.colors;
  const [look, setLook] = useState(false);
  const [change, setChange] = useState('');
  const [advanced, setAdvanced] = useState(false);
  const [newTrack, setNewTrack] = useState('');

  const flags = useMemo(() => {
    const m = {};
    review.forEach((r) => { if (!m[r.field] || r.level === 'missing') m[r.field] = r.level; });
    return m;
  }, [review]);
  const flagged = reviewFields(review);
  const style = bp.style || {};
  const setStyle = useCallback(p => onPatch({ style: { ...style, ...p } }), [onPatch, style]);

  const addTrack = useCallback(() => {
    const label = newTrack.trim();
    if (!label) return;
    const key = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || `track_${bp.tracks.length + 1}`;
    if (bp.tracks.some(tr => tr.key === key)) return;
    onPatch({ tracks: [...bp.tracks, { key, label, hint: '' }] });
    setNewTrack('');
  }, [newTrack, bp.tracks, onPatch]);

  const compiled = useMemo(
    () => (advanced ? compileSystemPrompt(normalizeBlueprint(bp)) : ''),
    [advanced, bp],
  );

  const submitChange = useCallback(() => {
    const v = change.trim();
    if (!v || working) return;
    onRefine?.(v);
    setChange('');
  }, [change, working, onRefine]);

  const removeTrack = useCallback(
    key => onPatch({ tracks: bp.tracks.filter(tr => tr.key !== key) }),
    [bp.tracks, onPatch],
  );
  const setStrategy = useCallback(id => onPatch({ contextStrategy: id }), [onPatch]);
  // Round 133: on a tab, only what is on that tab (the same card repeated on Model, Permissions… was noise).
  const shownReview = reviewForTab(review, tab);

  return (
    <EditorTab.Provider value={tab}>
    <View style={s.stack}>
      {editable && shownReview.length > 0 && (
        <View style={[s.banner, { flexDirection: 'column', alignItems: 'stretch', gap: 6 }]}>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Feather name="check-square" size={15} color={c.warning || c.accent} />
            <Text style={[s.bannerTxt, { fontWeight: '700' }]}>
              {t('assistant.review.title', 'Needs a look')}
            </Text>
          </View>
          {shownReview.map((r, i) => (
            <Text key={`${r.field}_${i}`} style={s.bannerTxt}>
              {`${r.level === 'missing' ? '•' : '·'} ${r.message}`}
            </Text>
          ))}
        </View>
      )}

      {(tab === 'all' || tab === 'profile') && (
      <View style={s.preview}>
        <AssistantAvatar
          icon={bp.avatarIcon}
          color={bp.avatarColor}
          uri={bp.avatarUri}
          size={72}
          onPress={editable ? () => setLook(v => !v) : undefined}
        />
        {editable ? (
          <>
            <TextInput
              style={[s.nameInput, flagged.has('name') && { borderBottomWidth: 1, borderColor: c.warning || c.accent }]}
              value={bp.name}
              onChangeText={name => onPatch({ name })}
              placeholder={t('assistant.namePlaceholder', 'Name')}
              placeholderTextColor={c.textGhost}
              maxLength={40}
            />
            <>
            <TextInput
              style={[s.descInput, flagged.has('description') && { borderBottomWidth: 1, borderColor: c.warning || c.accent }]}
              value={bp.description}
              onChangeText={description => onPatch({ description })}
              placeholder={t('assistant.descPlaceholder', 'One line, shown in the list')}
              placeholderTextColor={c.textGhost}
              maxLength={100}
            />
            <CharCount value={bp.description} max={100} />
            </>
            <Text style={s.hint}>
              {look
                ? t('assistant.lookClose', 'Tap the picture again to close')
                : t('assistant.lookOpen', 'Tap the picture to change it')}
            </Text>
          </>
        ) : (
          <>
            <Text style={s.previewName}>{bp.name}</Text>
            {!!bp.description && <Text style={s.previewDesc}>{bp.description}</Text>}
          </>
        )}
      </View>
      )}

      {/* Skills: abilities only this assistant gets (services/skills).
          Suggested from its persona and goals; switch on or off. */}
      <Section tab="behaviour" s={s} label={t('assistant.skills', 'Skills')}>
        {SKILLS.map((sk) => {
          const on = (bp.skills || []).includes(sk.id);
          const suggested = suggestSkills(bp).includes(sk.id);
          return (
            <Pressable key={sk.id} disabled={!editable}
              onPress={() => onPatch({ skills: on ? (bp.skills || []).filter(x => x !== sk.id) : [...(bp.skills || []), sk.id] })}
              style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }, pressed && { opacity: 0.7 }]}
              accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
              <Feather name={sk.icon} size={17} color={on ? c.accent : c.textSecondary} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14.5, fontWeight: '600', color: c.textPrimary }}>
                  {sk.name}{suggested && !on ? `  · ${t('assistant.skillSuggested', 'suggested')}` : ''}
                </Text>
                <Text style={{ fontSize: 12.5, color: c.textGhost, marginTop: 1 }}>{sk.description}</Text>
              </View>
              <Feather name={on ? 'check-square' : 'square'} size={19} color={on ? c.accent : c.border} />
            </Pressable>
          );
        })}
      </Section>

      {look && editable && (
        <Section tab="profile" s={s} label={t('assistant.look', 'Picture')}>
          {/* A photo, or an icon and colour (the icon shows when there's no photo). */}
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
            <Pressable onPress={async () => { const uri = await pickAvatarPhoto(); if (uri) onPatch({ avatarUri: uri }); }}
              style={[s.photoBtn, { borderColor: c.border }]}>
              <Feather name="image" size={15} color={c.textSecondary} />
              <Text style={{ color: c.textSecondary, fontWeight: '600', fontSize: 13 }}>
                {bp.avatarUri ? t('assistant.changePhoto', 'Change photo') : t('assistant.choosePhoto', 'Choose photo')}
              </Text>
            </Pressable>
            {!!bp.avatarUri && (
              <Pressable onPress={() => onPatch({ avatarUri: null })} style={[s.photoBtn, { borderColor: c.border }]}>
                <Feather name="x" size={15} color={c.danger} />
                <Text style={{ color: c.danger, fontWeight: '600', fontSize: 13 }}>{t('assistant.removePhoto', 'Remove photo')}</Text>
              </Pressable>
            )}
          </View>
          <View style={s.iconGrid}>
            {AVATAR_ICONS.map(icon => (
              <Pressable accessibilityRole="radio" accessibilityLabel={icon} accessibilityState={{ selected: bp.avatarIcon === icon }}
                key={icon}
                style={[s.iconOption, bp.avatarIcon === icon && s.iconOptionOn]}
                onPress={() => onPatch({ avatarIcon: icon })}
              >
                <Feather name={icon} size={18} color={bp.avatarIcon === icon ? c.accent : c.textSecondary} />
              </Pressable>
            ))}
          </View>
          {/* Presets and a custom colour (round 42 U3). */}
          <ColorSwatches value={bp.avatarColor} colors={AVATAR_COLORS} onChange={(color) => onPatch({ avatarColor: color })} />
          {/* Its header picture (round 42 U3): shown on its profile — here and in servers. */}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            <Pressable onPress={async () => { const uri = await pickPicture('header'); if (uri) onPatch({ bannerUri: uri }); }}
              style={[s.photoBtn, { borderColor: c.border }]}>
              <Feather name="image" size={15} color={c.textSecondary} />
              <Text style={{ color: c.textSecondary, fontWeight: '600', fontSize: 13 }}>
                {bp.bannerUri ? t('assistant.changeHeader', 'Change header') : t('assistant.chooseHeader', 'Header picture')}
              </Text>
            </Pressable>
            {!!bp.bannerUri && (
              <Pressable onPress={() => onPatch({ bannerUri: null })} style={[s.photoBtn, { borderColor: c.border }]}>
                <Feather name="x" size={15} color={c.danger} />
                <Text style={{ color: c.danger, fontWeight: '600', fontSize: 13 }}>{t('assistant.removeHeader', 'Remove header')}</Text>
              </Pressable>
            )}
          </View>
        </Section>
      )}

      <Section tab="profile"
        s={s}
        theme={theme}
        flag={flags.kind}
        label={t('assistant.kind', 'Kind')}
        hint={editable ? t('assistant.kindHint', 'Decides the ground rules it always follows.') : null}
      >
        <View style={s.chipRow}>
          {(editable ? KIND_IDS : [bp.kind]).map((id) => {
            const on = bp.kind === id;
            return (
              <Pressable
                key={id}
                disabled={!editable}
                style={[s.chip, on && s.chipOn]}
                onPress={() => onPatch({ kind: id })}
              >
                <Feather name={kindOf(id).icon} size={13} color={on ? c.accent : c.textSecondary} />
                <Text style={[s.chipText, on && s.chipTextOn]}>
                  {kindOf(id).label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Section>

      <Section tab="profile"
        s={s}
        theme={theme}
        flag={flags.persona}
        label={t('assistant.personality', 'Personality')}
        hint={editable ? t('assistant.personalityHint', 'Who it is and how it treats you. Written to it, as "You are…".') : null}
      >
        {editable ? (
          <>
          <TextInput
            style={[s.input, s.multiline, s.personaInput]}
            value={bp.persona}
            onChangeText={persona => onPatch({ persona })}
            multiline
            maxLength={4000}
            placeholderTextColor={c.textGhost}
          />
          <CharCount value={bp.persona} max={4000} />
          </>
        ) : (
          <Text style={s.body}>{bp.persona}</Text>
        )}
      </Section>

      <Section tab="profile" s={s} theme={theme} flag={flags.goals} label={t('assistant.goals', 'Helps with')}>
        <ListField
          s={s} theme={theme} t={t}
          items={bp.goals || []}
          onChange={goals => onPatch({ goals })}
          editable={editable}
          placeholder={t('assistant.goalPlaceholder', 'Add something it helps with')}
        />
      </Section>

      <Section tab="behaviour" s={s} theme={theme} flag={flags.style} label={t('assistant.style', 'How it answers')}>
        {editable ? (
          <View style={{ gap: 10 }}>
            <TextInput
              style={s.input}
              value={style.tone || ''}
              onChangeText={tone => setStyle({ tone })}
              placeholder={t('assistant.tonePlaceholder', 'Tone, e.g. warm and direct')}
              placeholderTextColor={c.textGhost}
              maxLength={80}
            />
            <View style={s.chipRow}>
              {LENGTHS.map(L => {
                const on = (style.length || 'medium') === L.id;
                return (
                  <Pressable key={L.id} style={[s.chip, on && s.chipOn]} onPress={() => setStyle({ length: L.id })}>
                    <Text style={[s.chipText, on && s.chipTextOn]}>{L.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              style={s.input}
              value={style.language || ''}
              onChangeText={language => setStyle({ language })}
              placeholder={t('assistant.languagePlaceholder', 'Language (empty = match yours)')}
              placeholderTextColor={c.textGhost}
              maxLength={40}
            />
          </View>
        ) : (
          <Text style={s.body}>
            {[style.tone, (LENGTHS.find(L => L.id === (style.length || 'medium'))?.label || style.length),
              style.language || t('assistant.matchLanguage', 'matches your language')].filter(Boolean).join(' · ')}
          </Text>
        )}
      </Section>

      <Section tab="behaviour"
        s={s}
        theme={theme}
        label={t('assistant.boundaries', 'Rules for this role')}
        hint={editable ? t('assistant.boundariesHint', 'The app adds its own safety rules; these are specific to this assistant.') : null}
      >
        <ListField
          s={s} theme={theme} t={t}
          items={bp.boundaries || []}
          onChange={boundaries => onPatch({ boundaries })}
          editable={editable}
          placeholder={t('assistant.boundaryPlaceholder', 'Add a rule')}
        />
      </Section>

      <Section tab="memory"
        s={s}
        theme={theme}
        flag={flags.tracks}
        label={t('assistant.remembers', 'Remembers about you')}
        hint={t('assistant.remembersHint', 'It keeps short notes in these categories. You can read and delete them any time.')}
      >
        {bp.tracks.length ? bp.tracks.map(tr => (
          <View key={tr.key} style={s.trackRow}>
            <Feather name="bookmark" size={15} color={c.textSecondary} />
            <View style={s.trackBody}>
              <Text style={s.trackLabel}>{tr.label}</Text>
              {!!tr.hint && <Text style={s.trackHint}>{tr.hint}</Text>}
            </View>
            {editable && (
              <Pressable accessibilityRole="button" accessibilityLabel={tx('common.remove', 'Remove')} onPress={() => removeTrack(tr.key)} hitSlop={10}>
                <Feather name="x" size={16} color={c.textGhost} />
              </Pressable>
            )}
          </View>
        )) : (
          <Text style={s.hint}>
            {t('assistant.remembersNone', 'Nothing, so it keeps no notes. Add a category below.')}
          </Text>
        )}
        {editable && bp.tracks.length < 6 && (
          <View style={s.trackRow}>
            <TextInput
              style={[s.input, { flex: 1 }]}
              value={newTrack}
              onChangeText={setNewTrack}
              onSubmitEditing={addTrack}
              placeholder={t('assistant.trackPlaceholder', 'Add a category, e.g. Goals')}
              placeholderTextColor={c.textGhost}
              maxLength={60}
            />
            <Pressable accessibilityRole="button" accessibilityLabel={tx('common.add', 'Add')} onPress={addTrack} hitSlop={10} disabled={!newTrack.trim()}>
              <Feather name="plus" size={18} color={newTrack.trim() ? c.accent : c.textGhost} />
            </Pressable>
          </View>
        )}
      </Section>

      <Section tab="memory" s={s} theme={theme} flag={flags.strategy} label={t('assistant.memoryStrategy', 'How much it remembers')}>
        {STRATEGY_IDS.map(id => (
          <ChoiceRow
            key={id}
            id={id}
            theme={theme}
            disabled={!editable}
            selected={bp.contextStrategy === id}
            title={STRATEGIES[id].label}
            subtitle={STRATEGIES[id].desc}
            onSelect={setStrategy}
          />
        ))}
      </Section>

      <Section tab="profile" s={s} theme={theme} flag={flags.greeting} label={t('assistant.greeting', 'First message')}>
        {editable ? (
          <>
          <TextInput
            style={[s.input, s.multiline]}
            value={bp.greeting || ''}
            onChangeText={greeting => onPatch({ greeting })}
            placeholder={t('assistant.greetingPlaceholder', 'What it says when a room starts')}
            placeholderTextColor={c.textGhost}
            multiline
            maxLength={300}
          />
          <CharCount value={bp.greeting || ''} max={300} />
          </>
        ) : (
          <Text style={s.body}>{bp.greeting || t('assistant.none', 'None')}</Text>
        )}
      </Section>

      <Section tab="profile" s={s} theme={theme} label={t('assistant.starters', 'Suggested openers')}>
        <ListField
          s={s} theme={theme} t={t}
          items={bp.starters || []}
          onChange={starters => onPatch({ starters })}
          editable={editable}
          placeholder={t('assistant.starterPlaceholder', 'Add something you might say first')}
          max={3}
        />
      </Section>

      {editable && (
        <Section tab="behaviour"
          s={s}
          theme={theme}
          label={t('assistant.change', 'Change something')}
          hint={working && status
            ? status
            : t('assistant.changeHint', 'For example: "be stricter about grammar", "only speak Spanish", "also track my sleep".')}
        >
          <View style={s.refineRow}>
            <>
            <TextInput
              style={[s.input, s.multiline, s.refineInput]}
              value={change}
              onChangeText={setChange}
              placeholder={t('assistant.changePlaceholder', 'Describe the change')}
              placeholderTextColor={c.textGhost}
              multiline
              maxLength={500}
              editable={!working}
            />
            <CharCount value={change} max={500} />
            </>
            {working ? (
              <Pressable style={[s.sendBtn, { backgroundColor: c.bgElevated }]} onPress={onStop} hitSlop={6}>
                <ActivityIndicator color={c.accent} />
              </Pressable>
            ) : (
              <Pressable
                style={[s.sendBtn, { opacity: change.trim() ? 1 : 0.4 }]}
                onPress={submitChange}
                disabled={!change.trim()}
                accessibilityLabel={t('assistant.applyChange', 'Apply change')}
              >
                <Feather name="arrow-up" size={18} color={c.bgBase} />
              </Pressable>
            )}
          </View>
        </Section>
      )}

      {(tab === 'all' || tab === 'behaviour') && (
      <View style={s.section}>
        <Pressable onPress={() => setAdvanced(v => !v)} hitSlop={8}>
          <Text style={s.link}>
            {advanced
              ? t('assistant.hideInstructions', 'Hide full instructions')
              : t('assistant.showInstructions', 'Show full instructions')}
          </Text>
        </Pressable>
        {advanced && <Text selectable style={s.mono}>{compiled}</Text>}
      </View>
      )}
    </View>
    </EditorTab.Provider>
  );
}
