/**
 * DRAG AND DROP INTO A ROOM (round 80, web app): files dragged onto the window while a room is open
 * are attached to the next message, like files picked with +. While dragging, `dragging` is true
 * (the screen shows "Drop to attach"). Round 131: pasted pictures and files too. Phones: nothing (no-op).
 */
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

/** A dropped File → the asset shape the document picker gives (uri, name, mimeType, size). */
export const assetOf = (f) => ({ uri: URL.createObjectURL(f), name: f.name, mimeType: f.type || 'application/octet-stream', size: f.size, lastModified: f.lastModified, file: f });

/** The files on a paste's clipboard (none when it is only text). Pure on the clipboard. */
export function filesOfPaste(cd) {
  if (!cd) return [];
  const direct = Array.from(cd.files || []);
  if (direct.length) return direct;
  return Array.from(cd.items || []).filter(it => it.kind === 'file').map(it => it.getAsFile()).filter(Boolean)
    .map((f, i) => (f.name && f.name !== 'image.png' ? f : new File([f], `pasted-${Date.now()}${i ? `-${i + 1}` : ''}.${(f.type.split('/')[1] || 'png').replace('jpeg', 'jpg')}`, { type: f.type })));
}

export function useWebDrop(onFiles, enabled = true) {
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'web' || !enabled || typeof window === 'undefined') return undefined;
    let depth = 0;
    const hasFiles = (e) => Array.from(e.dataTransfer?.types || []).includes('Files');
    const enter = (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth += 1; setDragging(true); };
    const over = (e) => { if (!hasFiles(e)) return; e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; };
    const leave = (e) => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) setDragging(false); };
    const drop = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0; setDragging(false);
      const files = Array.from(e.dataTransfer?.files || []);
      if (files.length) onFiles(files.map(assetOf));
    };
    // Round 131 (asked): PASTE too — a picture or file on the clipboard (a screenshot, a file copied in
    // the file manager) is attached like a dropped one; text pastes into the box as always.
    const paste = (e) => {
      const files = filesOfPaste(e.clipboardData);
      if (!files.length) return;
      e.preventDefault();
      onFiles(files.map(assetOf));
    };
    window.addEventListener('paste', paste);
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('paste', paste);
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, [onFiles, enabled]);
  return dragging;
}
