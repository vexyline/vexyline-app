import { createSlice } from '@reduxjs/toolkit';
import { generateGuestId } from '../../utils/guestId';

const initialState = {
  user: null,
  token: null,
  refreshToken: null,
  isGuest: true,
  guestId: null,              
  guestDisplayName: null,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    loginSuccess(state, action) {
      state.user = action.payload.user;
      state.token = action.payload.token;
      state.refreshToken = action.payload.refreshToken;
      state.isGuest = false;
    },

    logout(state) {
      state.user = null;
      state.token = null;
      state.refreshToken = null;
      state.isGuest = true;                                   // back to offline, not limbo
      state.guestId = state.guestId || generateGuestId();      // never lose it
    },

    setGuestMode(state, action) {
      state.isGuest = true;
      // Idempotent: repeat calls must not re-key local data.
      state.guestId = state.guestId || action.payload?.guestId || generateGuestId();
      state.guestDisplayName =
        action.payload?.displayName || state.guestDisplayName || 'Guest';
      state.user = null;
      state.token = null;
      state.refreshToken = null;
    },
    updateGuestName(state, action) {
      state.guestDisplayName = action.payload;
    },
    updateUser(state, action) {
      state.user = { ...state.user, ...action.payload };
    },
    setToken(state, action) {
      state.token = action.payload.token;
      state.refreshToken = action.payload.refreshToken;
    },
  },
});

export const {
  loginSuccess,
  logout,
  setGuestMode,
  updateGuestName,
  updateUser,
  setToken,
} = authSlice.actions;

export default authSlice.reducer;
