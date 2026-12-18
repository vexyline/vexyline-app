import { createSlice, createSelector } from '@reduxjs/toolkit';
import { cmp } from '../../utils/compare';

const jobsSlice = createSlice({
  name: 'jobs',
  initialState: { byId: {} },
  reducers: {
    upsertJob(state, { payload }) {
      state.byId[payload.id] = { ...state.byId[payload.id], ...payload };
    },
    removeJob(state, { payload: id }) { delete state.byId[id]; },
  },
});

export const { upsertJob, removeJob } = jobsSlice.actions;
export default jobsSlice.reducer;

export const selectLiveJobs = createSelector(
  [st => st.jobs.byId],
  (byId) => Object.values(byId).sort((a, b) => cmp(b.createdAt, a.createdAt)),
);

export const makeSelectRoomJobs = () => createSelector(
  [selectLiveJobs, (_st, roomId) => roomId],
  (jobs, roomId) => jobs.filter(j => j.roomId === roomId),
);
