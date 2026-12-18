/** The same colour for an id on every phone (round 43 U2: people without a colour of their own). Pure. */
const PALETTE = ['#7C6CF2', '#0A84FF', '#30B07F', '#E8833A', '#E5484D', '#C150D8', '#1FA6B8', '#B8902A'];
export function colorOfId(id) {
  let h = 0;
  for (const ch of String(id || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}
