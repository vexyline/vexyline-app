/**
 * What each kind of entry can DO — one table for both menus (the Notebook
 * row's ⋯ and the entry screen's ⋯), so a video and an app get the right
 * actions in both places.
 *
 *   text      copy / speak / share as text / share as .md / download .md
 *   app       its project as .zip (round 80: no .html download)
 *   model3d   Export → GLB, glTF, OBJ, STL, PLY, USDZ
 *   video, audio, image   share the FILE · save it
 *   workspace .zip · workflow its .md file (export)
 */
const FILE_TYPES = new Set(['image', 'audio', 'video']);
const NOT_TEXT = new Set(['image', 'audio', 'video', 'app', 'workspace', 'model3d']);

export function entryCaps(a) {
  if (!a) return {};
  // A kind that HAS text (a quiz or vocabulary list too — their text comes
  // from the renderer); whether there is any is the caller's plainText.
  const text = !NOT_TEXT.has(a.type);
  const markdown = text && typeof a.content === 'string' && !!a.content.trim();
  const file = (FILE_TYPES.has(a.type) && a.uri) || (a.type === 'document' && a.fileUri) || null;
  return {
    text,                                      // copy, speak, share as text
    file,                                      // share the file itself
    shareMd: markdown && a.type !== 'workflow',   // a workflow exports its own file
    // Round 80: an app is not handed out as an .html page any more (its project goes as a .zip).
    shareHtml: false,
    // A 3D model exports to GLB, glTF, OBJ, STL, PLY or USDZ (its own sheet).
    export3d: a.type === 'model3d',
    zip: a.type === 'workspace' || (a.type === 'app' && !!a.workspaceId),
    exportFile: a.type === 'workflow',
  };
}
