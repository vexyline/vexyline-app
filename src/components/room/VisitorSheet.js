/**
 * Someone who wrote through the API (round 131). Their messages come from an app or a site that uses an
 * API key of this room's host — they are not a member, nor a contact, nor anyone with an account here.
 * Tapping their name or avatar opened the member/contact sheet, which then showed someone else's facts
 * ("contact", rooms, actions that do not apply). This says what they are, and only that.
 */
import React from 'react';
import { Text } from 'react-native';
import BottomSheet from '../ui/BottomSheet';
import { ProfileHero, HeroAvatar, InfoCard, Fact, SheetScroll } from '../sheets/EntitySheetKit';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';

/** What a visitor id (`visitor:<key>:<user>`) tells. Pure — tested. */
export function visitorOf(userId) {
  const m = /^visitor:([^:]*):(.*)$/.exec(String(userId || ''));
  if (!m) return null;
  return { key: m[1] && m[1] !== 'key' ? m[1] : null, user: m[2] && m[2] !== 'anon' ? m[2] : null };
}

export default function VisitorSheet({ visitor, onClose }) {
  const t = useT();
  const c = useTheme().colors;
  if (!visitor) return null;
  const v = visitorOf(visitor.userId) || {};
  const name = visitor.name || t('visitor.name', 'Visitor');
  return (
    <BottomSheet visible onClose={onClose} snapTo={0.5} eager
      header={<ProfileHero c={c} t={t} color={c.textGhost} name={name} kind={t('visitor.kind', 'Visitor · through the API')}
        avatar={<HeroAvatar c={c} color={c.textGhost} icon="globe" />} onClose={onClose} />}>
      <SheetScroll>
        <InfoCard c={c}>
          <Text style={{ color: c.textSecondary, fontSize: 14, lineHeight: 20 }}>
            {t('visitor.about', 'Wrote through an app or a site that uses an API key of this room\'s host. Not a member, a contact or an account here — you can answer them in the room.')}
          </Text>
          {v.key ? <Fact c={c} icon="key">{t('visitor.key', 'API key: {{k}}', { k: v.key })}</Fact> : null}
          {v.user ? <Fact c={c} icon="user">{t('visitor.user', 'Visitor id in that app: {{u}}', { u: v.user })}</Fact> : null}
        </InfoCard>
      </SheetScroll>
    </BottomSheet>
  );
}
