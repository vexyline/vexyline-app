/** redux-persist wrapper for store/notebookFiles.js (see there for why). */
import { createTransform } from 'redux-persist';
import { saveNotebook, loadNotebook } from './notebookFiles';

export { INLINE_MAX } from './notebookFiles';

export const notebookTransform = createTransform(saveNotebook, loadNotebook, { whitelist: ['notebook'] });
