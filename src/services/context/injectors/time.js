/**
 * The clock (round 125): the person's own local time, its offset and the weekday — not only UTC, which
 * left the model to work out the hour (and a goal's check said it "can't read the live clock").
 */
const pad = (n) => String(n).padStart(2, '0');
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** "Tuesday 2026-12-15 09:00, UTC−03:00 (America/Santiago); 12:00 UTC" — pure, for a Date. */
export function nowLine(d = new Date(), timeZone = null) {
  const off = -d.getTimezoneOffset();
  const sign = off < 0 ? '−' : '+';
  const oh = pad(Math.floor(Math.abs(off) / 60)); const om = pad(Math.abs(off) % 60);
  const local = `${DAYS[d.getDay()]} ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return `${local}, UTC${sign}${oh}:${om}${timeZone ? ` (${timeZone})` : ''}; ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}

export default {
  id: 'time',
  system: (ctx) => `Now (the person's local time): ${nowLine(new Date(), ctx.timeZone || null)}. Use it for anything about today, now or a time.`,
};
