# Privacy

Vexyline is built so the phone does the work and the cloud is only used when you choose it.

## What stays on the device

Rooms, notes about you, the library, the search index and on-device models are stored on your phone.

## What leaves the device

Text is sent to a cloud provider only when you added that provider and assigned it to a job, either app-wide in **Routing** or for one assistant in **Answers with**. The request contains what the assistant needs for that turn: its instructions, the relevant part of the room, looked-up passages and notes. **Message info** shows exactly what was sent.

## Encrypted rooms (end to end)

A room can be **end-to-end encrypted** — readable only on its members' devices, on Vexyline Cloud and on a server you run yourself. Keys stay on your devices; 12 words bring them to a new one. Everything about it: [Encrypted rooms](29-encryption.md).

## API keys

Keys are kept in the device keychain, never in app data, and are sent only to the provider they belong to. Removing a provider deletes its key.

## Deleting

Deleting a note, message or library entry deletes it. Records of past answers point to what they used rather than keeping copies, so they show **deleted** instead of the content.

## Passwords & secrets

Settings → Security and privacy → **Passwords & secrets**: the app's PIN code, and
**Secrets** — tokens for services the app has no built-in provider for
(for example `CIVITAI_API_KEY`, `RUNPOD_API_KEY`). They are named like
environment variables, kept in the phone's keychain, and never shown again
after you save them. Keys for AI providers stay with their provider
(Intelligence → Providers).
