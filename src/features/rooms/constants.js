/** Layout numbers shared by the hooks and the components. */

export const BAR_H = 80;        // keep whatever value roomsStyles used before
export const ROOM_CARD_H = 72;
export const SEP_H = 0;         // set to s.sep's height; getItemLayout must include it
export const TAB_BAR_H = 54;

// Stays under messageStore's MAX_WINDOWS (8), leaving room for the window of
// the conversation you just left. Prefetching more evicts the top rooms.
export const PREFETCH_COUNT = 6;

export const GUEST_STRIP_H = 42;

export const BAR = {
  icon: 18,      // Feather size inside a pill
  pill: 40,      // pill diameter
  radius: 24,    // pill + chip corner
  gap: 4,        // between header icons (was 8)
  avatar: 26,    // avatar / icon badge inside a title chip — every header
  logo: 28,      // the brand mark at the start of a tab header
};
