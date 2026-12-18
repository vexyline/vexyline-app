import { t as tx } from '../../i18n';
/**
 * The attach row: Photo, File, Camera. Same contract as roomActions:
 * { id, icon, label, visible(ctx), run(ctx) }
 *
 * The AI chips (summarise, explain, …) were removed: none of them was wired
 * (their handler was a TODO). They come back when each has a real action.
 */
export const INPUT_ACTIONS = [
  { id: 'photo',  icon: 'image',     get label() { return tx('room.ui.inputActions.photo', 'Photo'); },  run: (c) => c.pickImage?.() },
  { id: 'file',   icon: 'paperclip', get label() { return tx('room.ui.inputActions.file', 'File'); },   run: (c) => c.pickFile?.() },
  { id: 'audio',  icon: 'music',     get label() { return tx('room.ui.inputActions.audio', 'Audio'); }, run: (c) => c.pickAudio?.() },
  { id: 'camera', icon: 'camera',    get label() { return tx('room.ui.inputActions.camera', 'Camera'); }, run: (c) => c.openCamera?.() },
  { id: 'link',   icon: 'link',      get label() { return tx('room.ui.inputActions.link', 'Link'); },   run: (c) => c.fromLink?.() },
];

export function resolveInputActions(ctx) {
  return INPUT_ACTIONS.filter(a => (a.visible ? a.visible(ctx) : true));
}
