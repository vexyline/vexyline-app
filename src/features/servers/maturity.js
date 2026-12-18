/**
 * MATURE CONTENT (round 43 M2). A server has a level — 0 for everyone, 1 teens
 * (13+), 2 mature (16+), 3 adults (18+) — its assistants carry it; Settings →
 * Security and privacy → "Show mature content" says what YOU allow (everyone
 * only, by default). Searches leave out what is above it.
 */
import { t as tx } from '../../i18n';

export const LEVELS = [0, 1, 2, 3];

export function levelLabel(level) {
  switch (Number(level) || 0) {
    case 1: return tx('maturity.teen', '13+');
    case 2: return tx('maturity.mature', '16+');
    case 3: return tx('maturity.adult', '18+');
    default: return tx('maturity.everyone', 'Everyone');
  }
}

/** What "Show mature content" says for a level. */
export function allowLabel(level) {
  switch (Number(level) || 0) {
    case 1: return tx('maturity.allow1', 'Up to 13+');
    case 2: return tx('maturity.allow2', 'Up to 16+');
    case 3: return tx('maturity.allow3', 'Everything (18+)');
    default: return tx('maturity.allow0', 'Off — for everyone only');
  }
}

/** Is this allowed at the person's level? Pure — tested. */
export const allowed = (itemLevel, mine) => (Number(itemLevel) || 0) <= (Number(mine) || 0);
