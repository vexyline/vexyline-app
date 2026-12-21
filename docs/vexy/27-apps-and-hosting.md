# Assistants in other apps, and hosting your projects

## Use an assistant in another app

An assistant that answers on a host can answer inside any app or website too, with its own
instructions, models, Library and tools. Open the assistant's editor → the **Connect** tab (it shows
for an assistant that answers on a host, once it is saved). If the host does not have the assistant yet, making a key gives it the assistant's settings first (as **Answers on the host** does); an assistant whose model runs only on your phone has to get a provider's model first.

**New key** makes one of three kinds:

- **Website** — for the chat bubble on a web page. Write the sites it answers (`velora.example`,
  `www.velora.example`); it refuses every other site. Copy the code it shows and paste it before
  `</body>`:
  `<script src="https://YOUR-HOST/v1/widget.js" data-key="vxw_…" data-title="Help" async></script>`.
  Each visitor gets a private conversation of their own.
- **App server** — for your app's own server (a secret key, `vxa_…`; never put it in a web page or
  a phone app). Your server starts a conversation (`POST /v1/api/conversations`), sends messages
  (`POST /v1/api/conversations/ID/messages` with `"wait": 60` for the reply, or `"stream": true` to
  receive it as it is written) and reads them (`GET …/messages?after=SEQ`).
**Where its conversations appear.** Each conversation is a room: by default among your own rooms.
A Website or App server key can put them in a **server** you manage instead, in the **space** you
pick — a "Support" space of tickets, say, which the server's people with access to that space see
and answer. The assistant has to be one of that server's assistants.

- **Agent (MCP)**: lets an AI agent use the assistant, the way a bot token lets a program use a
  Telegram bot. Claude Code, Cursor, Claude Desktop or your own agent connects over the Model
  Context Protocol (`https://YOUR-HOST/v1/mcp`, key `vxm_…`). Choose what it may do:
  - **Ask**: talk to the assistant and read those conversations.
  - **Its tools**: call the assistant's app tools directly.
  - **Build inside a server**: the agent becomes this assistant's model in ONE server you pick
    (the assistant has to be one of that server's, and you need to be able to change its Library).
    It organises the Library in folders, writes and moves project files, deploys hosted projects
    and reads their logs, saves workflows and, with **Commands** on, runs commands — as you, with
    your permissions. Everyone in the server sees each step live at the top of its Library.
    claude.ai's connectors take an address instead of a header: the tab also gives
    `https://YOUR-HOST/v1/mcp/k/vxm_…`, which holds the key — keep it like the key.
    It also gives the server its shape: spaces, rooms, roles, **more assistants** answering on the host with this one's model — each with its own name and instructions, never its machine or Commands — and their goals. Each step needs its permission from the app (Add assistants for a new one; at most 24 per server by an agent), and it changes only what is yours.
    It can connect one of your assistants to a hosted app (a store's chat with its tools): the key and the tools' secrets go straight into the project's variables, shown to no one. It deletes only what an agent of the same assistant made, and empty folders.

  The switched-off groups and the per-minute limit apply as for any key. After you make the key,
  the tab shows the command to paste (`claude mcp add --transport http … --header "Authorization:
  Bearer vxm_…"`) and the JSON for other clients. Agent conversations are rooms too: read along or
  step in.

A key is shown **once** — copy it then. **Revoke** stops it at once. For each key you can choose
what the assistant may **not** use in those conversations (web search, commands on machines,
pictures, documents, projects, connected tools, the app's own tools…), and whether the assistant
answers first or **people answer first** (then it answers only when asked by name).

### People and the assistant together

Every conversation from an app is also one of your rooms, named after the visitor and the key. Read
along; when you write there, the visitor sees your message and the assistant stays quiet for 30
minutes (it answers again after that, or at once if the key says people answer first and the visitor
asks for it). This is how a support chat works: the assistant answers what it can, a person steps in.

### The app's own tools

**Add a tool** gives the assistant an action on your app's server: a name (`search_products`), what it
does, its address and its parameters (JSON Schema). When the assistant needs it, the host sends
`{ tool, arguments, conversation }` to the address with `X-Vexyline-Timestamp` and
`X-Vexyline-Signature: sha256=HMAC(secret, "timestamp.body")` — check the signature with the secret
shown when you added the tool. What your server answers is what the assistant reads. On Vexyline
Cloud the address must be https and public.

## Apps that do things for you

An app in your Library can offer actions: a card maker draws a card, a converter converts. Write what
you want, for example "make a card that says We shipped": the app runs out of sight, and the
picture appears in the reply and in your Library. The app sees only what was asked, nothing else of
yours. To start, ask for a card maker app. Its info shows what it can do. To stop this for one app,
open the app's settings and turn off **Assistants can read shared data**.

## Every change of a project is kept

On a host, every change to a project in a server's Library is kept — one step for each reply of an
assistant or editing session of a person. Ask an assistant:

- "What changed in the store today?" — each change, who made it and which files.
- "Show what changed in cart.js" — line by line.
- "Bring cart.js back to how it was this morning" — or the whole project. Bringing it back is a change
  of its own: nothing is lost.
- "Try a new design on a branch" — a branch is a copy changed apart from the project; the live app stays
  as it is. "Merge the branch" brings its changes in, file by file and line by line, keeping what changed
  meanwhile. If both changed the same lines, the assistant says where and asks which to keep.

In the app, the project's ⋯ menu → **History** shows the same timeline: tap a change to see its lines and bring that version back, or merge a branch from its tab. A change that went wrong can be taken back on its own: tap it → **Undo this change**. What it did is undone and everything changed since stays; if a later change touched the same lines, nothing changes and the app says which files. An assistant does the same when asked: "Undo what you did to the checkout". On a branch, **See what it changes** shows what merging it would bring in; on any change, **Compare with now** shows everything changed since that version; and a file a change deleted can be brought back by itself from that change.

Deleting a project deletes its history too.

## Go online

An app, a website project, or a web page you imported (`.html`) can be on the web in a minute, at its
own address. No server and no containers: Vexyline serves its files as they are.

1. On it in the Library (or with it open): **⋯ → Go online**. The sheet looks at the files and
   offers only what fits them: a page or a website from its files, a built game as a page, a project
   with a `docker-compose.yml` with containers. A game that is not built yet says to build it first;
   files that cannot go online say so instead of offering a page. Something already online shows
   **Online — where it runs** instead.
2. Choose where, if you have more than one host (Vexyline Cloud comes first), and an **address
   name**, or leave it empty and one is made from the name: `https://NAME.vexy.online` on Vexyline
   Cloud, `https://NAME.<apps domain>` on a host of yours.
3. **Put online**. The sheet then shows the address with **Open** and **Copy link**.

What goes online is a copy. After you change the app, open the same sheet and tap **Update**. A new
address name in the field moves it there (the old one stops answering). **Take offline** removes it.

- **An app** goes as its page. Anyone with the link opens it in a browser, without an account. What
  it saves stays in that person's browser, and it cannot use your Vexyline data.
- **A project** goes from the folder that has its `index.html`: the project itself, or its `dist/`,
  `build/`, `out/` or `public/` folder (build it first). Addresses without a file (`/about`) open its
  `index.html`, so one-page apps work. Its `.env` files, keys, dependencies and `.git` never go.
- On Vexyline Cloud, every plan has **one** site of up to 10 MB; **Plus** and **Pro** have 25 of up
  to 100 MB each. A host you run yourself sets no count; it needs an apps domain
  (`VEXYLINE_APPS_DOMAIN`).

For what has to keep running (a server process, a database), the same sheet leads on: **Run it with
containers** for a project in your Library or a server's (below), and **Cloud machines** on Vexyline Cloud.

Once it is online, the entry's **⋯** says **Online — where it runs**: it opens **Vexyline Cloud**
with your machines and everything you have online there — websites and projects — each with its
address (Settings → **Machines and projects** has the same, from every host). A project you stop is
no longer shown as online. An assistant can put an app online for you too
(when you ask it).

## Host your projects

A project made anywhere — in Claude Code, in another editor, by an assistant in a workspace — can run
on your host or on Vexyline Cloud, from **your own Library** or from a server's Library. From your own
Library it runs on the host your Library syncs with, from the files the Library synced there (turn on
Library sync first; the sheet says so if its files have not synced yet).

1. **Import** the project as a workspace into your Library or a **server's** Library: a `.zip` of its folder
   (dependencies, build output, `.git` and `.env` files are left out — secrets go in the project's
   variables). To bring a newer version: on the project in the Library, **⋯ → Update from a newer
   .zip** — it lists what was added, changed and removed. A project of your own Library: import the
   newer `.zip` with the same file name into the same folder — the project is updated in place
   (files gone from the `.zip` are removed), never a second copy.
2. On the project in the Library: **⋯ → Go online → Run it with containers → Host "…"**. It needs a `docker-compose.yml`. Vexyline finds the
   service that answers the web (one called `web`, `app` or `frontend` with a port), or you say it in
   `vexyline.json`: `{ "expose": { "service": "web", "port": 3000 } }`.
3. Set its **variables** (what its `.env` held): one by one, **Paste a list** (`NAME=value` per line;
   `export`, quotes and `#` comments are understood; lines not understood are listed), or **From a
   .env file**. They are sealed on the host; only names are shown.
4. **Deploy** in the project's sheet (**Deploy again** after an update). **Show the latest lines**
   shows its log; **Stop** and **Delete** are there too. The project runs isolated: no privileged containers, no host network, no folders of
   the host, no added capabilities; only its web service is reachable, through Vexyline; memory and
   CPU are limited by the plan.

**In one of your Cloud machines** (Vexyline Cloud). On Vexyline Cloud a project runs in one of your
Cloud machines — the same machine your assistants run commands in. A new project goes into your first
machine; the sheet's **Machine** row moves it to another (with no machine yet: **New Cloud machine**). A
project that already runs in containers of its own keeps running there until you choose a machine. In
the machine, **Deploy** starts it, puts the project's files in it and starts the app, and the project's
address answers from there:

- it starts by `"start"` in `vexyline.json` (`{ "start": "node server.js" }`); else `package.json`'s
  `start` script (installed — and built, when it has a `build` script — first); else its **Dockerfile**:
  what its folder needs installed (`package.json`, `requirements.txt`), then its `CMD` — a site built
  in one stage and served by nginx in the last is built, then its output folder served; else a folder
  with `index.html` is served as a site;
- the app must listen on `$PORT` (8080), on all addresses (`0.0.0.0`); its variables are in its
  environment;
- a machine runs **one** app: the other services of a `docker-compose.yml` (a database) do not start
  there by themselves — start PostgreSQL or Redis in the machine (below), or put a database's address
  in the variables;
- it uses the machine's size; the machine is not put to sleep while it hosts a running project;
  **Show the latest lines** shows what the app wrote;
- a deploy has 30 minutes; one cut short by a restart of the host says so, and **Deploy** works again;
- **its build**: `"build"` in `vexyline.json` (`{ "build": "npm ci && npm run build", "start": "npm start" }`) runs first, with up to 25 minutes; the start then only starts. A build that fails says what it wrote;
- **a database in the machine**: PostgreSQL and Redis are installed (and Node 22, Python 3). The start command starts the ones it needs — `vexy-service postgres --port 5432 --user store --password "$DB_PASSWORD" --db store`, `vexy-service redis --port 6379` — on 127.0.0.1 only, Postgres with its password even there;
- **its data**: `$VEXY_DATA` is the project's own folder in the machine, outside its files — its databases, uploads, anything it keeps. It stays through **Deploy again** and **Stop**; **Delete** removes it;
- **inside Vexyline**: **Open in Vexyline** on its sheet adds it to your Library as an app; an agent building in a server adds it to the server's Library, for everyone there (`hosting_app`).

On a host you run yourself (no Cloud machines) a project runs in containers of its own, from its
`docker-compose.yml`, as described above.

**Its data.** A project keeps its data in the named volumes of its `docker-compose.yml` (a database's
`volumes:`). They stay through **Deploy again**, **Stop** and updates of the host; only **Delete**
removes them (the confirmation says so). Files written inside a container without a volume are lost
when it is made again. The project's sheet lists its volumes under **Data**:

- **Download data** — every volume in one `.tar.gz`, a folder per volume (`db_data/…`).
- **Bring data in** — such an archive into this project or another one (a migration, or a copy to try
  something): each folder named like one of the project's volumes replaces that volume's contents;
  other folders are skipped and listed. The project stops for it and starts again. Run the project
  once first, so its volumes exist.

A project can use only its own volumes, never another project's or the host's.

It answers at `https://NAME.<apps domain>` — on Vexyline Cloud `https://NAME.vexy.online`. NAME is
the project's **address name**: made from its name, or chosen in the sheet (**Change the address
name**: 3–40 lower-case letters, digits and dashes; some names are kept by the service). The old
name stops answering at once.

**Live connections (WebSockets)** — chats, live updates, socket.io — reach the project when you turn
them on in its sheet, or with `"websockets": true` in `vexyline.json` (read at each deploy). They are
off by default. Each project has a limit of open connections, and a connection with nothing sent
either way for 10 minutes is closed (your app's library reconnects). To use your own domain, add it to the project and create
the records it lists at your DNS provider:

- a **TXT** record `_vexyline-challenge.yourdomain.com` with the value shown (proves it is yours);
- for a subdomain (`shop.yourdomain.com`) a **CNAME** to `NAME.<apps domain>`;
- for the bare domain (`yourdomain.com`) **A / AAAA** records to the addresses shown (or an ALIAS /
  ANAME / flattened CNAME, where your DNS provider offers one).

Then **Check**. The certificate (https) is made automatically on the first visit.

**Open in Vexyline** (on a running project) adds it to your Library as an **app**: it opens inside
Vexyline like your other apps, as a web page (a site gets no access to Vexyline's own data, unlike
apps built in the Library).

On Vexyline Cloud, hosting is part of **Plus** and **Pro**, with no count of projects: while they
run, they share your plan's cloud compute with your cloud machines (see "Cloud machines" in
Servers). Each project has **Size** (processor and memory) in its sheet; a new size counts from the
next **Deploy**, and a deploy that would go over the pool says what ran out. On a host you run
yourself, it runs as many as its machine holds.

## Vexyline Cloud: your account

**Create account** (on the first screen, or in Rooms from "Connect a host or account") makes
an account on Vexyline Cloud: a handle (how people find and mention you), your name, an email (for
codes and password resets — never shown to others) and a password. **Sign in** takes your handle or
your confirmed email. **Forgot your password?** sends a code to that email. **Use another server**
signs in to a host you or your team run instead.

**Your account on vexyline.com** (Settings → tap your profile at the top → **Account settings**) opens the website already
signed in, with a one-time link that works for two minutes. There you can see your plan and credits,
buy them on the web, and buy a licence to run Vexyline on your organization's own servers.

**When a plan ends** nothing goes that day. You get an email a week before and a day before (for
a plan bought on the website; Google Play renews by itself), then **7 days of grace** when
everything keeps working. After that your account has the Free plan's limits: Cloud machines sleep
and projects stop, but their files are **kept for 60 days**; a week before that ends you get a
reminder, and only then are the Cloud machines deleted (your Library and projects' files stay). If
Google Play cannot charge your subscription, an email asks you to update the payment method.

Everything on your phone keeps working without the Cloud; signing in links it like any host, so your
rooms, servers and Library can sync.

To **delete your account**: Settings → tap your profile → **Account settings** → **Delete my account**, then your
password. Your projects and machines stop, your keys are erased, you leave every server and every
device is signed out. Signing out of a device (the app, the website or the staff panel) also takes it off your
Devices list. Servers you own must be deleted (or given away) first. Messages you wrote in
rooms with other people stay there as "Deleted account".

## Vexyline on your computer

The **desktop app** for Windows, macOS and Linux is the same app as on the web, in a window of its own,
plus what a browser tab cannot do: **GGUF models on your computer** with llama.cpp (Settings → Models on
this device — they answer as "On this device", privately and offline), downloads straight to your
Downloads folder, links in your own browser, the system's notifications, one window (opening it again
shows it). Download it from vexyline.com: Windows (.msi or .exe), macOS (.dmg — Apple silicon or Intel),
Linux (.deb, .rpm, .AppImage; on Arch Linux `yay -S vexyline-desktop-bin`). It signs in to Vexyline
Cloud or any host like the phone app.

Links that start with **vexyline://** open in the desktop app — invites, pairing, a room
(`vexyline://rooms/<id>`), a shared entry, any page (`vexyline://settings/gguf`); with the app open, the
link goes to its window. On the phone the same links open the app, and so do app.vexyline.com addresses
of rooms, the Library and shared entries once the app is installed.

**Updates:** on Windows, macOS and the AppImage the app looks for a new version by itself and offers
**Restart and update** (each update is signed; the app checks it). The .deb, .rpm and AUR package are
updated by your package manager — the app says when a version is out. **Settings → About → Check for
updates** looks now. About also links the app's **source code**: the apps are open source (AGPL-3.0).

## Vexyline on the web

Open **app.vexyline.com** in any browser and sign in with the same account: rooms, servers,
assistants, the Library, calls and voice messages work there (the browser asks for the microphone
the first time). While a Vexyline tab is open — even in the background — new messages show as the
browser's notifications, if you allow them. Files (pictures, recordings, projects) are kept in that
browser between visits, within the space the browser gives a site; clearing the site's data removes
them. Sign-in tokens stay in that site's storage. **Settings → Data and storage → Keep my data** asks
the browser not to clear them when the disk is nearly full.

Without an account, with "Try without account", Vexy still answers with Vexyline Cloud's free model.

Vexyline runs in **one tab at a time**. Open it in a second tab and that tab says so, with **Use here**:
tap it and the app moves to this tab (the other one steps aside). On the web, **Enter** starts a new line
and **Shift+Enter** (or Ctrl/⌘+Enter) sends the message. Plans and credits bought on the web app open the checkout on
vexyline.com, already signed in.

Files work as in any browser: **Download** saves through the browser, and **Share** opens the phone's share sheet (on a computer it downloads). In the Library graph, the mouse wheel zooms. Signed in to the web app? vexyline.com/account signs you in too, without the password. What the web app keeps (rooms, settings, how far each room was read) is in this browser's storage for the site; if the browser clears it, rooms on a host come back from the host. When a new version of the web app is out, a notice offers **Reload** — nothing is lost.

What needs the phone itself is not offered on the web: models on the device, on-device translation
and speech recognition, notifications while the browser is closed, fingerprint unlock and machines
on your local network.

## Help Center

**help.vexyline.com** answers from this same manual — search it in the big box — and has forms for
the rest: can't sign in, plans and payments, reporting content on Vexyline Cloud, your data, something
that doesn't work, hosting and domains. Each form gives a link to follow your request and answer;
answers also arrive by email.

**Several projects on one Cloud machine**: each gets its own port inside the machine (up to eight running at once), so each address opens its own app. In a server, every member who may see its Library sees the server's projects — who hosts each one, its address and state; only its owner deploys, stops or deletes it (it runs on their machines and plan).

## Vexyline Chess

Vexyline Chess is a whole chess app, drawn by the app itself, that comes as its own file: in the Library tap **+** → **Import from files** and pick `vexyline-chess.zip` — it comes in as an app. Importing a newer `.zip` with the same name updates it. Play online with people in one of your host's conversations (every move is checked on both sides: the right player, the next move, the same position, a legal move), against the computer at three levels, or two on one device. Open games from Lichess, Chess.com or any app (PGN), save yours, and see your record and rating. The bar beside the board shows how the game stands: Stockfish's evaluation from the Lichess cloud when it knows the position, otherwise the app's own estimate (it says which). **Analyse** asks an assistant about your game, and the assistant can draw on your board: arrows, squares, heat and short signs. Under **Look**, pick a board and a piece set. Like any app, you can change it or grow it with an assistant.
