# Encrypted rooms

An **end-to-end encrypted** room can be read only on the devices of the people in it. Its messages, photos, files and voice messages are locked on your device before they leave it. The host keeps them as noise, on Vexyline Cloud and on a server you run yourself alike. Nobody who runs the host can read them, Vexyline included.

```figure:flow
phone | Your phone | The contract is signed — see you at nine.
host | The host | 9fQxL2vT+aB0kz7WcR1nHq3sYp8uE5mJ4dGt6oVyXi
phone | Their phone | The contract is signed — see you at nine.
```

## Your keys are your key sets

Your encrypted rooms open with the same **12 words** as your wallets — your **key sets**, in Settings → Privacy and security → **Encryption**. There is nothing else to set up:

```figure:steps
key | A key set makes your keys | On your device, from its 12 words: an X25519 key and an ML-KEM-768 key (post-quantum). The host gets only the public halves.
lock | Your first encrypted room uses Main | If you have no key set yet, Main is made then — its 12 words are under Key sets, to write down.
words | Every key set opens its rooms | On every host, by itself — nothing to type again.
```

Making the keys takes a second the first time on purpose: that slowness is what makes guessing words hopeless.

## Make an encrypted room

New room → choose a host (or open a server) → turn on **End-to-end encrypted**. You decide when the room is made; you cannot change it later.

- **A room of your own**: its name is encrypted too. Share it with Room menu → **Room code**.
- **A room in a server**: its members are everyone who may see the room. Its name stays visible in the server, like the other room names; messages and files are encrypted.

An encrypted room shows a small **lock** beside its name in the list.

With several key sets, pick the one it uses under **Keys from** (Main unless you pick another).

## Another device

On a new phone or in the web app, sign in, then bring in your 12 words under **Key sets** → **Bring in 12 words**. Your encrypted rooms on every host open by themselves. Each host's part of the Encryption page says which key set opens its rooms; if they use words that are no key set on the device, it says so and offers **Bring in 12 words**.

## Lost the words?

If no device has the words a host's rooms use, choose **Start over with new keys** there: your main key set becomes their keys.

```figure:cards
users | Rooms with other people come back | As soon as one of them opens the room, their device gives your new keys every room key since you joined.
lock | A room only you were in stays locked | Nobody else holds its key, so it cannot be opened again.
phone | Your other devices need the key set | Bring in Main's 12 words there once.
```

## When someone leaves

When someone who could read the room leaves it, or is removed from the server, the next message waits until a member's device has made a **new room key** for those who remain. It happens by itself. Whoever left keeps what they could read before, and never gets the new key.

## What changes inside an encrypted room

Nothing written or spoken in the room goes to a provider:

- translation and speech to text run only on the device;
- calls have no captions;
- assistants answer only with a model on the device; others say so instead;
- a spirit you ask sees only your question, not the conversation;
- notifications say only "New encrypted message".

## Documents and Library entries

An entry you send in an encrypted room (a document, a note, a picture or a file from your Library) goes whole and is sealed like a photo. Its key travels inside the encrypted message. The others see its title and first lines, and a tap opens it in their Library. Projects and apps go as their text only.

Entries that come from an encrypted room stay on the device: written there by an assistant, pasted there, or opened from a message. Library sync never sends them to a host, and the room does not offer a server's Library. A share link is the one way to put a readable copy on a host, and the link panel says so.

## What the host still sees

The host cannot read the messages, the files, or the name of a room of your own. It does see who is in the room, when messages are sent and how large messages and files are. Calls are encrypted between the devices by WebRTC; their keys are agreed through the host and are not yet checked against the safety codes. On your devices, opened messages and files are kept like any others, so lock the app (App lock) if others use your phone.

## Safety code

**Your safety code** (Settings → Encryption) is a short code made from your public keys. In an encrypted room, **⋯ → Safety codes** lists each member's code as YOUR device holds their keys — the keys it seals the room's key for. Ask the person to read their own code to you, in person or on a call: the same digits mean those are their real keys and nobody, the host included, swapped them on the way. Different digits: their keys were replaced (or they made new ones) — don't share secrets there until you know why.

## Key sets

Settings → Privacy and security → Encryption starts with **Your key sets — rooms and wallets**: sets of 12 words kept on this phone. Each says what it is for: **Rooms and wallets** (Main — new rooms and the wallet), rooms, wallets, or only the rooms made with it. **New key set** makes 12 new words (shown once; you can see them again after your PIN or fingerprint), and **Bring in 12 words** adds words from another wallet. Tap a set to show its words, **Use for rooms and wallets**, **Rename** or **Remove from this phone**. **Use for rooms and wallets** switches the wallet to that set and moves your encrypted rooms on each host to keys made from its words — every room key this device can read moves first; the old words stop opening your rooms, and your other devices need the new words once. Every key set opens its own rooms by itself; in New room, **Keys from** picks the set a new encrypted room uses. Below, each host's **Encrypted rooms** say which key sets open them on this device (when none does: **Bring in 12 words**).

## The technical part

```figure:cards
key | X25519 + ML-KEM-768 | A room key reaches each member wrapped with both. It stays safe while either one holds, including against future quantum computers.
shield | XChaCha20-Poly1305 | Every message and file is sealed with it. A changed byte is refused.
words | scrypt | It turns your 12 words into the key that locks your keys (N = 2^15, r = 8, p = 1).
```

The keys use the audited noble libraries. The phrase uses the BIP-39 English word list: 128 random bits plus a check. In the web app the keys are kept in that browser's storage, not a phone's keychain.
