/**
 * Feather, turned around where it points along the line in a right-to-left layout (round 120 — Arabic: a back
 * chevron pointed into the screen). Every `@expo/vector-icons/Feather` import resolves here (metro.config.js);
 * this file imports the real one.
 */
import React from 'react';
import Feather from '@expo/vector-icons/build/Feather';   // the real one (the plain path resolves to this file)
import { isRtlNow, MIRRORED_ICONS } from '../../i18n/rtl';

function FeatherDir(props) {
  if (!MIRRORED_ICONS.has(props.name) || !isRtlNow()) return <Feather {...props} />;
  return <Feather {...props} style={[props.style, { transform: [{ scaleX: -1 }] }]} />;
}
FeatherDir.glyphMap = Feather.glyphMap;
FeatherDir.font = Feather.font;
FeatherDir.loadFont = Feather.loadFont;
FeatherDir.hasIcon = Feather.hasIcon;
FeatherDir.getImageSource = Feather.getImageSource;
FeatherDir.getImageSourceSync = Feather.getImageSourceSync;
export default FeatherDir;
