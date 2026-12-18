# Message info: how an answer was made

Every assistant reply keeps a record of how it was made. Long-press the reply and tap **Message info**.

## What it shows

- **Answered by** — the connection that answered: **On this device**, or the name of a provider you added.
- **Model** — the exact model id.
- **Took** — how long the answer took.
- **Tokens** — how much text went in and came out. Marked **estimated** when the engine doesn't report exact numbers (on-device models).
- **How much it remembers** — the memory setting used for this turn.
- **Instructions** — the full instructions the assistant was given, exactly as sent.
- **Context budget** — how the model's reading space was spent: instructions, the room, looked-up passages, summaries.
- **Room it saw** — which earlier messages were included, and which were **summarised**.
- **What it looked up** — passages from the manual, the library or attached documents that were given to the assistant.
- **Notes about you it used** — the notes that were included.

## Go to the message

When you open **Message info** outside the room, for example from a note's ⓘ, **Go to message** takes you to the room and highlights that reply.

## Translation

When a message was translated, Message info says what translated it for each language: your provider, ML Kit on this phone, the on-device model, or the built-in phrasebook — and whether it was reused from an earlier translation.

## Timeline: where the time went

**Timeline** (tap to open) shows a bar of where a reply's time went — this phone, the provider thinking, writing, and tools in between:

- **Preparing (this phone)** — gathering history, notes, facts and anything looked up; including how long it waited for background work (such as mapping or indexing) and what that work was.
- **For each call to the model**: time until it responded, time until the first words appeared, and how long the answer streamed, with the number of pieces it came in.

Underneath, a short verdict says what stood out, for example that the provider took a long time to start, or that an answer arrived all at once because streaming was buffered on the way. Your replies take priority over background work on the phone.

## How it got here

**How it got here** lists every step in order, including the ones before the answer starts: looking things up on the phone, summarising older messages, looking at a photo, each search or article read, and writing the answer.

The first line totals the turn: how many steps, how many separate model calls it took, tokens in and out across all of them, and the total time. For map tools, each step also shows the trail: the nodes it visited and the relations it followed. Each step then shows which model ran it, what it was sent (for a photo: the picture and your request only, not the room), how much came back, how long it took, and whether the result came from the cache.

## Warnings on replies

A warning triangle next to the assistant's name means the reply worked but with a caveat, written under the reply: another model answered because the first one failed, a search failed, or the model couldn't search when you asked it to. A red mark means the reply failed. **Message info** has the details.

## More than one model

When several models worked on one reply, **Models in this reply** lists them in order. For example: the model that looked at a photo, a light model that started and then handed over to a stronger one, a model that failed, and the one that wrote the answer. **Picked for** shows when a model was chosen because the task was light or heavy.

## When a provider failed

If the chosen provider failed and another connection answered, **Message info** says which provider failed and why. If nothing could answer, the reply says so, and **Message info** shows the error.

## Long rooms

To keep each request small, the assistant sees long older messages shortened to their beginning, with a note saying how to read the rest. When it needs one in full, it rereads it (you may see "Rereading an earlier message"). Long web pages and articles are also read in parts, and research results it has already used are shortened. If a provider says a request is too large, the app shortens the research and tries once more.

## Deleted sources

Message info points to messages, passages and notes; it does not keep copies. If you delete one, the record shows it as deleted instead of keeping a private copy.

## Stopped replies

A reply you stop still has its record: every step it took, tokens, the timeline,
and — if a step was running — which one was cut off. The assistant's task
remembers that step, so after **Continue** it checks what that step did before
repeating it.
