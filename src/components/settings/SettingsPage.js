/**
 * The shell every Settings sub-page uses: insets, status bar, a back header
 * and a scroll body. One file so a new section is a list of rows rather than
 * another copy of the same header markup — and so every section lands at the
 * same y on the first frame, which is what the old single screen got wrong.
 *
 * useSafeAreaInsets, never SafeAreaView: SafeAreaView measures and then pads
 * on a second pass, so the header renders at y=0 for one frame and drops.
 *
 * Chrome comes from BarKit so this header is the same bar as the room and
 * rooms-list ones — don't add local pill/title styles here.
 */
import { t as tx } from '../../i18n';
import { instantBack } from '../../features/navigation/instantBack';
import React, { useCallback , useState } from 'react';
import { View, StyleSheet, ScrollView, TextInput } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../../theme';
import useScreenInsets, { LIST_END_GAP } from '../../navigation/useScreenInsets';
import Feather from '@expo/vector-icons/Feather';
import { PillButton, barStyles , ScreenHeader } from '../chrome/BarKit';

const cache = new WeakMap();
const makeStyles = (theme) => {
  let s = cache.get(theme);
  if (!s) { s = build(theme); cache.set(theme, s); }
  return s;
};

/**
 * @param search  { value, onChange, placeholder } — a search pill in the
 *        header (like Rooms and Notebook) that turns the header into a search
 *        field; closing it clears the query.
 */
export default function SettingsPage({ title, subtitle, icon = 'settings', right, scroll = true, search = null, dock = null, children }) {
  const theme = useTheme();
  const insets = useScreenInsets();
  const navigation = useNavigation();
  const s = makeStyles(theme);
  const b = barStyles(theme);

  const goBack = useCallback(() => instantBack(navigation), [navigation]);
  const [searching, setSearching] = useState(false);

  const body = scroll
    ? (
      <ScrollView
        contentContainerStyle={[s.scroll, { paddingBottom: insets.bottom + LIST_END_GAP }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    )
    // Was missing insets.bottom entirely — content sat under the Android
    // nav bar / gesture pill on every scroll={false} page.
    : <View style={[s.fill, { paddingBottom: insets.bottom }]}>{children}</View>;

  return (
    <View style={[s.container, { paddingTop: insets.top }]}>
      {/* Same header as the room and artifact screens (BarKit ScreenHeader);
          with `search`, a search pill that turns it into a search field. */}
      {search && searching ? (
        <View style={b.bar}>
          <View style={[b.field, { flex: 1 }]}>
            <Feather name="search" size={15} color={theme.colors.textGhost} />
            <TextInput
              autoFocus
              value={search.value}
              onChangeText={search.onChange}
              placeholder={search.placeholder || tx('settings.ui.settingsPage.search', 'Search')}
              placeholderTextColor={theme.colors.textGhost}
              style={{ flex: 1, fontSize: 15, color: theme.colors.textPrimary, paddingVertical: 0 }}
              returnKeyType="search"
            />
          </View>
          <PillButton theme={theme} icon="x" label={tx('settings.ui.settingsPage.closeSearch', 'Close search')} onPress={() => { search.onChange(''); setSearching(false); }} />
        </View>
      ) : (
        <ScreenHeader
          theme={theme}
          onBack={goBack}
          title={title}
          subtitle={subtitle || tx('settings.ui.settingsPage.settings', 'Settings')}
          icon={icon}
          right={search
            ? <>{right}<PillButton theme={theme} icon="search" label={search.placeholder || 'Search'} onPress={() => setSearching(true)} /></>
            : right}
        />
      )}
      {/* Fixed under the header, outside the scroll: stays in view. */}
      {dock}
      {body}
    </View>
  );
}

function build(theme) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.bgBase },
    fill: { flex: 1 },
    scroll: { paddingBottom: 48 },
  });
}
