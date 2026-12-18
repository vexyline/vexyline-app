# MCP servers

An **MCP server** gives assistants tools on another service — GitHub, a
database, a calendar, your own server — through the Model Context Protocol.
Vexyline talks to servers over **Streamable HTTP** (an address that usually ends
in `/mcp`).

## Add a server

Settings → **MCP servers** → **Add an MCP server**:

- **Name** — how you and the assistants call it ("GitHub").
- **URL** — the server's MCP address, for example `https://example.com/mcp`.
- **Token** — if the server needs one. It is kept in the device keychain and
  never shown to assistants. **Sent as header**: `Authorization` sends
  `Bearer <token>`; some servers want another header, such as `X-API-Key`.
- **Test** connects and lists the server's tools; they are shown under the form.

## Which assistants can use it

- **Every assistant** — all of them, always.
- **Assistants I choose** — open an assistant's editor → **Model** tab →
  **MCP servers it may use**, and tap the servers it should have.

**On** turns a server off for everyone without deleting it.

## Approval

**Ask before a call**:

- **Every call** — you approve each call, with its arguments.
- **Changes only** (the default) — tools the server marks *read-only* run at
  once; anything else waits for your **Approve**.
- **Never** — calls run by themselves. Only for servers you fully trust.

A refused call is never sent, and the assistant is told not to try it again.

## How assistants use it (and keep it cheap)

An assistant sees only the server names and their tool **names**. When it needs
a tool it first reads that one tool's parameters, then calls it. The app checks
the required parameters before anything is sent, answers the same read-only call
from memory for a minute, cuts very long results (with a note asking for less),
and after two identical failures tells the assistant to stop and change course.
Tools from servers load for a message that mentions **MCP** or a server's name;
otherwise the assistant loads them when it needs them.

Steps under the reply show each call (**Using GitHub: search_issues**).
