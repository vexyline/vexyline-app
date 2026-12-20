# Arming a server
When: arm, set up, setup, structure, foundation, organization, organisation, company, team, spaces, space, rooms, room, roles, role, permissions, assistants, assistant, goals, goal, onboarding, new server
Summary: Giving a server its shape over MCP (the build scope): spaces, rooms with assistants in them, roles, new assistants made by an assistant, and their goals — as the token's owner, within their permissions.
Parent: Building in Vexyline

## The idea
An agent connected to one of the server's assistants (an agent token with the **build** scope) can
set an empty server up the way a person would in the app: its **spaces** and **rooms**, its
**roles**, **new assistants** with their own instructions, and their **goals**. Everything is done
as the token's owner, so the owner's permissions decide what works, and every member sees the
server change live.

## Order
1. `server_structure` — what exists, and the permissions you have. Plan from it.
2. `space_create` for each space (Shop, Sourcing, Operations, Team…). Asking twice returns the same space.
3. `assistant_create` for each new assistant: a name, one line members see (`description`), and
   **instructions** — who it is, what it does, what it must never do. It answers on the host with
   the model, key names and limits of the assistant you are connected through — never its machine
   or Commands: running code stays a person's choice, in the app.
4. `room_create` with `space` and `assistants` (names or ids); later `room_assistants` changes who is in a room.
5. `role_create` with permissions (never more than the owner has). People get roles in the app.
6. `goal_create` for your assistants — `daily:09:00`, `weekly:mon@09:00`, `every:<minutes>`, a
   `watch` on a page, or a `mission`. The assistant must be in the room it reports to.
7. `server_structure` again, then tell the person what was made, and what is left to them
   (giving people roles, variables of hosted projects, turning Commands on).

## What needs which permission
- spaces and rooms, assistants in rooms: **MANAGE_ROOMS**
- roles: **MANAGE_ROLES**
- new assistants: **ADD_ASSISTANTS** (an agent makes at most 24 in a server; a person can add more)
- goals: **MANAGE_SCHEDULES** or **MANAGE_ASSISTANTS**, for the owner's own assistants only
- changing an assistant (`assistant_update`): only its owner's

## Good instructions for a new assistant
- One job, said in the first line ("You answer customers of Velora in #customer-care").
- Where its facts come from (the handbook in the Library, the store's tools) — and that it says
  so when it does not know.
- What it never does: promise refunds, ask for card numbers, post outside its rooms, contact
  suppliers, approve payments or images.
- Who it hands over to (a role, a room).
