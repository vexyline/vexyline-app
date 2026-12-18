/**
 * Where a job opens, from any screen.
 *
 * Notebook routes (Artifact, Jobs, AssistantNotes) live inside the Notebook
 * tab's stack. From a root-stack screen (Room, AssistantEditor) a plain
 * navigate('Artifact') has no route to find and silently does nothing, which
 * is what the room's jobs dock used to do. openInNotebook addresses the tab
 * explicitly and keeps the Notebook list underneath (initial: false), so Back
 * returns to it.
 */
import { setActiveRoom } from '../../store/slices/roomsSlice';
import { messageStore } from '../../db/store';

/**
 * Open a Notebook screen OVER whatever is showing (root stack), so Back and
 * the back gesture return to it — for links inside a conversation.
 */
// Jobs too: from a room's dock, Back must return to the room (it landed on the Notebook).
const OVER = { AssistantNotes: 'NotesAbout', Artifact: 'ArtifactView', Jobs: 'JobsView' };
/**
 * Open a screen of the root stack. `pop`: when that screen (same room / entry,
 * by its getId) is already in the stack, go BACK to it — closing what is above —
 * instead of stacking another copy (each copy stayed mounted: a long session
 * of room → entry → room … slowed everything down).
 */
export function navigateTo(navigation, name, params) {
  navigation.navigate({ name, params, pop: true });
}

export function openOver(navigation, screen, params) {
  navigateTo(navigation, OVER[screen] || screen, params);
}

export function openInNotebook(navigation, screen, params) {
  navigation.navigate('Tabs', {
    screen: 'Notebook',
    params: { screen, params, initial: false },
  });
}

/** Open a room; with focusMessageId it scrolls to that message and flashes it. */
export function openRoomById(navigation, store, roomId, { focusMessageId = null } = {}) {
  const room = store.getState().rooms.rooms.find(r => r.id === roomId);
  if (!room) return false;
  messageStore.prefetch?.(room.id);
  store.dispatch(setActiveRoom(room));
  navigateTo(navigation, 'Room', { roomId: room.id, roomCode: room.code, ...(focusMessageId ? { focusMessageId, focusAt: Date.now() } : {}) });
  return true;
}

/**
 * chat       → its room (running or finished)
 * assistant  → the editor with the design, once done
 * other      → the artifact it produced, else the Jobs screen focused on it
 */
export function openJob(job, { navigation, store }) {
  if (!job) return;
  if (job.kind === 'chat' && job.roomId && openRoomById(navigation, store, job.roomId)) return;
  if (job.kind === 'assistant' && job.status === 'done') {
    navigation.navigate('AssistantEditor', { draftJobId: job.id });
    return;
  }
  const hasArtifact = job.artifactId
    && store.getState().notebook.artifacts.some(a => a.id === job.artifactId);
  if (job.status === 'done' && hasArtifact) {
    openOver(navigation, 'Artifact', { artifactId: job.artifactId });
    return;
  }
  openOver(navigation, 'Jobs', { focusJobId: job.id });
}
