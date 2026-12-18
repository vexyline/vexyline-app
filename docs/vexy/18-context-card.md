# What the assistant remembers (context card)

Before an assistant reaches for more background — merging what it knows, carrying context from other rooms, or going through your Library — it shows you a **context card** first.

## What the card shows

- **Topic** — what it thinks this is about.
- **What I remember** — the strongest facts it holds, with how sure it is.
- **Library entries it would draw on** — by name. If many match, it says how many.
- **Unsure** — facts it is not confident about, with how old they are.
- **Conflicting** — a fact claimed two different ways.

The card is only visible to you, and it is deliberately small so that showing it doesn't crowd out the room it is meant to help. It is built on your phone: no request to a provider.

You can also just ask: "what do you remember about me?"

## Facts

Facts are short key-and-value notes with a confidence: which languages you speak, what you are working on, how you like answers. They are separate from an assistant's own written notes and can be shared between your assistants, so you don't repeat yourself to each one.

A fact repeated by another assistant becomes confirmed. A more certain statement replaces a weaker one. A contradiction is marked as conflicting. Facts with a shelf life expire on their own.

## Saving facts from a Library entry

An entry that IS structured context — lines like `languages.spoken=en,ru,zh|conf:1.0`, or one tagged as a schema, context, config or facts document — can be turned into facts. That happens on import, and you can also ask: "save these facts into context." Ordinary prose is never turned into facts.
