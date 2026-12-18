/**
 * The participants row collapses like the entity bar on Conversations: the
 * same hook, the same spring, the same rule — scrolling the conversation
 * down hides it, scrolling back or dragging it brings it back.
 *
 * (An earlier version had its own tap-to-fold button. This is one mechanism
 * for both rows instead of two behaviours to learn.)
 */
import { useCollapsibleBar } from '../rooms/useCollapsibleBar';

// Same hook as the entity bar; it hides scrolling EITHER way.
export const useCollapsibleParticipants = () => useCollapsibleBar({ anyDirection: true });
export default useCollapsibleParticipants;
