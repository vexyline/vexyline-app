/**
 * Which plural form a count takes, by language (round 125: "2 шагов" — Russian has three forms for
 * whole numbers, Polish too, Arabic six). CLDR's cardinal rules for whole numbers, written out: Hermes
 * on phones does not always have Intl.PluralRules. → 'zero' | 'one' | 'two' | 'few' | 'many' | 'other'.
 * Pure — tested.
 */
export function pluralForm(n, locale = 'en') {
  const l = String(locale || 'en').toLowerCase().split(/[-_]/)[0];
  const i = Math.abs(Math.trunc(Number(n) || 0));
  const m10 = i % 10; const m100 = i % 100;
  switch (l) {
    case 'ru': case 'uk': case 'be':
      if (m10 === 1 && m100 !== 11) return 'one';
      if (m10 >= 2 && m10 <= 4 && !(m100 >= 12 && m100 <= 14)) return 'few';
      return 'many';
    case 'pl':
      if (i === 1) return 'one';
      if (m10 >= 2 && m10 <= 4 && !(m100 >= 12 && m100 <= 14)) return 'few';
      return 'many';
    case 'ar':
      if (i === 0) return 'zero';
      if (i === 1) return 'one';
      if (i === 2) return 'two';
      if (m100 >= 3 && m100 <= 10) return 'few';
      if (m100 >= 11 && m100 <= 99) return 'many';
      return 'other';
    case 'fr': return i <= 1 ? 'one' : 'other';
    case 'ja': case 'zh': case 'fa': return 'other';
    default: return i === 1 ? 'one' : 'other';
  }
}

/**
 * A count's words: `forms` maps a form to its text ({ one, few, many, other, … }); a form the
 * language has no text for falls back to `many`, then `other`.
 */
export function pluralPick(n, locale, forms) {
  const f = pluralForm(n, locale);
  return forms[f] ?? forms.many ?? forms.other ?? forms.one;
}
