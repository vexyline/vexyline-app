/**
 * Back from a header: instant — no slide. The native stack animates a pop
 * with the POPPED screen's own `animation` option, so it is switched to
 * 'none' right before going back; opening screens keeps its slide.
 *
 * Round 90: a page opened by its address on the web (a link, a reload) has
 * nothing under it — Back did nothing. It goes to the section the page
 * belongs to instead.
 */
export function instantBack(navigation) {
  if (!navigation) return;
  if (!navigation.canGoBack?.()) { goHome(navigation); return; }
  try { navigation.setOptions({ animation: 'none' }); } catch { /* not a native stack */ }
  navigation.goBack();
}

/** Where a page with nothing under it goes back to: its tab. Pure — tested. */
export function homeOf(routeName = '') {
  if (/^(Settings|Server|HostKeys|SkillEdit|AssistantEditor|NotesAbout)/.test(routeName)) return { name: 'Tabs', params: { screen: 'Settings', params: { screen: 'SettingsMain' } } };
  if (/^(ArtifactView|Artifact|Projects|Jobs|JobsView|AssistantNotes|Shared)$/.test(routeName)) return { name: 'Tabs', params: { screen: 'Notebook', params: { screen: 'NotebookMain' } } };
  return { name: 'Tabs', params: { screen: 'Home', params: { screen: 'HomeMain' } } };
}

function goHome(navigation) {
  let name = '';
  try { const s = navigation.getState?.(); name = s?.routes?.[s.index ?? 0]?.name || ''; } catch { /* */ }
  const to = homeOf(name);
  // The root navigator holds Tabs: reset it there, so the page is replaced, not stacked.
  let root = navigation;
  try { while (root.getParent?.()) root = root.getParent(); } catch { /* */ }
  try { root.reset({ index: 0, routes: [to] }); } catch { try { navigation.navigate(to.name, to.params); } catch { /* */ } }
}
