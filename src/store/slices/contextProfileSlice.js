import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  profile: null,
  loading: false,
  lastSynced: null,
};

const contextProfileSlice = createSlice({
  name: 'contextProfile',
  initialState,
  reducers: {
    setProfile(state, action) {
      state.profile = action.payload;
      state.lastSynced = Date.now();
    },
    updateProfile(state, action) {
      if (state.profile) {
        state.profile = { ...state.profile, ...action.payload };
      }
    },
    setLoading(state, action) {
      state.loading = action.payload;
    },
    clearProfile(state) {
      state.profile = null;
      state.lastSynced = null;
    },
  },
});

export const {
  setProfile,
  updateProfile,
  setLoading,
  clearProfile,
} = contextProfileSlice.actions;

export default contextProfileSlice.reducer;
