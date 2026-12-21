/**
 * Each part's share of a ring chart in degrees (Settings → Data and storage, components/settings/StoragePie):
 * at least 0.8° so a tiny part still shows, and together exactly 360° — what the small parts gain comes
 * off the largest. Round 181: they used to add up to more than the ring and overlap the largest part.
 */
export function sweeps(bytes) {
  const total = bytes.reduce((n, b) => n + b, 0);
  if (!total) return bytes.map(() => 0);
  const out = bytes.map(b => Math.max(0.8, (b / total) * 360));
  const big = out.indexOf(Math.max(...out));
  out[big] -= out.reduce((n, x) => n + x, 0) - 360;
  return out;
}
