import { createSlice } from '@reduxjs/toolkit';

// Cache structure: { [hash]: { translatedText, sourceLang, targetLang, timestamp } }
const initialState = {
  cache: {},
  pendingTranslations: [], // offline queue
};

const translationCacheSlice = createSlice({
  name: 'translationCache',
  initialState,
  reducers: {
    cacheTranslation(state, action) {
      const { hash, data } = action.payload;
      state.cache[hash] = { ...data, timestamp: Date.now() };
      // Prune cache if too large (keep last 2000 entries)
      const keys = Object.keys(state.cache);
      if (keys.length > 2000) {
        const sorted = keys.sort((a, b) =>
          (state.cache[a].timestamp || 0) - (state.cache[b].timestamp || 0)
        );
        const toDelete = sorted.slice(0, keys.length - 2000);
        toDelete.forEach(k => delete state.cache[k]);
      }
    },
    queueTranslation(state, action) {
      state.pendingTranslations.push(action.payload);
    },
    clearPendingTranslations(state) {
      state.pendingTranslations = [];
    },
    removePendingTranslation(state, action) {
      state.pendingTranslations = state.pendingTranslations.filter(
        t => t.id !== action.payload
      );
    },
  },
});

export const {
  cacheTranslation,
  queueTranslation,
  clearPendingTranslations,
  removePendingTranslation,
} = translationCacheSlice.actions;

export default translationCacheSlice.reducer;
