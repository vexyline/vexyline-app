# Voices and languages

When a message is read aloud, the app works out its language itself, sentence by sentence, and reads each part with a voice for that language.

## Pauses and formatting

Line breaks and paragraphs are read as pauses: a short one between sentences, a longer one at the end of a line, longer still between paragraphs. So a script written one line per speaker is read with a pause between speakers.

Formatting symbols, links and code are left out when reading aloud. To have text read exactly as written instead, turn on **Read text exactly as written** in Settings → Models on this device → Voices.

## One on-device voice, one language

An on-device voice speaks one language: an English voice reads English, a Spanish voice reads Spanish. Choose it in Settings → **Models on this device** → **Voices** (filter by language with the chips). A voice uses that language's speech model, about 329 MB, shared by every voice of the language.

## Text in several languages

If a message mixes languages, for example a Spanish story with an English quote, each part goes to a voice that speaks it:

- the on-device voice, for its own language;
- a **speech provider**, for the others, if you set one up (below);
- otherwise that part is skipped, and the audio bar says which language had no voice. The app never reads text with a voice of another language.

If nothing can read the message at all, the bar says so and what to do.

## Speech providers

A speech provider reads many languages from one connection. Any service with an OpenAI-compatible speech endpoint works: OpenAI, or a speech server on your own network such as Kokoro-FastAPI.

1. Settings → **Providers** → open a provider, or **Add a provider** (for a server on your network: **Custom / self-hosted** with its address).
2. Fill **Speech model**, for example `gpt-4o-mini-tts` for OpenAI or `kokoro` for a Kokoro server.
3. Fill **Voices**: one voice for all languages (`alloy`), or one per language: `en=af_heart, es=ef_dora, *=af_heart`. `*` is used for any other language.
4. Save, then set **Routing** → **Text to speech** to that provider.

With a per-language list, only the listed languages (or `*`) are read by the provider.
