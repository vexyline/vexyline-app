import { instantBack } from '../../features/navigation/instantBack';
import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, Pressable, TextInput, ActivityIndicator,
} from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSelector } from 'react-redux';

import { useTheme } from '../../theme';
import { LANGUAGES, DEFAULT_TARGET_LANG } from '../../constants/languages';
import LanguagePicker from '../../components/common/LanguagePicker';
import { useT } from '../../i18n/useT';
import useScreenInsets from '../../navigation/useScreenInsets';
import AdvancedSettings from '../../components/common/AdvancedSettings';
import { connectionOf } from '../../services/server/instances';
import { onRemote, roomForServer } from '../../services/server/roomSync';
import { serverText } from '../../services/server/protocol';
import { notify } from '../../ui/notifyStore';
import { ensureEncryption } from '../../services/e2e/e2e';
import { t as tx } from '../../i18n';

const NO_HOSTS = [];

export default function JoinRoomScreen({ navigation }) {
  const theme = useTheme();
  const t = useT();
  const insets = useScreenInsets();

  const appGuest = useSelector(state => state.auth.isGuest);

  const [code, setCode] = useState('');
  const [targetLang, setTargetLang] = useState(DEFAULT_TARGET_LANG);
  const [showPicker, setShowPicker] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const hosts = useSelector(state => state.instances?.list) || NO_HOSTS;
  const isGuest = appGuest && !hosts.length;   // round 116: signed in to a host is not a guest

  const LANG_OBJ = LANGUAGES.find(l => l.code === targetLang);
  const clean = (v) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  const codeReady = code.length >= 6;
  const handleCodeChange = (v) => { setCode(clean(v)); if (error) setError(null); };

  // Round 96 ("join a room by code from the + button"): the code is looked up on your hosts —
  // Vexyline Cloud first — and you join that room as a guest; an encrypted one opens once a member's
  // device has shared its key with yours (it says so in the room).
  const handleJoin = useCallback(async () => {
    if (!codeReady || loading) return;
    // Round 116: signed in to a host is enough (the old app-account "guest" flag stayed on).
    if (isGuest) { setError(t('room.join.guestRestriction', 'Sign in to join rooms.')); return; }
    setLoading(true); setError(null);
    const order = [...hosts].sort((a, b) => (a.mode === 'hosted' ? -1 : 0) - (b.mode === 'hosted' ? -1 : 0));
    let found = null; let why = null;
    for (const h of order) {
      const c = connectionOf(h.id);
      if (!c) continue;
      try { const r = await c.request('room.joinByCode', { code }); found = { h, r }; break; }
      catch (e) { if (e?.key !== 'server.room.codeUnknown') why = serverText(e); }
    }
    if (!found) {
      setLoading(false);
      setError(why || t('room.join.notFound2', 'No room has that code. Check it with the person who shared it.'));
      return;
    }
    const { h, r } = found;
    // Round 124: the keys come from the key sets here (made from Main when the host has none).
    const ready = r.room?.kind === 'e2e' ? await ensureEncryption(h.id).catch(() => ({ ok: false })) : { ok: true };
    onRemote(h.id, { t: 'room.created', d: { room: r.room, invitedBy: r.invitedBy, invitedByName: r.invitedByName || '' } });
    setLoading(false);
    const local = roomForServer(h.id, r.room.id);
    if (!ready.ok) {
      notify({ kind: 'info', icon: 'key', text: t('e2e.joinNeedsWords', 'You joined an encrypted room — it opens with 12 words that are not on this device yet: add them under Key sets.') });
      navigation.navigate('Settings', { screen: 'SettingsEncryption', params: { importSet: true }, initial: false });
      return;
    }
    if (local) navigation.replace('Room', { roomId: local.id });
    else instantBack(navigation);
  }, [code, codeReady, loading, isGuest, hosts, navigation, t]);

  const s = makeStyles(theme);

  return (
    <View style={[s.container, { paddingBottom: insets.bottom, paddingTop: insets.top }]}>
      {/* Header */}
      <View style={s.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={tx('common.close', 'Close')} onPress={() => instantBack(navigation)} hitSlop={10}>
          <Feather name="x" size={22} color={theme.colors.textSecondary} />
        </Pressable>
        <Text style={s.headerTitle}>{t('room.join.title', 'Join a room')}</Text>
        <View style={{ width: 22 }} />
      </View>

      {/* Body */}
      <View style={s.body}>
        {/* Code input — the primary action, given full visual weight */}
        <View style={s.codeBlock}>
          <Text style={s.codeLabel}>{t('room.join.codeLabel', 'Room code')}</Text>
          <TextInput
            style={[
              s.codeInput,
              { borderColor: error ? theme.colors.danger : theme.colors.border },
            ]}
            value={code}
            onChangeText={handleCodeChange}
            placeholder={t('room.join.codePlaceholder2', 'K7Q2M9XA')}
            placeholderTextColor={theme.colors.textGhost}
            autoCapitalize="characters"
            maxLength={8}
            autoFocus
            returnKeyType="join"
            onSubmitEditing={handleJoin}
            accessibilityLabel={t('room.join.codeLabel', 'Room code')}
          />
          {error ? (
            <View style={s.errorRow}>
              <Feather name="alert-circle" size={12} color={theme.colors.danger} />
              <Text style={[s.errorText, { color: theme.colors.danger }]}>{error}</Text>
            </View>
          ) : (
            <Text style={s.codeHint}>{t('room.join.codeHint2', 'The 8 characters the room\'s owner shared (room ⋮ → Room code)')}</Text>
          )}
        </View>

        {/* Guest warning */}
        {isGuest && (
          <Pressable
            style={[s.guestBanner, { backgroundColor: theme.colors.bgElevated, borderColor: theme.colors.border }]}
            onPress={() => {
              instantBack(navigation);
              setTimeout(() => navigation.navigate('Register'), 80);
            }}
          >
            <Feather name="lock" size={13} color={theme.colors.warning} />
            <Text style={[s.guestText, { color: theme.colors.textSecondary }]}>
              {t('room.join.guestRestriction', 'Sign in to join rooms.')}{' '}
              <Text style={{ color: theme.colors.accent }}>
                {t('room.join.createAccountLink', 'Create account →')}
              </Text>
            </Text>
          </Pressable>
        )}

        {/* Advanced: language preferences */}
        <AdvancedSettings label={t('room.join.advanced', 'Language settings')}>
          <View style={[s.advancedBody, { backgroundColor: theme.colors.bgElevated, borderColor: theme.colors.border }]}>
            <Text style={[s.advLabel, { color: theme.colors.textSecondary }]}>
              {t('room.join.myLanguageLabel', 'I want to hear in')}
            </Text>
            <Pressable
              style={({ pressed }) => [s.langBtn, { borderColor: theme.colors.border }, pressed && { opacity: 0.75 }]}
              onPress={() => setShowPicker(true)}
              accessibilityRole="button"
              accessibilityLabel={t('room.join.myLanguageLabel', 'I want to hear in')}
            >
              <Text style={s.langFlag}>{LANG_OBJ?.flag}</Text>
              <Text style={[s.langName, { color: theme.colors.textPrimary }]}>
                {LANG_OBJ?.nativeName || LANG_OBJ?.name}
              </Text>
              <Feather name="chevron-right" size={15} color={theme.colors.textSecondary} />
            </Pressable>
          </View>
        </AdvancedSettings>
      </View>

      {/* Footer CTA */}
      <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, 20) }]}>
        <Pressable
          style={({ pressed }) => [
            s.joinBtn,
            { backgroundColor: codeReady && !isGuest ? theme.colors.accent : theme.colors.bgElevated },
            pressed && { opacity: 0.85 },
          ]}
          onPress={handleJoin}
          disabled={loading || !codeReady}
          accessibilityRole="button"
          accessibilityLabel={t('room.join.joinButton', 'Join room')}
          accessibilityState={{ disabled: loading || !codeReady }}
        >
          {loading ? (
            <ActivityIndicator color={codeReady ? theme.colors.bgBase : theme.colors.textSecondary} />
          ) : (
            <>
              <Feather
                name="log-in"
                size={17}
                color={codeReady && !isGuest ? theme.colors.bgBase : theme.colors.textSecondary}
              />
              <Text
                style={[
                  s.joinBtnText,
                  { color: codeReady && !isGuest ? theme.colors.bgBase : theme.colors.textSecondary },
                ]}
              >
                {t('room.join.joinButton', 'Join room')}
              </Text>
            </>
          )}
        </Pressable>
      </View>

      <LanguagePicker
        visible={showPicker}
        selected={targetLang}
        onSelect={(lc) => { setTargetLang(lc); setShowPicker(false); }}
        onClose={() => setShowPicker(false)}
        title={t('room.join.myLanguageLabel', 'I want to hear in')}
      />
    </View>
  );
}

function makeStyles(theme) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.bgBase },

    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingVertical: 16,
      borderBottomWidth: 0.5,
      borderBottomColor: theme.colors.border,
    },
    headerTitle: {
      fontSize: 16,
      fontWeight: '600',
      color: theme.colors.textPrimary,
    },

    body: {
      flex: 1,
      paddingHorizontal: 20,
      paddingTop: 28,
      gap: 16,
    },

    // Code block
    codeBlock: { gap: 8 },
    codeLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: theme.colors.textSecondary,
      letterSpacing: 0.4,
      textTransform: 'uppercase',
    },
    codeInput: {
      backgroundColor: theme.colors.bgInput,
      borderRadius: theme.radii.md,
      borderWidth: 1.5,
      paddingHorizontal: 20,
      height: 72,
      fontSize: 32,
      fontWeight: '700',
      color: theme.colors.textPrimary,
      letterSpacing: 6,
      textAlign: 'center',
      fontFamily: theme.typography.fontFamilyMono,
    },
    codeHint: {
      fontSize: 12,
      color: theme.colors.textGhost,
      textAlign: 'center',
    },
    errorRow: { flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center' },
    errorText: { fontSize: 12 },

    // Guest banner
    guestBanner: {
      flexDirection: 'row',
      gap: 10,
      padding: 13,
      borderRadius: theme.radii.md,
      borderWidth: 0.5,
    },
    guestText: {
      flex: 1,
      fontSize: 13,
      lineHeight: 18,
    },

    // Advanced / language
    advancedBody: {
      marginTop: 1,
      borderRadius: theme.radii.md,
      borderWidth: 0.5,
      padding: 14,
      gap: 10,
    },
    advLabel: {
      fontSize: 12,
      fontWeight: '500',
    },
    langBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: theme.colors.bgBase,
      borderRadius: theme.radii.sm || 8,
      borderWidth: 0.5,
      paddingVertical: 10,
      paddingHorizontal: 12,
    },
    langFlag: { fontSize: 20 },
    langName: { flex: 1, fontSize: 14, fontWeight: '500' },

    // Footer
    footer: { paddingHorizontal: 20, paddingTop: 12 },
    joinBtn: {
      borderRadius: theme.radii.md,
      paddingVertical: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 9,
    },
    joinBtnText: {
      fontSize: 15,
      fontWeight: '700',
    },
  });
}
