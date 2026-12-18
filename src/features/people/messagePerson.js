/**
 * Message a person from their profile (round 43 S6): Rooms opens with them
 * picked in the top bar — the rooms you share with them — and the way BACK
 * (the "All rooms" pill, Android back) returns to where you were: a room, a
 * server's members, settings.
 *
 * The navigation state from before is kept here (one at a time) and put back
 * whole, so even a screen in another tab comes back as it was.
 */
import { navRef } from '../../navigation/navRef';

let saved = null;

/** The state to return to, taken once (Rooms calls it when its person is let go). */
export function takeReturn() { const s = saved; saved = null; return s; }
export const hasReturn = () => !!saved;

export function messagePerson(person, { navigation = null } = {}) {
  if (!person?.accountId) return;
  saved = navRef.isReady() ? navRef.getRootState() : null;
  const openPerson = { accountId: person.accountId, instanceId: person.instanceId || null, name: person.name || person.handle || '', handle: person.handle || null };
  const go = () => (navRef.isReady() ? navRef : navigation)?.navigate('Tabs', { screen: 'Home', params: { screen: 'HomeMain', params: { openPerson, at: Date.now() } } });
  // Out of a room the ordinary way first (round 38 B5: jumping straight into
  // the tabs from a room left the Rooms screen frozen).
  const inRoom = navRef.isReady() && navRef.getCurrentRoute()?.name === 'Room';
  if (inRoom && navigation?.canGoBack?.()) { navigation.goBack(); setTimeout(go, 60); } else go();
}
