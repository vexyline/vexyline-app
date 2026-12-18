# Cloud providers and API keys

A provider is a cloud service, or your own server, that can answer for assistants. Providers are optional. You bring your own API key; Vexyline does not sell access to models.

Supported services: **OpenAI**, **Anthropic**, **Groq**, **Google Gemini**, and **Custom / self-hosted** for anything that speaks the OpenAI chat API, such as Ollama, vLLM or LM Studio.

## Add a provider

1. Open **Settings** → **Providers**.
2. Tap **Add a provider**.
3. Under **Service**, pick the service, for example **Anthropic**.
4. Paste your **API key**. You get the key from the provider's website (for Anthropic: the Console; for OpenAI: the API keys page of the platform site).
5. Tap **Fetch models** to load the models your key can use, and tap one to fill **Model id**. You can also type a model id by hand.
6. Tap **Send a test message**. A green check means the key, address and model all work.
7. Tap **Save**.

For **Custom / self-hosted**, also fill **Base URL**, for example `http://192.168.1.20:11434/v1` for Ollama on your computer. The phone must be able to reach that address.

## Vexyline Cloud models

Signed in to **Vexyline Cloud**? The app adds a provider called **Vexyline Cloud** by itself (and **Vexyline Cloud search** for web search). If you removed it, add it again: **Settings → Providers → Add an AI provider** — **Vexyline Cloud** is the first service, with nothing to type (no address, model or key): tap **Use Vexyline Cloud**. Not signed in yet? The same place offers **Sign in to Vexyline Cloud**.

It needs no key of your own: the app gets a personal models key from the Cloud and keeps it on this device. It becomes the model for replies only if you had not chosen one. Which models it offers depends on your plan:

- **Free**: **Claude Haiku** 100 times a day, then free models, with no daily limit.
- **Plus**: fast and smart models, vision and pictures, with 2,000 **Cloud credits** a month.
- **Pro**: the strongest models, with 8,000 credits a month.

Use is counted by what each reply **costs** — the words going in and out, times the model's price — not by how many messages you send: a short question to a fast model uses a fraction of a credit; a long document to the strongest model uses more. Plans (Settings → your account → Plans) shows how many credits are left this month. You can **buy more credits**: they never expire, they're used once the month's are gone, and they also open models your plan doesn't include. The model **auto** picks the best one your plan includes. Requests go from the Cloud to a third-party model provider, which never learns who you are.

**Choose the model**: Providers → **Vexyline Cloud** → **Model** lists your plan's models with their price in credits (**Chosen for you** lets the Cloud pick each time); **Pictures** picks the model that makes pictures. Models for adult content show only when **Show mature content** is at 18+. Translation and intent detection use the Cloud's **free** model when nothing else does them, so they cost no credits, and speech to text can use the Cloud's Whisper (Settings → Routing → **Speech recognition**). Used the app without an account first? Signing in swaps the free key for your account's, so your plan's models appear.

**More than one Cloud model**: in the Vexyline Cloud panel, **Add another Cloud model** makes another provider that answers with its own Cloud model — say a strong one for chat and a cheap one for translation, or a fallback — and Routing can give each job its own. They all use your one Cloud account. Models that make adult content refuse, before anything is sent or charged, any request for sexual content involving minors.

**Without an account** ("Try without account"), when you're online the app uses Vexyline Cloud's models and **web search** by itself, so Vexy answers from your first message: **Claude Haiku** 20 times a day, then the **free model**, a few dozen questions a day in all. A free account gets Haiku more times a day. Your questions go to Vexyline Cloud and its model service to be answered; nothing else leaves the device, and nothing is kept under your name (the app sends only a random id of this install). To stop it: Providers → **Vexyline Cloud (free)** → **Stop using it on this device**; the app won't add it back by itself. A free account gives more.

## Use a provider for assistant replies

Adding a provider does not switch anything by itself. Choose where it is used:

- **For every assistant:** Settings → Providers → **Routing** → **Assistant replies** → pick the provider.
- **For one assistant:** open the assistant's info, tap **Edit** (or **Change provider and notes** for Vexy), and choose the provider under **Answers with**.

An assistant's own **Answers with** choice wins over the app-wide **Assistant replies** setting.

## Web search engines

**Add a provider** also lists search engines: **Brave Search**, **Tavily** and **SearXNG**. Add one with its key (SearXNG needs your instance address instead), then choose it under **Routing** → **Web search**. Without one, assistants search Wikipedia.

## Other jobs

**Routing** also has rows for **Translation**, **Notes and summaries** (small background work like condensing old parts of a room) and **Embeddings (search)**. Each job is an order: add a second and third provider as fallbacks — the next one is tried when the one before fails. Jobs with nothing chosen run on the device; every assistant can also have its own order (its settings → Model → Routing).

**Embeddings (search)** makes knowledge search understand meaning, not only words. It needs a provider that has an **Embedding model** set in its details (for example OpenAI with `text-embedding-3-small`). Anthropic does not offer embeddings. Without an embedder, search still works by keywords.

## Speech

A provider with a speech endpoint can read replies aloud in many languages. Fill **Speech model** and **Voices** in its details and set **Routing** → **Text to speech** to it. See the page about voices and languages.

When a text is in another language than the on-device voice and you downloaded a voice for that language, the app switches to it by itself.

## Speech recognition

A provider with a transcription endpoint (OpenAI `whisper-1` or `gpt-4o-mini-transcribe`, Groq, a Whisper server on your network) can turn your voice into text. Fill **Speech recognition model** in its details and set **Routing** → **Speech to text** to it. Voice mode then uses it on every device (Vexyline Cloud's too): while you speak your words appear every few seconds (a long take is cut at its pauses), and when you stop, the provider's transcript becomes your message. The provider detects the language by itself. A voice message's **Aa** turns it into text; the globe at the text's foot translates it (tap: into your language, or the next translation; hold: another language), with the language codes shown; the translation is kept with the recording. Where the device cannot detect languages (the web), the provider chosen for translation finds the language itself. **Translate…** in a voice message's menu (shown once it has text) does the same and shows that language in the bubble. To have new voice messages turned into text by themselves, turn on **Settings → Rooms → Transcribe voice messages** (rooms that never chose follow it), or a room's own **Room settings → Voice messages → Transcribe automatically**; only messages from the last day are transcribed this way.

## Context window

**Context window** in the provider details is how much text the model can read at once, in tokens. Leave it empty to use the service's usual size. Set it for a self-hosted model so long rooms are trimmed to fit.

## Where keys are kept

Keys are stored in the device keychain. App state only records that a key exists, never the key itself. A key is sent only to the provider it was entered for. Removing a provider deletes its key from the device.

## Cost

Requests to a cloud provider are billed by that provider to your account. **Message info** on each reply shows how many tokens it used.

## Image generation and speech to text

A provider added with an image model (`gpt-image-2`, `dall-e-3`, a Flux or
Stable Diffusion model…) or a transcription model (`gpt-4o-transcribe`,
`whisper-1`…) as its model — or with the **Image model** / **Speech
recognition model** field filled — can be chosen in **Settings → Routing**
for **Image generation** or **Speech to text**. Any service that speaks the
OpenAI format works the same way (a local server, or a bridge in front of
something like ComfyUI). A provider set up with only such a model is not
offered for chat.
