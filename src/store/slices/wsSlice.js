import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  status: 'disconnected', // 'connecting' | 'connected' | 'disconnected' | 'error'
  latency: null,
  lastPing: null,
  reconnectAttempts: 0,
  error: null,
};

const wsSlice = createSlice({
  name: 'ws',
  initialState,
  reducers: {
    wsConnecting(state) {
      state.status = 'connecting';
      state.error = null;
    },
    wsConnected(state) {
      state.status = 'connected';
      state.reconnectAttempts = 0;
      state.error = null;
    },
    wsDisconnected(state) {
      state.status = 'disconnected';
    },
    wsError(state, action) {
      state.status = 'error';
      state.error = action.payload;
    },
    setLatency(state, action) {
      state.latency = action.payload;
      state.lastPing = Date.now();
    },
    incrementReconnect(state) {
      state.reconnectAttempts += 1;
    },
    resetReconnect(state) {
      state.reconnectAttempts = 0;
    },
  },
});

export const {
  wsConnecting,
  wsConnected,
  wsDisconnected,
  wsError,
  setLatency,
  incrementReconnect,
  resetReconnect,
} = wsSlice.actions;

export default wsSlice.reducer;
