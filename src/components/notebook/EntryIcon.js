/**
 * An entry's icon: its kind's glyph — or, for an App, ITS OWN icon:
 *   artifact.appIcon = { svg }            the project's icon.svg (sanitised)
 *                    | { glyph, color }   chosen in the app's Settings
 * SVG through react-native-svg (no scripts run; external references stripped).
 */
import React, { memo } from 'react';
import Feather from '@expo/vector-icons/Feather';
import { SvgXml } from 'react-native-svg';

/** Keep an SVG safe and small: no scripts, no event handlers, no external links. */
export function cleanSvg(svg) {
  const s = String(svg || '').slice(0, 40000);
  if (!/<svg[\s>]/i.test(s)) return null;
  return s
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, '')
    .replace(/(xlink:)?href\s*=\s*("(?!#)[^"]*"|'(?!#)[^']*')/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '');
}

function EntryIcon({ icon, color, size = 20, appIcon = null }) {
  if (appIcon?.svg) {
    const xml = cleanSvg(appIcon.svg);
    if (xml) return <SvgXml xml={xml} width={size} height={size} />;
  }
  if (appIcon?.glyph) return <Feather name={appIcon.glyph} size={size} color={appIcon.color || color} />;
  return <Feather name={icon} size={size} color={color} />;
}

export default memo(EntryIcon);
