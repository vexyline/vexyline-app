/**
 * THE WEB APP'S FIRST FRAME (round 77). public/index.html shows the logo on the app's background at
 * once — before any script — so opening the page never shows a white screen. Once the app has drawn,
 * it goes; the colours of the theme in use are remembered for the next visit.
 */
export function hideWebBoot() {
  if (typeof document === 'undefined') return;
  const el = document.getElementById('vx-boot');
  if (!el) return;
  el.classList.add('gone');
  setTimeout(() => el.remove(), 300);
}

export function rememberBootColors(colors) {
  // Round 162: the theme's accent as a CSS variable NOW too — the keyboard focus ring follows the theme.
  if (typeof document !== 'undefined' && colors?.accent) {
    try { document.documentElement.style.setProperty('--vx-accent', colors.accent); } catch { /* */ }
  }
  if (typeof localStorage === 'undefined' || !colors?.bgBase) return;
  try { localStorage.setItem('vx.boot', JSON.stringify({ bg: colors.bgBase, mark: colors.textPrimary, accent: colors.accent })); } catch { /* full: the default colours then */ }
}
