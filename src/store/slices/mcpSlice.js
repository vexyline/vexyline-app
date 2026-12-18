/**
 * MCP servers the assistants may use (services/mcp). Persisted; tokens are
 * NOT here (keychain, key `mcp_<id>`).
 *
 *   server = {
 *     id, name, url,
 *     authHeader   'Authorization' (Bearer …) or the header the server wants
 *     hasToken
 *     enabled      off: no assistant sees it (kept for later)
 *     everyone     true: every assistant may use it; false: only the
 *                  assistants that chose it (assistant.mcpServers)
 *     approval     'ask' every call · 'writes' (default) calls that may change
 *                  something · 'never'
 *     tools        [{ name, description, readOnly, destructive }] — last list
 *     status       { ok, text, at }
 *   }
 */
import { createSlice } from '@reduxjs/toolkit';

export const MCP_APPROVALS = ['ask', 'writes', 'never'];

const mcpSlice = createSlice({
  name: 'mcp',
  initialState: { servers: [] },
  reducers: {
    upsertServer(state, { payload }) {
      if (!state.servers) state.servers = [];
      const i = state.servers.findIndex(s => s.id === payload.id);
      if (i >= 0) state.servers[i] = { ...state.servers[i], ...payload };
      else state.servers.push({ enabled: true, everyone: false, approval: 'writes', authHeader: 'Authorization', tools: [], ...payload });
    },
    removeServer(state, { payload: id }) { state.servers = (state.servers || []).filter(s => s.id !== id); },
    setServerTools(state, { payload: { id, tools, ok, text } }) {
      const s = (state.servers || []).find(x => x.id === id);
      if (!s) return;
      if (tools) s.tools = tools;
      s.status = { ok: !!ok, text: text || '', at: new Date().toISOString() };
    },
  },
});

export const { upsertServer, removeServer, setServerTools } = mcpSlice.actions;
export default mcpSlice.reducer;
