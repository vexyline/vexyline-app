/**
 * The Vexyline SERVERS this phone is linked to (docs/plans/server.md).
 * One entry per instance: where it is, who you are there, which device this
 * is. Tokens are NOT here — they live in the keychain (services/server/instances).
 */
import { createSlice } from '@reduxjs/toolkit';

const instancesSlice = createSlice({
  name: 'instances',
  initialState: { list: [] },
  reducers: {
    upsertInstance(state, { payload }) {
      const i = state.list.findIndex(x => x.id === payload.id);
      if (i >= 0) state.list[i] = { ...state.list[i], ...payload };
      else state.list.push(payload);
    },
    removeInstance(state, { payload: id }) {
      state.list = state.list.filter(x => x.id !== id);
    },
  },
});

export const { upsertInstance, removeInstance } = instancesSlice.actions;
export default instancesSlice.reducer;
