# Assistants

An assistant is a contact with its own personality, memory and knowledge. You can have as many as you like.

## Create an assistant

1. Open the **Rooms** tab.
2. Tap **+** in the row of pictures and choose **New assistant**.
3. Choose **Answers with** first: the provider that designs the assistant and later answers for it.
4. Describe what the assistant should do and tap **Create**.
5. Read the design. Every field can be edited: name, the one-line description, picture, kind, **Personality**, **Helps with**, **How it answers** (tone, length, language), **Rules for this role**, **Remembers about you**, **How much it remembers**, **First message** and **Suggested openers**.
6. Tap **Save**.

Designing runs in the background. You can leave the screen: it shows in the **Library**'s jobs dock, and tapping it when it's done opens the design again.

## Needs a look

After designing, a **Needs a look** card lists anything missing or worth checking, such as no personality, nothing it helps with, or a tutor that keeps no notes. A marker appears on each affected section. The list updates as you fill fields in.

If no model could design the assistant, it is set up from keywords in your description, and the screen says why, for example "The API key was rejected". Check every field before saving.

If no model is on this phone and a provider designed the assistant, **Answers with** is set to that provider so your first message works.

## See or edit an assistant

Tap the assistant's picture in the row at the top of **Rooms**. Then tap its name at the top of the screen to open its profile: the round buttons are **Notes** and **Message**, and **⋯** shows its actions right in the same sheet (**‹** goes back): new room, notes, **Settings**, duplicate, delete. **Settings** opens its editor, in tabs that scroll sideways: **Profile**, **Behaviour**, **Memory**, **Model**, **Permissions**. To change something in plain words, use **Change something**, describe the change, and tap **Apply change**.

Built-in assistants like Vexy cannot be edited. Their info sheet offers **Change provider and notes** (choose who answers for them and manage their notes) and **Duplicate and customise** (make your own editable copy).

## How much it remembers

**How much it remembers** decides how much of the room an assistant sees on each turn:

- **No memory** — every message starts clean.
- **This room** — remembers the thread; older parts are summarised rather than dropped.
- **Across rooms** — also looks things up in its library entries and documents attached to the room.

## Notes about you

Assistants can keep short notes about you, such as your level or your goals. See the page about notes.

## Choose the models an assistant uses: Answers with

To use a different model for one assistant, set it in that assistant's **Answers with**. It is a list of models, tried in order. The first one answers; if it fails, the second answers, and so on. Add as many as you like. It is in the assistant's settings, and on the create screen before you tap **Create**.

- Tap **Choose a model** (or **Add a fallback model**) and pick **On this device** or a provider you added.
- Tap a model card to change which model it uses: for a provider, **Choose another model** lists the models your key can use, or type an id; on the device, pick **Model in use** or a specific downloaded model.
- The arrow moves a model up the list; **×** removes it.
- An empty list means **Same as the app**: the **Assistant replies** setting in Settings → Providers.

### Pick the model per task

With two or more models in the list, **Pick the model per task** (on by default) saves tokens. Light tasks start on the lightest model: running a saved workflow, a simple command, "yes", "continue", or "send 10 more". Writing a document, editing code and long analysis start on the strongest. Other messages keep your order. If a light model finds the job harder than it looked, it hands the message to a stronger one before it has changed anything.

Each model shows its size, **Light**, **Normal** or **Strong**, worked out from its name. Tap the size to set it yourself. **Message info** shows when a model was picked for the task and when one handed over.

When a model fails and another answers, the reply shows a warning with the reason.

### Its own routing

Below the models, **Routing** sets who does each of its other jobs: **Web search**, **Seeing images**, **Image generation**, **Translation** (in its rooms), **Text to speech** (the voice that reads its replies) and **Notes and summaries** (its background work). Each row says **Default** — the app's order in Settings → Routing — or shows its own. Tap a job: **Use the default**, or **Its own order** — add providers in order; #1 does the job, and when it fails or can't be reached, #2 is tried, then #3. The arrows reorder, × removes. **Check the order** tries every step for real and shows whether it answers and how fast; a step whose last check failed is marked ⚠ in the list.

## What an assistant may use: Permissions

The editor's **Permissions** tab says what it may do and see. Opened from a server (its ⋯ → Settings), the folders are **that server's** Library folders, with **Default in new rooms** and **Take it out of the server**; opened from your own list, your folders:

- **Web** — may search Wikipedia and, if a search engine is set up, the web. See the page about web search.
- **Documents** — may write long results, like reports or scripts, to the Library.
- **Commands** — may run commands on your machines (and how often it asks first).
- **MCP servers it may use** — tools on other services.
- **Library folders it can read** — besides what it made and what comes from its conversations, everything in the folders you pick (and the folders inside them).

Web and Documents need a model that supports tools, such as Anthropic, OpenAI, Gemini or Groq.

## Files from an assistant

Ask for a file — "send me the scripts as a zip", "make it a Word document", "export the table as CSV" — and the assistant makes it and links it on its reply. The file opens in the file viewer (a zip shows what is inside, a Word file its text) with **Download** and **Share**.

Files are kept in the assistant's own workspace, **<name> — files**, which appears in the Library the first time it makes one. A linked file is not a Library entry by itself, so the Library does not fill up with every file.

## Profiles

In **Rooms**, tap an assistant's picture in the row at the top, then tap its name at the top of the screen. The profile shows how many rooms and messages you have with it, how many notes it keeps about you, what it made in the Library, which models it answers with, and what it may use. **Message** starts a new room and **Notes** opens its notes about you. The **⋯** button on the banner has the other actions: edit, duplicate, delete.

If the chosen provider can't be reached, the on-device model answers instead when one is loaded.


## Your assistants on every device

The assistants you make travel with your Library: when **Sync my Library** is on for a host (Settings → Connections → a host — **Everything**, or **Your assistants** chosen), each one goes there with its instructions, the models it uses and its picture, and appears on your other devices — also on a new device the moment you sign in. A provider key never travels: each device uses its own keys, and a model the other device does not have falls back to that device's routing. An assistant that never answers on a server travels the same way. Assistants you added from a server or from search stay that server's.

## Picture and profile

In an assistant's settings, tap its picture to change the icon and colour (the last circle picks any colour), add a **header picture** for its profile, or **Choose photo** to use a photo (it's copied into the app, so deleting it from your gallery doesn't remove it). A room's picture is an icon and colour only.

An assistant's profile has two tabs: **Profile** (who it is, how it answers, what it knows about you) and **Performance** (how many replies, how long it typically takes, how long the provider takes to start answering, tokens, models and tools it uses most). **Message** and **Notes** sit beside its picture.


## Skills (know-how)

**Settings → Skills** lists the know-how assistants read before a kind of work: the **built-in** guides (read-only — **Make my own** copies one to edit; yours wins on the same title) and **your skills** (Library entries you edit like any document). A skill can be a **branch** of another (a line `Parent: Building apps`): it shows under its parent and is read only when the work needs it — *App sound* and *App networking* are branches of *Building apps*. A server's settings have their own **Skills**, used only in that server's rooms.

## Skills (abilities)

Some abilities only make sense for some assistants, so they're **skills**: only an assistant that has a skill knows about it. When you create an assistant, the skills that fit its description are switched on for you; change them any time under **Skills** in its settings.

- **Pronunciation** — foreign words in its replies are highlighted with ♪. Tap one: a small panel shows how it's pronounced and plays it. The panel stays open (drag it anywhere, close it with ×); tap other words and it updates. If your phone has no voice for a language (Chinese, say), the panel uses your speech provider if you have one, or offers **Install a voice for this language**, which opens the phone's voice settings. A voice the phone downloads on first use may take a moment. Suggested for language teachers and tutors.
- **Vision** — an assistant can always look at a photo with a tool: one you sent (earlier in the conversation too) or one in the Library — never "I can't see it". What it saw is kept on the photo.
- **Making pictures** — with an image model routed (Settings → Routing → **Image generation**), it can make a picture; it is saved to the Library and put on its reply. It can start from **reference pictures** — a photo you just sent, or several from the Library (up to 8 with GPT image models): "make this photo look like night", "put the person from the first photo in the second".
- **Reminders** — it can schedule a notification on your phone at a time you agree on. Suggested for coaches, planners and routines. (Needs the app build that includes notifications.) For something it should check on its own again and again, use a **goal** (Room menu → Goals).

## Posting to other rooms

An assistant that is in several rooms can post to another one when you ask —
"send this summary to the Team room", with photos, documents or links. By
default it shows you a **draft** here (where it goes, the words, the
attachments) and posts only when you tap Approve. In the assistant's settings,
**Posting to other rooms it is in** can be **Never**, **Draft for me to
approve** (the default) or **Send when I say now** — then "send it now" skips
the draft. The posted message says which room it came from, and each room's
info lists every post assistants made into or out of it, with who decided.

## Machines and search engines it may use

In an assistant's **Permissions**: with **Commands** on, **Machines it may use**
limits which of your machines it can run commands on (none picked: all). With
**Web** on and more than one search engine set up, **Search engines it may use**
picks them in order — #1 is preferred, the next answers when it fails or does
not answer. You can also name one in your message ("search with NL01").

## Writing while it works

Send a message while an assistant is still working: it reads it at its next
step, and the rest of its reply continues in a **new bubble below your
message** — what it did before stays above.

