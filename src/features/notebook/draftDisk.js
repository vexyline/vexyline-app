/**
 * Where documents being written are kept while they stream (round 53):
 * documents/drafts/<id>.md. See documentDrafts.js.
 */
import { File, Directory, Paths } from 'expo-file-system';

const dir = () => {
  const d = new Directory(Paths.document, 'drafts');
  if (!d.exists) d.create();
  return d;
};
const fileOf = (id) => new File(dir(), `${String(id).replace(/[^\w-]/g, '_')}.md`);

export const draftDisk = {
  write(id, text) {
    const f = fileOf(id);
    if (!f.exists) f.create();
    f.write(text);
  },
  read(id) {
    const f = fileOf(id);
    return f.exists ? f.textSync() : null;
  },
  remove(id) {
    const f = fileOf(id);
    if (f.exists) f.delete();
  },
};
