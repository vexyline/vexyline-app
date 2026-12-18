/**
 * "This message is about to change height because the user tapped it"
 * (a footer opening, a list of steps expanding). MessageList provides it
 * and keeps the TOP of that message where it is, so the change grows
 * DOWNWARD under the finger instead of pushing the text up (an inverted
 * list grows items upward by default). See MessageList.
 */
import { createContext, useContext } from 'react';

export const GrowContext = createContext(null);
/** → (messageId) => void, or a no-op outside a message list. */
export const useWillGrow = () => useContext(GrowContext) || NOOP;
const NOOP = () => {};
