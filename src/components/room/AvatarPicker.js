/**
 * AvatarPicker — bottom sheet for picking an avatar icon + color, or uploading a photo.
 *
 * Usage:
 *   <AvatarPicker
 *     visible={show}
 *     onClose={() => setShow(false)}
 *     currentIcon="zap"
 *     currentColor="#7B6EF6"
 *     currentPhotoUri={null}
 *     onSelect={({ icon, color, photoUri }) => { ... }}
 *   />
 */
import { t as tx } from '../../i18n';
import React, { useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView,
  TextInput, Alert,
} from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as ImagePicker from 'expo-image-picker';
import ColorPicker from '../ui/ColorPicker';
import BottomSheet from '../ui/BottomSheet';
import { useTheme } from '../../theme';

const ICONS = [
  'zap','cpu','star','book','globe','code','music','camera','heart','shield',
  'coffee','sun','moon','cloud','anchor','award','box','compass','feather',
  'flag','gift','layers','map','mic','target','tool','users','wind',
];

const PRESET_COLORS = [
  '#7B6EF6','#00E5A0','#FF6B9D','#FFB340',
  '#FF5A5A','#00B8D4','#FF9500','#34C759',
  '#AF52DE','#5AC8FA','#FF2D55','#FFCC00',
];

function isValidHex(str) {
  return /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(str);
}

/** In its own sheet (assistants); a room's info sheet shows the body in place. */
export default function AvatarPicker({ visible, onClose, ...rest }) {
  const theme = useTheme();
  return (
    <BottomSheet visible={visible} onClose={onClose} snapTo={0.75} backgroundColor={theme.colors.bgBase}>
      <AvatarPickerBody onClose={onClose} {...rest} />
    </BottomSheet>
  );
}

/**
 * The picker itself (round 43 S1): Cancel / Done in its own top row, so a
 * sheet can show it IN PLACE of its content instead of opening a second sheet.
 */
export function AvatarPickerBody({
  onClose,
  currentIcon = 'zap',
  currentColor = '#7B6EF6',
  currentPhotoUri = null,
  onSelect,
  allowPhoto = true,   // rooms: icon and colour only; assistants: photos too
}) {
  const theme = useTheme();
  const [icon,     setIcon]     = useState(currentIcon);
  const [color,    setColor]    = useState(currentColor);
  const [hexInput, setHexInput] = useState(currentColor);
  const [hexError, setHexError] = useState(false);
  const [photoUri, setPhotoUri] = useState(currentPhotoUri);
  const [tab,      setTab]      = useState(photoUri ? 'photo' : 'icon'); // 'icon' | 'photo'
  const [custom,   setCustom]   = useState(false);
  const [pickerW,  setPickerW]  = useState(0);

  const s = makeStyles(theme);

  const applyHex = (raw) => {
    const val = raw.startsWith('#') ? raw : '#' + raw;
    setHexInput(val);
    if (isValidHex(val)) {
      setColor(val);
      setHexError(false);
    } else {
      setHexError(true);
    }
  };

  const pickPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(tx('errors.permissionRequired', 'Permission required'), tx('errors.photoAccessAvatar', 'Allow photo access to upload an avatar.'));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (!result.canceled && result.assets?.[0]) {
      setPhotoUri(result.assets[0].uri);
      setTab('photo');
    }
  };

  const handleDone = () => {
    onSelect?.({ icon, color, photoUri: tab === 'photo' ? photoUri : null });
    onClose();
  };

  return (
    <View style={{ flex: 1 }}>
      {/* Header */}
      <View style={s.header}>
        <Pressable onPress={onClose} hitSlop={10}>
          <Text style={s.cancelBtn}>{tx('room.ui.avatarPicker.cancel', 'Cancel')}</Text>
        </Pressable>
        <Text style={s.title}>{tx('room.ui.avatarPicker.chooseAvatar', 'Choose avatar')}</Text>
        <Pressable onPress={handleDone} hitSlop={10}>
          <Text style={s.doneBtn}>{tx('room.ui.avatarPicker.done', 'Done')}</Text>
        </Pressable>
      </View>

      {/* Preview */}
      <View style={s.preview}>
        <View style={[s.previewAvatar, { backgroundColor: tab === 'photo' ? '#000' : color }]}>
          {tab === 'photo' && photoUri ? (
            <View style={s.photoPreview}>
              {/* eslint-disable-next-line react-native/no-inline-styles */}
              <View style={{ width: 72, height: 72, borderRadius: 20, overflow: 'hidden' }}>
                {/* Image import happens in the app; just show icon placeholder in snippet */}
                <Feather name="image" size={32} color="#fff" />
              </View>
            </View>
          ) : (
            <Feather name={icon} size={32} color="#fff" />
          )}
        </View>
      </View>

      {/* Tabs */}
      <View style={s.tabs}>
        {(allowPhoto ? [['icon','Icon & Color'],['photo','Photo']] : [['icon','Icon & Color']]).map(([id, label]) => (
          <Pressable key={id} style={[s.tab, tab === id && s.tabActive]} onPress={() => setTab(id)}>
            <Text style={[s.tabTxt, tab === id && { color: theme.colors.accent }]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        {tab === 'icon' ? (
          <>
            {/* Icon grid */}
            <Text style={s.sectionLabel}>{tx('room.ui.avatarPicker.icon', 'Icon')}</Text>
            <View style={s.iconGrid}>
              {ICONS.map(ic => (
                <Pressable accessibilityRole="radio" accessibilityLabel={ic} accessibilityState={{ selected: icon === ic }}
                  key={ic}
                  style={[s.iconCell, icon === ic && { borderColor: theme.colors.accent, borderWidth: 2, backgroundColor: theme.colors.accentMuted }]}
                  onPress={() => setIcon(ic)}
                >
                  <Feather name={ic} size={18} color={icon === ic ? theme.colors.accent : theme.colors.textSecondary} />
                </Pressable>
              ))}
            </View>

            {/* Color presets */}
            <Text style={[s.sectionLabel, { marginTop: 16 }]}>{tx('room.ui.avatarPicker.color', 'Color')}</Text>
            <View style={s.colorGrid}>
              {PRESET_COLORS.map(c => (
                <Pressable
                  key={c}
                  style={[s.colorDot, { backgroundColor: c }, color === c && s.colorDotSelected]}
                  onPress={() => { setColor(c); setHexInput(c); setHexError(false); setCustom(false); }}
                />
              ))}
              {/* Any colour (round 38 M6): the image editor's picker. */}
              <Pressable onPress={() => setCustom(v => !v)} accessibilityRole="button" accessibilityLabel={tx('room.ui.avatarPicker.custom', 'Custom colour')}
                style={[s.colorDot, { alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.bgElevated, borderWidth: 1, borderColor: custom || !PRESET_COLORS.includes(color) ? theme.colors.accent : theme.colors.border }]}>
                <Feather name="droplet" size={15} color={theme.colors.textSecondary} />
              </Pressable>
            </View>
            {custom && (
              <View onLayout={(e) => setPickerW(e.nativeEvent.layout.width)} style={{ marginTop: 14 }}>
                {pickerW > 0 && (
                  <ColorPicker initial={isValidHex(color) ? color : '#7B6EF6'} width={pickerW} height={140}
                    hint={tx('room.ui.avatarPicker.customHint', 'Drag in the square and along the bar')} hintColor={theme.colors.textGhost}
                    onPick={(hex) => { setColor(hex); setHexInput(hex); setHexError(false); }} />
                )}
              </View>
            )}

            {/* Custom hex */}
            <View style={[s.hexRow, hexError && { borderColor: theme.colors.danger }]}>
              <View style={[s.hexSwatch, { backgroundColor: isValidHex(hexInput) ? hexInput : theme.colors.bgElevated }]} />
              <TextInput
                style={[s.hexInput, { color: theme.colors.textPrimary }]}
                value={hexInput}
                onChangeText={applyHex}
                placeholder={tx('room.ui.avatarPicker.rrggbb', '#RRGGBB')}
                placeholderTextColor={theme.colors.textGhost}
                autoCapitalize="none"
                maxLength={7}
              />
              {hexError && <Text style={[s.hexErr, { color: theme.colors.danger }]}>{tx('room.ui.avatarPicker.invalid', 'Invalid')}</Text>}
            </View>
          </>
        ) : (
          <>
            <Pressable style={s.uploadBtn} onPress={pickPhoto}>
              <Feather name="upload" size={18} color={theme.colors.accent} />
              <Text style={[s.uploadTxt, { color: theme.colors.accent }]}>
                {photoUri ? tx('room.ui.avatarPicker.changePhoto', 'Change photo') : tx('room.ui.avatarPicker.uploadPhoto', 'Upload photo')}
              </Text>
            </Pressable>
            {photoUri && (
              <Pressable style={[s.removeBtn, { borderColor: theme.colors.danger }]} onPress={() => { setPhotoUri(null); setTab('icon'); }}>
                <Text style={[s.removeTxt, { color: theme.colors.danger }]}>{tx('room.ui.avatarPicker.removePhoto', 'Remove photo')}</Text>
              </Pressable>
            )}
            <Text style={s.photoHint}>{tx('room.ui.avatarPicker.photoIsCroppedToA', 'Photo is cropped to a square.')}</Text>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function makeStyles(theme) {
  return StyleSheet.create({
    header:           { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 0.5, borderBottomColor: theme.colors.border },
    title:            { fontSize: 16, fontWeight: '700', color: theme.colors.textPrimary },
    cancelBtn:        { fontSize: 15, color: theme.colors.textSecondary },
    doneBtn:          { fontSize: 15, fontWeight: '700', color: theme.colors.accent },
    preview:          { alignItems: 'center', paddingVertical: 20 },
    previewAvatar:    { width: 72, height: 72, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
    photoPreview:     { width: 72, height: 72, borderRadius: 20, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
    tabs:             { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: theme.colors.border },
    tab:              { flex: 1, alignItems: 'center', paddingVertical: 10 },
    tabActive:        { borderBottomWidth: 2, borderBottomColor: theme.colors.accent },
    tabTxt:           { fontSize: 14, fontWeight: '600', color: theme.colors.textSecondary },
    scroll:           { padding: 20, paddingBottom: 40 },
    sectionLabel:     { fontSize: 11, fontWeight: '700', color: theme.colors.textGhost, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10 },
    iconGrid:         { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    iconCell:         { width: 44, height: 44, borderRadius: 10, backgroundColor: theme.colors.bgElevated, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.colors.border },
    colorGrid:        { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    colorDot:         { width: 32, height: 32, borderRadius: 16 },
    colorDotSelected: { borderWidth: 3, borderColor: theme.colors.textPrimary },
    hexRow:           { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, backgroundColor: theme.colors.bgElevated, borderRadius: 10, borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 12, height: 46 },
    hexSwatch:        { width: 22, height: 22, borderRadius: 6, borderWidth: 1, borderColor: theme.colors.border },
    hexInput:         { flex: 1, fontSize: 14, fontFamily: 'Courier' },
    hexErr:           { fontSize: 12 },
    uploadBtn:        { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: theme.colors.accentMuted, borderRadius: 12, padding: 16, marginBottom: 12 },
    uploadTxt:        { fontSize: 15, fontWeight: '600' },
    removeBtn:        { alignItems: 'center', borderRadius: 10, borderWidth: 1, padding: 12, marginBottom: 12 },
    removeTxt:        { fontSize: 14, fontWeight: '600' },
    photoHint:        { fontSize: 12, color: theme.colors.textGhost, textAlign: 'center', marginTop: 8 },
  });
}
