# Vexyline hosts and servers

Two different things share a word, so the app keeps them apart:

- a **host** is a Vexyline backend — the Vexyline cloud, or `vexyline-server`
  running on your own computer. It is where your devices sync and where
  servers live. Hosts are in **Settings → Connections**.
- a **server** is a shared space with rooms, people and roles (like a Discord
  server). Servers live on a host and are made and joined from **Rooms →
  Add**.

A host keeps your conversations in step across your phones,
tablets and computers — and will host shared spaces with rooms, many
people and many assistants, work that keeps running while your phone
sleeps, notifications and calls. You can run **your own** (at home, on a
computer or a NAS) or use the hosted one. The app works fully without one.

## Devices and Connections

Settings has two places for this:

- **Devices** — this phone and every device signed in with you on each
  host: **Link this phone**, **Add another device** (a QR code to scan on
  the other device — share it as an image or as a link), and **Sign out**
  a device.
- **Connections** — the hosts this phone uses: the **Vexyline cloud** (when
  available) and your own or custom hosts, each with its status (connected,
  offline — retrying). Several at once is fine. Tap one for **Sync my
  Library**, email, **Reconnect**, **Unlink**.

## Link a host

Settings → **Devices and connections** (below Intelligence) → **Connections**
→ **Link a host**. Tap the **camera** to scan the QR code your host shows, or
paste its link. Tapping a field opens the sheet to full height.

Linking the **same host again** from the same phone signs this phone's
device back in — it never adds a second copy of the phone to your devices.
**Unlink** signs this phone's device out on the host. While a host can't be
reached, Devices offers **Try again** instead of *Add another device*.

The QR boxes (an invite, a new device) have three round buttons: **Copy**,
**Share link** and **Share image**.

- **Pairing link** (recommended): the host prints a link that starts with
  `vexyline://pair?` (and a QR code in its window). Paste it. The first phone
  to use it becomes the server's **owner**; you can choose a handle, a name
  and a password for signing in from other devices later (all optional).
  A link only works once and only for a while.
- **Address and password**: for an account that already has a password —
  type the server's address (for example `192.168.1.20:7480`), your handle
  and password.

The app checks that the link leads to the server that made it; a link
pointing somewhere else is refused before anything is sent.

## Your devices

Settings → **Devices**: for each server, your devices on it, **Add another
device** (a one-time link valid for 10 minutes — open it on the other
device) and **Sign out** a device (it loses access at once). Vexyline Cloud is listed first. Tap a
device for its details — its system, the browser or app it uses, its last address and country (a
flag beside its name), when it signed in, when it was last seen, whether
notifications reach it — and **Sign out all other devices** clears every device but this one (a
spinner shows until it is done). In the web app this device is called "this browser".
Settings →
**Connections** → a server: **Reconnect**, **Current sessions** (the devices signed in to that host
only) and **Unlink** (this phone signs out; nothing on the server is deleted).

**Signed out of a host** (it says *Signed out*, or this device was signed out from another one): open it in Settings → Connections — a password field and **Sign in again** are there. The same host and account come back with everything on this device; no need to unlink and link again.

## Your host's QR code, any time

In the window where `vexyline-server` runs, type `link` and press Enter: it
shows a QR code (and a link, valid 10 minutes, once) that adds a device to
the owner's account; `link <handle>` does it for another account.

## Your organization's own server

Organizations can run Vexyline on their own servers with a self-hosted licence: everything stays on
their machines, and the app works the same. If your team runs one, sign in with **Use another
server** and enter its address (for example `https://cloud.example.com`), or scan the QR code your
team shares. To get a licence for your organization, use the **Vexyline for your organization** form
in the Help Center. A server without a licence works as a trial for up to 5 accounts.

## Keep a room in sync

In a room: **⋮ → Keep in sync…**. The room and its history go to your server
(oldest first), and from then on everything stays in step with your other
devices: new messages, edits, deletions and the room's name. A room you
start on another synced device appears here by itself; deleting a synced
room deletes it on your other devices too. **⋮ → Synced with … — stop**
ends it (the server keeps its copy). Messages written while offline go out
when the server is reachable again, in order, never twice.

Photos, videos and recordings go with their messages: each file is sent
once and downloaded on your other devices when the message arrives.

## Sync your Library

Settings → **Connections** → a host → **Sync my Library**. Choose what this
host keeps: documents and notes, photos and recordings, apps, workflows,
projects (with their files), your assistants — and all folders or only some. The host stores
what you sync, and whoever runs it can read it, so sync only what you are
fine keeping there. Sending runs as a job you can follow in **Jobs**. Your entries, folders, photos
and recordings go to the server and stay in step on every device with it
on: new entries, changes, renames, deletions. If the same entry was changed
on two devices before they could catch up, both versions are kept — the
other one appears as "… (conflict copy)", and you keep the one you want.
Projects (workspaces, apps made of files) sync with their files: a changed
file goes up a moment after it is saved, and arrives on your other devices.

**Deleting is forever.** An entry you delete leaves the host too, on every device, and nothing
of it is kept there. Only what you delete is deleted on the host: if many entries
leave a device by themselves at once (an update, another tab saving an older copy), the
host keeps them and sends them back. A delete made offline is sent when the host is back.

**A server's Library** is everyone's: an entry leaves it only when someone deletes it there on
purpose — never because it left one device (signing out, a cleared browser). Deleting an entry from a
server's Library is **forever**: it goes for every member and nothing of it is kept on the host, so
the app asks first and says so. Only members who may change the Library can delete. Deleting a
workspace that runs online as a project leaves the project running with its data, but it can no
longer be updated or started again from those files.

## Email and a forgotten password

Your profile (tap your name in Settings) → **Account settings**, a page with your email and
password (and, for Vexyline Cloud, your account on vexyline.com and **Delete my account**). The
profile itself shows, under your bio, the Cloud line (connected, your servers there, whether your
Library syncs) and three buttons: **Account settings**, **Plan and credits**, **Sync and devices**. The address is always shown hidden (`al•••@ex•••.com`) — the app
never shows it in full.

- **Change password**: your current password, then the new one twice. Your other devices sign in
  again; this one stays.
- **Add / change email address**: the new address and your password. A code goes to the new address
  — and, when you already have a confirmed address, one to the old address too. The address changes
  only when both codes are entered, so nobody who only has your phone in hand can move your account.
- **Confirm**: an address not confirmed yet shows **Confirm email** on Account settings — a code goes to
  that address (the app still shows it hidden); enter it and the address is confirmed.
- One email address belongs to one account. You can sign in with your @handle or your address.
- **Forgot the password?** (when signing in) sends a code to your address — even one you never
  confirmed — to set a new one; every device then signs in again.

Emails come in your app's language. A server you run at home keeps emails in a folder unless its
owner connects a mail service.

## Servers: rooms with other people

A **server** is a shared space — your team, family or class — with its own
rooms, members and permissions. It lives on a linked host (yours at home,
or the hosted one).

- **Create one**: on the Rooms screen tap **Add** (the first bubble of the top bar) → **Create
  server**. Its own screen: a name, what it is for, a picture (optional) and —
  with more than one host linked — which host it lives on. It starts with a
  room called *general*, and you are its **owner** (you may do everything).
- **Join**: Rooms → **Add** → **Join server** opens *Join a server*: the
  invite link is filled in from the clipboard (or scan its QR code with the
  camera button). A host's pairing link is not an invite — it says so. If
  you are new to that host, choose a handle and a password: your account
  there is made by the invite.
  Your phone must reach that server (same Wi-Fi, a VPN like Tailscale, or a
  public address — ask whoever runs it).
- **Its rooms** appear in the Rooms list; tap the server's bubble in the top
  bar to see only them. Messages from others show their names.
- **New room**: with the server selected, tap the round **+** — the same New
  room screen as always, made in the server, with a choice of **space**
  (needs the right to manage rooms).
- **Spaces** group a server's rooms (like folders): inside the server, **Add**
  → **Create space** opens its own screen (needs the right to manage rooms).
  Spaces sit in the top bar after the members; tap one to see only its rooms,
  tap again for all. With a space open, a new room goes in it.
- **A person** — a member, a contact, or someone who wrote in a room: tap
  them for ONE profile sheet: their name, their **@handle** (tap to copy),
  the host their account is on, when they joined, their **roles** (those who
  may give roles tap to give or take one back). **⋮** in its header: add or
  remove them as a **contact**, **Notifications**, **Block** (you no longer
  see their messages), and for those who may, **Remove from the server**
  (kick) or **Ban** (they cannot come back, even with an invite).
- **Notifications** for a person or a server: a switch, then **Mute for…** —
  a slider from 15 minutes through hours, days and weeks to **forever**; as
  the time runs out the slider moves back with it.
- **Spaces** show **#** as their icon. Tap one and the header shows it; its
  **⋮** has **Edit space** (its name, description and **default assistants**),
  **New room** and **Copy link**.
- **An assistant** in the server's top bar: tap it to see the rooms it is in;
  **+** makes a new room with it already there. Adding an assistant to a
  server room offers only the server's assistants.
- **The server's info**: tap its picture and name in the header — a sheet
  with its own header (notifications there), its description, members, rooms
  and spaces, the host it lives on. Owners edit the name, the description,
  the **picture** (tap it), the server's **#handle** and **Anyone with the
  link can join** right there; **Copy join link** copies
  `vexyline://join?…` for people on the same host.
- **Room info** in a server lists the **people who wrote** there (not
  assistants), twenty at a time with **Show more**.

### Live messages, typing and alerts

Messages from others arrive **as they are sent** (the host pushes them), and
while someone types a line under the conversation says **… is typing**. When
the app is not on that conversation, a **phone notification** shows the
message (tap it to open the room) — unless that person or server is muted,
or the person is blocked.

### Who can reach you, and blocked people

**Settings → Accessibility → Who can reach me** says, for your account on each host (Vexyline
Cloud first), who may **write to you and invite you to rooms** (a first message starts a room, so
it is the same rule) and who may **call you**: Everyone, My contacts, or Nobody. The host enforces
it; someone you don't allow is told only that you can't be reached that way. Your **contacts** and
the people you **block** are kept on your account, so every device of yours has the same list —
**Settings → Security and privacy → Blocked people** shows them and unblocks.

**Signing out** (Settings → **Sign out**) signs this device out of your hosts too: the rooms,
Library entries and contacts that came from your account leave this device, with their messages
(signing in brings them back), while rooms made on this device stay, no longer synced. A device you
sign out from another device does the same as soon as it hears it was signed out. **Sign out of
Vexyline Cloud** or **Sign out of** your own server (the last line of Settings, when you signed in
with **Use another server**) and **Unlink** a host (Settings → Connections) do the same for that one
host: what came from it leaves this device, what was made here stays.

**With the app closed** your host sends the notification itself (through the
phone's push service): every linked host learns this phone's push address
when it connects. What you muted, whom you blocked, **Only when I'm
mentioned** and **Show the message text** (a server's Notifications sheet)
are told to the host too, so it never pushes those. A reply your assistant
finishes on the host while you are away rings as well.

### Assistants that answer on your host

An assistant can answer **on your host** instead of this phone — so it
answers in your synced rooms and in servers **while your phone sleeps**. Open
the assistant → **Model** tab → **Answers on** → **My host**. It answers there
with what **Answers with** says (its first provider and model) — its key is
sealed to the host from this phone; there is nothing else to fill in.
Optionally, **tokens a day** — when they are used up it stops until tomorrow
and tells you. **Today: … tokens** shows what it used. Its instructions follow
its changes by themselves.

**Servers are host-first**: when you add one of your assistants to a server,
its instructions and model go to the server's host, so **anyone there can ask
it** whether or not your phone is awake (an assistant whose first model runs on
this phone keeps answering from here). In a server's rooms only that server's
assistants can be asked, and a typed @handle stays in the message.

On the host it works with the **server's Library** like on a phone: it lists
and reads entries (the folders it may use), and keeps results there — in a
folder that fits — instead of in anyone's own Library. On a phone the same:
what an assistant makes in a server's room (documents, apps) goes to the
server's Library, and it can put things into existing folders.

Where it answers: in a room where it is the **only assistant**, every message;
anywhere else when someone **@mentions** it. Its reply grows in the room as it
is written, and it can send a **notification** when something needs
attention (to everyone in the room, or just to you). In a server, the
server's Assistants screen says where each one answers.

### Keys on the host — how they are kept

Settings → Connections → the host → **Keys on the host** (a server's own keys:
its Assistants screen → **Keys on the host**, for people who manage
assistants). A key:

- goes to the host **once**, and is **never shown again** — not to you, not to
  anyone; the list shows its name, its last four characters and when it was
  last used;
- is **encrypted** on the host with its **master key**, which is not in the
  host's database (a file made on first start, or from the host's secrets
  manager) — a copied database or a backup holds no usable key;
- is opened only **for the one model call** that needs it, inside the host
  program; the coding worker and any command it runs **never see it** (the
  host makes the model calls for them).

What no one can honestly promise: the machine that calls the provider holds
the key in memory while it calls. On **your own host** that machine is yours.
On a server **someone else runs**, use a key with a **spending limit** — or let
the assistant answer on your phone.

### Work on your host

**Jobs** is one list: what runs on this phone and what runs on your hosts,
the same rows — a host's job has a small **host mark** on its ring and the
host's name in its line, with **Cancel** while it runs. The replies of an
assistant that answers **like a person** are not listed. To have a project worked on while your phone sleeps, ask an assistant that answers on your host, in a room — it changes the project's files there and they come back to the project (the host needs its worker on — `--agent-worker`).

Tap a job to open it **live**: a small black terminal with every step, file
and sentence as it happens, and a red button to stop it. When a task stops
because it needs something from you, you get a notification (**Task needs
you**), the job is marked **Needs you**, and its question is the last line —
type the answer there and the task continues.

**Build a game.** A Bevy game project has **⋯ → Build**. The sheet lists
every linked host and every connected computer (Command runner), and says why
one cannot build — on a hosted service such as the Vexyline cloud, building is
a **Premium** feature; on your own host, it needs the coding worker. Choose
**Release** (small and fast) or **Debug** (quicker to build). On a host the
build runs in the background and you get a notification; on a computer the
sheet follows it step by step, and the game — the large .wasm included — comes
back into the project, ready to play. An assistant can do the same with its
**build_game** tool. If the game came out larger than what syncs to phones
(the host's or plan's limit), the game page says **Built — too large**, with
what to trim; a game never built says so instead.

### Links that open the app

`vexyline://pair…` (link a host), `vexyline://invite…` (an invite) and
`vexyline://join…` (an open server) open the app on the right sheet, filled in.

### Handles and mentions

People have **@handles**; servers and spaces have **#handles**. In a
message, type **@** for people or **#** for spaces and servers — suggestions
appear (inside a server its spaces come first, then servers on the same
host). Tap a mention in a message to open that person, space or server; a
server you are not in asks to **join** when it is open to everyone.
Join by handle too: Rooms → **Add** → **Join server** takes `#handle`.
Every server has a #handle — a new one gets it from its name (`Design Team` → `#design-team`), and
servers made before that got one too; owners can change it but not remove it. Tap it in the server's
info to copy it (a ✓ shows). A long description opens with **Show more**.

A server's providers (server settings → assistants' providers) offer **Vexyline Cloud** first on a
server of the Cloud: its models with nothing to type — what the server's assistants use is paid from
the plan and credits of the member who added it. An assistant of yours that answers with Vexyline
Cloud can also answer on the host ("Answers on": Vexyline Cloud first); the host uses its own key for
you, so restarting the app never breaks it.

### Default assistants

Settings → **Assistants** (in server mode) lists the server's assistants with
a **Default** switch: default assistants are added to every new room. A space
has its own defaults — chosen when you **Create space**, changed in **Edit space** (**Save** is at the top). Tap an assistant for its sheet: which
**folders** of the server's Library it may read (all, or chosen ones) and
**Remove from the server**.

### Inviting

Everything is in ONE sheet: inside the server, **Add** in the top bar
(or **+** on *Members and invites*), with **‹** to go back:

- **Invite an assistant** — one of yours (search the list); it shows in the
  server's top bar and on *Members and invites*. Its owner's devices answer
  for it. Needs the right to add assistants.
- **Invite a contact** — people you know **on the same host** (your contacts
  there, and people from your other servers there); they are added at once.
- **Invite link** — a **7-day** link with its QR code (**New link** makes
  another), or the server's **Permanent** link: it never runs out, shows the
  same link each time, and **Replace the permanent link** makes a new one if
  it reached the wrong people. 7-day links can still be made next to it. Only
  people with the right to invite see these.

### Contacts

Rooms → **Add** → **Add contact**: with a host linked (the Vexyline cloud or
your own), type their **@handle** there. A contact belongs to that host (an
account is per host) and is who you can add to your servers on it.

A person's sheet (tap their avatar anywhere) has **Message**, a **bell**
(their notifications: mute them for a while or until you turn it back) and a
**person +** button that adds them to your contacts; once added it shows a
tick, and tapping it again removes them (after you confirm). A muted person
has a small muted mark beside their name. Every sheet can be dragged down by
its top part, not only the handle.

### How a server looks

A server has an avatar and a **header picture** (⋯ in its info → **Edit
server** → **Add a header picture**; it is resized on the phone before it goes
up). Its info sheet shows them, its #handle and description; **⋯** holds edit,
notifications, members and invites, and the join link. Spaces have an **icon and
a colour** (presets, or the last circle for any colour). Your own picture and
colour (Settings → the box at the top → **⋯**) go to your hosts too, so the
people in your servers see them; an assistant's header picture and colour
travel with it into servers.

### Server settings

In server mode, Settings shows only the server, in the same groups as your
own settings:

- **Your profile** — the box at the top: your account on the server's host
  (the Vexyline cloud or your own), your roles and what you may do there.
  (Outside servers, the same box shows you on this phone and your account on
  each linked host.) Tap your name in your profile to change it right there, and the line under it
  to write a few words about you (a bio, on Vexyline Cloud); other people see it on your profile, with
  your plan's PRO / PLUS mark.
- **Server** — **Server info** (its avatar, name and description, for those
  who manage it) and **Notifications** (mute the whole server).
- **People** — **Members and invites**: **All members** (search, tap one for
  their sheet; **⋮** on a row to remove or ban), **Blocked users** (the
  banned, with **Unban**), and the open **invite links** (**Revoke** — a
  spinner shows while it is revoked). **+** opens the invite sheet.
  **Roles and permissions**: **@everyone** (what every member may do) and the
  **roles** — **New role** (a name, a colour, its permissions, grouped: rooms
  and messages, people, assistants, Library and work, calls, and
  Administrator — only the permissions something checks today are shown), tap
  one to change or **Delete** it. Give roles from a member's sheet. Nobody gives more than they have; the owner has everything.
- **Intelligence** — **Assistants** (see *Default assistants*; for those who
  manage them, its **Intelligence** part holds the server's providers,
  routing and MCP servers, below) and **Skills** for this server's rooms.
- **Security and privacy** — **Secrets** (for those who manage assistants)
  and **Accessibility** (who the server is for).
- **Leave server**, or for its owner **Delete server**.

The add circle in the entity bar and the Library's **+** show only when you
may add something there.

The server's Intelligence pages (Assistants → Intelligence):

- **Providers**: what its assistants answer with — a name, OpenAI-compatible
  or Anthropic, its address, its **key** (typed right in the form: it is saved
  as one of the server's secrets, bound to that address) and its models.
  **From this phone** brings one of your providers, its key included.
- **Routing**: the order providers answer in for assistants set to "the
  server's routing" — when one fails before writing a word (down, out of
  credit), the next answers. And whether members may use their own provider
  by default.
- **MCP servers**: tools on other services the server's assistants may use on
  the host — an address, a token (typed in the form, saved as a secret bound
  to that address), and which of its tools are allowed. **From this phone**
  brings one of yours.

**Secrets** (Security and privacy): the server's keys and tokens. Never shown
again once saved — not even to you. Each one is saved with **Where it may be
sent** — the addresses (one per line, e.g. `https://api.openai.com`) it may
ever go to; the list shows them. A provider, an MCP server or an assistant
can use it only at those addresses: nobody else who manages the server can
point it at their own. **From this phone** brings your provider keys and
secrets (asking where they may be sent). Each one leaves the phone **sealed
to the host's own key**, with its addresses sealed in: only that host can
open it, and the addresses cannot be changed on the way (the page shows the
host's key fingerprint; the host prints the same when it starts). To use a
key somewhere else, save it again with the new address.

### Set up a server by asking

In a room of your server, write what you need, for example "set this server up for a shop with a
support space". Your helper reads the server first, then makes the spaces, rooms and roles, adds
your own helpers and puts them in rooms. It does only what you could do yourself, and only for your
own messages. It never makes a second space or room with the same name. Roles it makes never include
Administrator, Manage server or Manage roles: you give those yourself.

### The server's providers, routing and MCP servers

They are the **same screens** as your own Settings, for the server: **Providers**
(AI providers — OpenAI, Anthropic, Groq, Gemini, a custom OpenAI-compatible
one — **search engines**: SearXNG, Brave, Tavily — and **machines** running the
command runner), the same **Add a
provider** form (service, address, model, **Fetch models**, the key, test),
**Routing** and **MCP servers**. The differences: no extra headers;
a key typed in the form is sealed to the host and bound to that address;
**Test** runs from this phone with a key typed there. **From this phone** brings
one of yours.

**Routing** holds the server's **defaults**, like your own Routing: **Chat**
(who answers) and **Web search** (the engine the served assistants search
with). Under **Other jobs**, one provider each for **Seeing pictures**,
**Translation**, **Making pictures**, **Speech**, **Speech recognition**,
**Embeddings** (the Library's search) and **Intent detection**. Fallbacks are
not here: each assistant has its own next models, as on your phone. Machines
are not a routing job either: they are providers, and each assistant gets the
ones it may use in **How it answers here** → **What it may use** →
**Machines**. An assistant can follow the defaults or have its own: with
**Its own** order, every job shows **The server's: …** until you pick another
for it.

### How a server's assistant answers

Tap an assistant in **Assistants** → **How it answers here** (yours opens its
editor on the **Model** tab, with a part for the server):

- **Answers with**: its owner's settings (their phone or their host), the
  **server's routing** (its defaults), or **its own** order — **Chat** and **If it
  fails**, picked like Routing. With the server's providers, it answers on the
  host, while phones sleep, and the server pays.
- **Instructions here**: how it should help in this server (empty: its
  owner's).
- **Members may use their own provider**: then a member can turn on **Ask it
  with my provider** in its sheet — their @mentions are answered on their own
  phone, with their model and key, and its instructions here are shared with
  them.
- **Public**: anyone on this host may find it (**Search → Assistants**), add it
  to their assistants and talk to it in their own rooms — answered with the
  server's provider.
- **What it may use**: which MCP servers and secrets; **Tokens per day**.

The server's providers, secrets, tools, public and budget are decided by those
who manage its assistants; an assistant's owner decides its instructions and
whether members may bring their own provider.

### A server assistant's profile

Its sheet looks like your own assistants' profiles: what it **helps with**, what
it **remembers about you**, Web / Documents, where it answers, whose it is, what
of the Library it reads. Its owner's phone shares that profile with the server
(and again when they change it). The round buttons: **Message** (its @handle in
the room, or a new room with it), and **person +** — **add it to your
contacts**: it shows in your Rooms bar like your own, and a room with it is a
room in its server (where it answers). Tapping the tick removes it again.

Each assistant has an **@handle**: its name as one word (Part Part2 →
`@part-part2`). The @ list in the composer puts that in the message, so the
mention is one link; an assistant that is both yours and the server's is listed
once. If you @mention an assistant that answers from its owner's phone and that
phone is offline, you are told so at once.

In a server's rooms you appear under your account on its host (not as this
phone's guest); your avatar there opens your profile. A server's picture is
kept on the phone, so it shows offline too.

### Find assistants

Rooms → **Search** → **Assistants** (the switch above the results): yours and
the public assistants of servers on your linked hosts, found by **@handle**
first, then name, then what they do. **Add** puts a public one among your
assistants and in the Rooms bar; a room with it lives on that host, which
answers. A server's assistant you added to your contacts works the same way:
**+** with it picked makes a room here, synced to its host, which answers it.

Search opens with its pills at once: **Chats**, **Assistants**, **Servers**
(open servers on your hosts — **Join**, or open one you are in) and **Apps**
(apps published on your hosts — or, without an account, the apps published on Vexyline Cloud — tap one to open its own app screen, then
**Add to my Library** at the top and choose a folder). Assistants, servers and apps above
the level you allow in **Show mature content** are not shown.

### Notifications while the app is closed

Your hosts notify this phone when the app is closed or in the background —
messages from people, your assistants' replies, an assistant's notify, a job
that finished. Settings → **Notifications** checks every link: notifications
allowed, this phone's **push address**, and for each host whether it pushes
here (or what the push service said). Tap a host to **send a test** — tap,
then leave the app to see it arrive as it would. Tapping a notification opens
its room, also when it started the app.

On Android this needs Firebase in the build (`google-services.json` next to
`app.config.js`) and the FCM key in the Expo project (`eas credentials`);
without them the phone gets no push address and the page says so.

### Deleting a server

Its owner: server settings → **Delete server** (outlined in red, at the
bottom), then type its name. Everyone loses it at once (rooms, Library, assistants; its #handle is
free again). Its data stays on the host until someone running it types
`purge-servers` (servers deleted 30 days ago or more; `purge-servers 7` for 7).

### A server whose host is gone

If a host can no longer be reached (it was switched off, moved, or no longer exists), its servers
would stay in the bar at the top forever, because leaving and deleting need the host. There are two
ways out:

- **Leave** or **Delete server** offers **Remove from this phone** when the host does not answer.
- Server settings shows **Remove from this phone** while the host is unreachable.

Removing a server from this phone forgets it, its rooms, and its copies in your Library. Nothing
changes on the host: if the host comes back, link it again and the servers return.

### Mature content

A server's owner sets who it is for — **Everyone**, **13+**, **16+** or **18+**
(server settings → **Security and privacy** → **Accessibility**; it changes
at once). The server's info and its assistants then carry a small neutral mark
with the level. In your Settings → **Accessibility** → **Filters** you choose
up to which level you see servers, their public assistants and apps in search
(only what is for everyone, by default).

### How a host reply looks

An assistant answering on a host shows its work like on your phone — or talks
like a person. Its editor → **Model** → **Answers on** → **My host** → **Its
replies**:

- **Show its work**: its bubble appears at once with a spinner, as on your
  phone; the steps it takes (searches, commands, files, **Loading web** when it
  loads a group of tools), what it says between them, entries it makes as
  cards in the reply, and the same **Message info** as a phone reply —
  **Answered on**, the timeline (the host preparing, the provider thinking,
  writing, tools), **How it got here** step by step, the models used and
  tokens — for technical work.
- **Like a person**: its words only — no steps, no model or provider in the
  message info, and its work is not listed in Jobs — for a companion.

Companions and characters start as **Like a person**; the rest as **Show its
work**. While it works, **… is typing** stays the whole time. If the
connection drops in the middle, the reply stays as it was and is finished when
the host tries again. It reads messages sent **while it works** before its
next step ("stop", "also do X"), and it may decide to send **nothing** (when
someone asked it to be quiet). On the host it also uses its **next models**
in "Answers with" when the first fails before writing a word.

### Commands and files on a host

An assistant answering on a host can run commands and make files (a zip, a
converted picture) — on, first that applies:

1. **its owner's machine** — **Answers on** → **Its machine** (a command
   runner of yours that the host can reach; its token is sealed to the host).
   In a server it works for people allowed to **let assistants run code**;
2. **a machine of the server** it was given (**How it answers here** →
   **Machines**), for people allowed to let assistants run code;
3. **the host's sandbox**, when the host runs with `--sandbox bwrap`
   (isolated: no network, only the conversation's folder writable) or
   `--sandbox plain` (your own machine only).

It copies Library entries there, works on them, and brings results back as
new entries (in a server's room: its Library; in yours: your Library).

**Hybrid**: a reply this phone is writing when you leave the app for a few
seconds is handed over to the room's host (when it is online and can run that
model) — with the steps it already took: the host goes on from there instead
of starting again, and its Message info shows **Moved to the host**.

### Calls

The phone button before ⋯ in a room starts a **call** there — or joins the one
going on (the button is green then, and the participants bar shows who is in
it with their pictures; tap it to open the call). A call is a session people
join and leave, like a voice channel: your **microphone and camera are off**
when you join. The call screen shows everyone — their camera or shared
screen, else their picture in a circle that lights up while they speak — with
buttons for the microphone, camera (and **switch camera**), sharing your
screen and leaving. **⋯** at the top right opens the call's actions:
**Invite to call** (pick people — the room's first, then the server's
members — and they are rung; in a server this needs **Ring other members**),
switch camera, the **room chat** (the room itself — the call goes on) and
**Live captions**: on for everyone in the call — what each person says shows
over the call as they speak (their line grows, then settles at their pause),
and a line in another language gets one in yours underneath (Settings → Rooms
→ Translate call captions). Each person's own device writes down their own
microphone with its Speech to text (Vexyline Cloud's, or the one in Routing);
nothing is sent while nobody speaks, and the host passes the lines on without
keeping them. On a phone you see everyone's captions; your own words are
captioned when you call from the web app (a phone's call holds the
microphone).

On the **Linux desktop app** calls run on the app's own call engine, because the system's web engine (WebKitGTK) is built without WebRTC on most distributions. Everything works in the app: voice with echo cancelling and noise suppression, your camera, sharing your screen (your desktop asks which screen or window — GNOME and KDE do this through their screen-sharing portal), and voice messages and dictation. Video is VP8, which every browser and phone shows.

Its video is sharp: cameras go out in HD (1280×720, 30 frames a second) and shared screens in full HD (1920×1080, 15 a second) so their text stays readable; a slower computer sends a smaller picture rather than stuttering, a picture that broke on the way is repaired at once (the viewer asks for a fresh keyframe), and what you receive is drawn at the size it is shown — a shared screen on the stage at full resolution, a small tile lightly. Voice messages, read-aloud and other sounds are played by the app itself too (WAV, MP3, AAC, Vorbis, FLAC), so they work without GStreamer's plugins.

**How a call is laid out**: two of you — the other person large and you in a corner; a few — a grid sized to your screen (wide tiles on a wide screen); many — as many as stay readable, whoever spoke last first, with **+N** for the rest; a shared screen, or someone you tap, takes the stage with everyone else in a strip beside it (below it on a phone). The layout button at the top of the call switches **Auto**, **Grid** (everyone the same size) and **Speaker** (whoever talks, large — it waits a moment before switching, so a cough doesn't). Soft sounds play when you mute and unmute yourself and when someone joins or leaves (quiet in big calls); Settings → **Calls** turns them off.

**Keyboard shortcuts** (wherever there is a keyboard): **Ctrl+Shift+M** (⌘⇧M on a Mac) microphone, **Ctrl+Shift+E** camera, **Ctrl+Shift+S** share your screen, **Ctrl+Shift+G** layout, **Ctrl+Shift+H** leave, **Ctrl+K** search, **Ctrl+,** Settings, **Ctrl+/** the list. Settings → **Keyboard shortcuts**: tap one and press your own combination. On the desktop app the microphone and the overlay shortcuts also work with the app in the background — in a game, say; on Wayland, where apps only hear keys in their own windows, bind `vexyline --action toggleMic` (or toggleOverlay, toggleCam, toggleScreen, cycleLayout, leaveCall) in your desktop's keyboard settings.

**The call overlay** (desktop app): Settings → Calls → **Call overlay** puts a small see-through window over games and other apps while you are in a call — who is there, who speaks, who is muted. The mouse goes through it; **Ctrl+Shift+O** turns it on and off, also from inside a game; you choose its corner.

**Since round 138**: the call's spoken lines appear in the call's own chat box among the messages, marked with a microphone (and translated under them when they are in another language) — no separate box. Lines are written down only when there is real speech in them, in the language you set for speech (or the one your last lines were in), and the phrases speech models invent from silence are dropped. The overlay is exactly as big as what it shows, nearly see-through, hidden while Vexyline itself is in front; Settings → Calls → **Move it** lets you drag it anywhere (it stays there). On Linux and Windows the desktop app has no system frame: drag the window by its top, double-click to maximize, resize from its edges; the buttons appear in the top-right corner (Settings → About brings the system frame back).

**Since round 139**: you can share your screen with your camera on — the others see your screen on the stage and your face beside it (someone on an older version of the app sees your screen in place of your camera while you share). In the Linux desktop app, Settings → Calls → **Microphone and speakers** chooses which ones calls, voice messages and dictation use; a call in progress moves over at once. A translation that has just arrived inks into its bubble, an assistant at work shows a light running down the edge of its reply, and a project that goes live or a payment that goes through gets a short burst of confetti — none of it when your system asks for reduced motion. Live captions now write down your own words in the Linux app too. **Push to talk**: Settings → Keyboard shortcuts → Push to talk — pick a key (with Ctrl, ⌘ or Alt, or a function key alone); hold it to speak, let go and you are muted again. In the desktop app it works with Vexyline in the background too, in a game, say (not on Wayland).

**Since round 144**: a link you share (Library → ⋯ → Share link) shows what it is when pasted into X, Telegram, Slack, Discord and the like — its title and first words, a picture as itself, an app with its description. A link kept for people you chose, or turned off, shows nothing of it. The web app also opens without a connection once you have used it, and its first screen no longer waits for the drawing engine. Apps, documents and 3D models also get a picture of their own, drawn by your device when you make the link — titles in any language on phones; on the web, titles in Latin, Cyrillic or Greek letters.

**The call's words in the chat**: while captions are on, what you say is also saved in the room as
your messages, marked with a small microphone. Its message info (hold the message → Info) says
which Speech to text wrote it down, and translations say what translated them. Turn it off in
Settings → Rooms → Keep the call's words in the chat. In the web app the others are heard with
every camera off too.

Settings → Rooms → **Voice input** (and the same in a room's settings) is one choice of three:
**Tap to talk** (tap to start and to stop; your words wait for Send), **Hold to talk** (hold the mic
while you speak; slide up to cancel) and **Hands-free** (tap once: each pause sends what you said and
it keeps listening until you tap again). When speech to text is routed to a model that knows many
languages, there is no language button — it hears the language you speak; captions in calls say
each line's own language. On a phone, voice mode listens through the phone's own speech recognition
first — your words appear while you speak, and are ready the moment you pause; where the phone cannot
(no speech service, its language not installed), the provider or the model in the app takes over.
Settings → Rooms → **Phone's own speech recognition** turns it off. A pause with nothing said
is not an error: hands-free just keeps listening.

In your own room (a 1:1, people you invited) starting a call **rings** the
others: their circle shows ringing until they pick up or decline. In a
server room you just join; nobody is rung. A person's profile has a **Call**
button too: it uses your last room with just the two of you, or makes one.

Being called rings: the incoming call opens with its ringtone (pick up or
decline); with the app in the background or closed, a call notification rings
on the phone's **Calls** channel. A video tile has a full-screen button — the
video fills the call screen until you tap it again. The room's latest lines
float at the bottom of the call; swipe them up to grow them, and all the way
up to go to the room itself (the call goes on — its button brings you back).
Voice messages work during a call: the call's microphone steps aside while
you record.

The call goes on when you leave the app or lock the screen: a notification
shows it, with **Mute** and **Leave**. If the app was closed or the phone
restarted, the call it was in is left when it starts again — join it again
for sound. While you are in a call, the logo at the
top of Rooms, Notebook and Settings (or the server's picture in server mode)
becomes a green phone — tap it to go back to the call. Calls go through a
host: the room must be synced with one. Someone running a host sets up TURN
for calls with `--turn` and `VEXYLINE_TURN_SECRET` (coturn).

**Assistants can call you** — for something that cannot wait (a question that
blocks their work, something you asked to hear about at once). Your phone
rings; pick up and what it says is typed out in front of you.

In the call, tap someone to see only them (tap again for everyone); a video's
full-screen button fills the middle of the call with it, your own camera in a
corner. Long-press someone for their profile — and, if you may (**Mute and move
others** in a server, or in your own room), mute them or remove them from the
call. The camera button lets you pick which camera. The chat at the bottom
follows your finger and stays where you leave it; pull it all the way up for
the room; its chat button swaps the call buttons for a text field.

If someone calls while the app is closed, opening it shows the incoming call at
once. Swipe its header down (or tap ⌄) to put it away — the ringing stops. The
red button leaves at once. While the room's host cannot be reached, the call is
not shown (the call screen says **Reconnecting…**). Your microphone is truly
off while muted: the phone has no microphone open at all (the system's
microphone indicator goes out), so nothing can be sent until you unmute.
Pressing the microphone button opens it a moment early so your first word is
not lost; a press that does not become an unmute closes it again.

**Server Library**: an entry's ⋯ (in the list too) and the selection menu have
**Save to my Library** — a copy in your own Library. **Create a server** has a
**Private server** switch.

**Calls with the app closed**: the phone rings like a phone call — full screen
over the lock screen, with **Answer** and **Decline**. On Android 14 and later,
allow it once: Settings → Notifications → **Calls over the lock screen**. Put the
incoming screen away and the call waits quietly in your notifications until it
stops ringing.

**Join a server** also takes a server's handle: type it, and every host your
phone is linked to is asked. A private server shows **Ask to join**.

### Private servers

Server settings → **Security and privacy** → **Accessibility** → **Private
server**: it is not listed in search. Someone who types its exact #handle sees
only its name and picture and can **Ask to join**; requests wait in **Members
and invites** (accept or decline, for those who manage invites).

### People in your rooms and read marks

**⋯ → Invite → Invite from contacts** in one of YOUR rooms (synced with a
host) lists the people you share a server with on that host: pick one, ✓, and
the room appears in their list. They read and write there; the room stays
yours (only you rename, delete or invite). They can **Leave this room**.

Your messages in a synced room carry a mark where read ticks go: a small
spinner while it is on its way, one tick once it is on the host, two (in your
accent colour) when someone has **read** it. A yellow cloud means it **did not
get there** — tap it to send it again (it moves to the bottom once sent; if
the host is still not reachable it stays, and is sent when you are back).

A server room's info lists who wrote there — you too — and shows the last list
it had when the host is not reachable.

### Search in a server

In server mode, search finds that server's rooms, members, assistants and
spaces — not your other conversations.

### The server's Library

Inside a server the Library is **the server's**: its entries and folders
(the same folder tree as yours) are kept on its host and shared with its
members. Members with the right to read the Library see it; with the right to
edit it, **+** adds **Add from my Library** (copies of your entries — yours
stay yours), **Import from files** and **New folder**. Each entry's **Info**
says it belongs to the server, **who added it** and who changed it last.
In your own Library, select entries → **⋯** → **Send to a server…** does the
same from the other side. **Apps and projects travel with their files**: the
files go to the host with the entry, and every member's phone gets the same
app, ready to start (a change to its files is sent again). Sending one of
yours makes the server its own copy — yours and the server's change
separately.

This is not the same as syncing your Library with a host: a synced entry is
still **yours** (only your devices see it); a server's entry belongs to the
server. Left or removed from a server, its Library leaves your phone too.

Removing a server's room from your phone only removes it here; it stays in
the server (it comes back on the next refresh). Who may see a room, write,
send files or manage rooms is decided by the server.

### Save to your Library, publish, share a link

- A server's entry → **⋯ → Save to my Library**: your folders appear in the
  same sheet (as when you move entries); **Save here**, or make a folder where
  you are first. Needs **Save copies of entries** (on for everyone by default).
- An app → its **Settings → Publish → Others can find it**: it goes into its
  host's directory (Search → Apps). **Publish again** sends later changes. A
  server's app needs the right to add and change its apps.
- **Any entry** → **⋯ → Share → Share a link**: **Make a link**, **Copy the
  link**. Anyone with it opens the entry's own page in Vexyline on the web —
  no account needed (they come in as a guest) — until you **Turn off** the
  link. Documents and notes, pictures, recordings and videos, 3D models,
  workspaces (their files go with the link) and apps all work. An app is shared
  as it is — no publishing first; once it is published, the link shows the
  published copy. A 3D scene that places other entries of yours is
  put together when the link is made. Whoever opens it can **Add to my
  Library** to keep a copy. A host without a web app shows a plain read-only
  page instead.
- **Who opens it**: **Anyone with the link**, or **People you choose** — your
  contacts on that host; only they open it, signed in there (and you). The same
  choice is at the top of **⋯ → Who can see this**, above which assistants may
  see it. Opening a link to your own entry opens the entry itself, and a link you
  already added to your Library opens that copy — never a second one.
- Before making it, pick **Published by** (any host that keeps your Library;
  for a server's entry it is that server's host, chosen for you). There is no
  length to pick: the link is on until you turn it off. Links made before
  with an end still end then.

## Making pictures on a server

A server's assistant can make pictures from a prompt and **several reference
photos** at once — photos of the server's Library (by their entry) and photos
sent in the conversation. Say which folder to save into ("put it in Olivia /
Dataset"); the reply names where it went. If a reference is not a photo (a
finding or a note, say) or a folder doesn't exist, it says so and makes
nothing.

Each picture made this way keeps the **prompt and the model** it was made
with — open its info to see them. Assistants read them too, so they know
what a generated picture shows without looking at it again.

## Server assistants: their models, fallbacks and picking by task

Opened from a server, an assistant's settings show **Server's models**: the
server's providers it answers with, in order. **Model 1** answers; **Add a
fallback model** adds models that answer when the ones above fail — even in
the middle of a reply, after steps it already did. With none chosen it uses
the server's default (the server's **Routing → Chat**, one model). A model
that just failed (out of credit, overloaded) goes to the back for a while. With
two or more, **Pick the model by task** lets each turn choose: short or simple
turns go to the lightest model, long writing and analysis to the strongest —
and a light model that finds a turn harder than it looked hands it to a
stronger one before changing anything.

## Server assistants: the manual, skills and projects

Server assistants answering on the host know the app as phone assistants do:
they look things up in this manual, and they have the built-in skills
(building apps, writing workflows…) — those are not listed in the server's
**Skills** settings, where only the server's own skills appear. They work on
the server's projects too: they read and search a project's files, change
them with exact edits (their reply shows the diff), add files, start a new
project and save workflows; every member's phone gets the changed files. An
assistant runs commands on a machine only when **Commands** is switched on in
its permissions. A message you send while it works waits for the reply in
progress rather than starting a second one; Message info on its reply shows
the room messages it read and what it looked up.

## Vexyline cloud plans

Vexyline cloud is a host run for you. Its plans (free, plus, pro) set how much
you can keep, the largest file, builds, how long share links can last,
downloads per month, publishing for others, and which of the cloud's own
models you can use and how often. A host you run yourself has no plans: you
set its limits.

**Settings → Vexyline Cloud → Plan and credits** (also in your profile, under
your Vexyline Cloud account) shows your plan and the others in one sheet: tap a
plan to see everything it gives and its price by month or by year. Plans also
set how many servers you may own (one on Free) and how much cloud compute you
get for your machines and projects (Plus and Pro). A paid plan that ends goes back to
Free by itself; nothing is deleted. **Paying happens right in the sheet** (the web app, the
desktop app and the Android app from vexyline.com): choose a plan or a credit pack, then how to pay —
by card (Flow, which opens its page in your browser) or with crypto: USDC or USDT on Solana, Ethereum
or BNB Smart Chain, Bitcoin, Litecoin, Monero or Wownero, sent straight to Vexyline (our own checkout: no
payment company in between). The invoice shows the coin, then its network, a QR code and the exact
amount to copy; **Pay with my Vexyline wallet** opens Wallet → Send already filled in. The sheet
updates by itself once the network confirms the payment. **Cancel payment** closes the invoice — a
payment you had already sent still arrives and counts. Apps installed from the App Store or Google
Play can't sell plans outside the stores' own billing, so those versions show the plans without
selling them; vexyline.com/account has the same checkout.

## Reporting something

**Report exists only on Vexyline Cloud.** In a room that is on Vexyline Cloud,
long-press a message from someone else or from an assistant and choose
**Report**; a person's profile there has **Report** under ⋯. Pick why (spam,
harassment, sexual content, violence, something illegal, something else), add
a line if you want, and send. It goes to the staff of Vexyline Cloud. They see
what you reported and the two messages before it, not the rest of the room.
They can remove it, warn, suspend an account (it can read but not send) or ban
it.

The same **Report** is on a server on Vexyline Cloud (its ⋯ in the rooms bar), on a server's public
assistant (its ⋯), and on someone else's app you added from app search (its ⋯ in the Library).
Anything else — a question, a bug, billing, privacy — goes through **Settings → Help and support**:
the Help Center's forms reach the same staff, and their answer comes by email.

Everywhere else there is no Report, because nobody else moderates it: a room
that is only on this phone, what an assistant wrote with your own provider or
a model on the phone, a host you or someone else runs. Nothing from those is
ever sent to anyone for review. On a host someone runs themselves, its owner
decides who is there (remove from a server, ban from a server).

## Cloud machines

Plus and Pro come with **cloud compute**: one pool of processor, memory and disk
on Vexyline Cloud (Plus: 2 cores, 6 GB memory, 20 GB disk; Pro: 4 cores, 24 GB,
80 GB). Your cloud machines and your projects on the web share it, and nothing
counts how many you have — make as many as fit, and give each the size it needs.
Processor and memory count only while a machine or project **runs**; a stopped one
costs nothing. Disk counts while a machine exists, because its files stay.

**Settings → Machines and projects** (under **Intelligence**) is the one place for
what runs: **Machines** — your computers with the command runner and each machine on
Vexyline Cloud with its size — then **Projects** — every project with containers you
host, with where its workspace is (your Library, or which server) — and your
**Websites** — tap one for **Open the original** (its entry, never a copy), **Open the page** and
**Take offline**. Tap a project to open its sheet. In a server's Settings the same
page shows only that server's machines and the projects hosted from its Library.
Machines are computers where assistants work and run commands; projects are apps
with containers online from a workspace. They run side by side and share your plan.

Tap a Cloud machine for its page: its state, **Start** / **Put to sleep**, **Size**,
**Use on this phone** and **Delete**. **Add a machine** has two pills: **Vexyline Cloud** (first) shows the
pool — what is in use and what is left — and a new machine's name, processor (in
quarters of a core), memory and disk, then **Make it**; it starts the first time
it is used. **Your own computer** sets up a PC running the command runner. If a
machine does not start, its row says why (limits it could not set, the engine not
answering). The service makes the machine image by itself the first time — the page
says so while it is being made. If starting one would go over
the pool, Vexyline says which part ran out — stop another machine or project, or
make this one smaller.

A machine is a whole computer of your own: your assistants answering on the
service run commands, build, keep files and look after what runs there, when
Commands is on for them. Each machine is closed off: its own files, its own limits
on processor, memory and processes, and no way to reach other people's machines or
the service's data. A machine nobody uses for a while goes to sleep; its files stay
and it wakes on the next use. **Put to sleep** and **Start** do it by hand.

**Use on this phone** adds it to this phone's machines (Settings → Machines and projects),
so assistants on the phone can use it like a machine at home — through the
service, with the machine's own token kept in the phone's keychain. **Delete**
removes the machine and every file on it. If your plan ends, your machines
stop and wait; they start again when the plan is back.

A host you run yourself has no cloud machines — add your own machine there
with the command runner.

## Apps and hosting

Assistants can answer inside other apps and websites (keys, a chat bubble, the app's own tools), and
projects from a server's Library can run on the host at their own address — see **Assistants in other
apps, and hosting your projects**.

## The offline strip

While no host is linked, Rooms shows *On this phone only · Connect a host or
account*. Its sheet explains the choices: **Link a host**, **I have an
invite**, a **Vexyline cloud account**, or **Stay on this device** (everything
keeps working; nothing leaves the phone). Once any host is linked the strip
goes away.

## Syncing only some entries

A host's **What it keeps** sheet has **Only entries I choose**: tap **Choose
in the Library** — the Library opens in selection mode with nothing picked
(search and filters work), tap the entries, then **Done**. Only those are
synced.

## What comes next

Room-by-room permissions in the app, a usage screen for a server's
assistants, and budgets per server.

## Privacy

Sign-in tokens stay in your phone's keychain. The host stores only a hash
of them, and passwords as Argon2id hashes. Provider keys on a host are
sealed as described above. Your own host keeps your data on
your machine; nothing goes to Vexyline.
