# Troubleshooting

## An assistant says "Could not generate a response"

Long-press the reply and tap **Message info** to see the error. Common causes:

- **Key rejected (401 or 403).** The API key is wrong, expired, or lacks access. Open Settings → Providers, tap the provider, paste the key again, and tap **Send a test message**.
- **Model not found (404).** The **Model id** is misspelled or not available to your account. Tap **Fetch models** in the provider details and pick one from the list.
- **Rate limited or out of credit (429).** The provider refused because of limits or billing. Check your account on the provider's website, or wait and try again.
- **Can't reach the server.** No internet, or for a self-hosted server the phone can't reach the **Base URL**. Check that phone and computer are on the same network and the address includes the port.
- **No on-device model.** Nothing else answered and no model is loaded on the phone. Download one in Settings → **Models on this device**, or add a cloud provider.

## The test works but rooms use the device

Check **Answers with** on the assistant. **Same as the app** follows **Assistant replies** in Settings → Providers → **Routing**; that row must point to your provider.

## Vexy doesn't know something about the app

Vexy answers from this manual. If a question isn't covered, Vexy should say so rather than guess. **Message info** → **What it looked up** shows which parts of the manual Vexy was given.

## A document was attached but the assistant doesn't use it

Open the document in the **Library**. If it says the PDF needs OCR, it is a scan with no readable text, and it wasn't indexed. Password-protected PDFs and old Word (.doc) files are refused; the job in **All jobs** says why. Documents can be searched only in the room they were attached to, and not when **How much it remembers** is **No memory**.

## No notes appear

Notes need the assistant to have categories under **Remembers about you**. Notes are written by the model after each reply. If nothing can write them (no model on the phone and no provider), none appear.

## The app feels slow somewhere

Note the screen and what you did just before, and whether it is still slow after closing and reopening the app. Slowness that only appears after a long session, and goes away after a restart, points to something piling up. Developers measure it with the development build's tools: the **Perf Monitor** in the developer menu, the React DevTools profiler, and Android Studio's profiler.

## The app takes too much space

Settings → **Data and storage** shows what the app keeps — Library files, workspaces, generated speech, on-device models, the cache — as a chart. **Clear cache** frees temporary files; on-device models are usually the largest part and can be deleted in **On-device models**. On Android, **Save downloads to** sets the folder every Download goes to (make a "Vexyline" folder in Downloads). In the desktop app the files and the database (rooms, messages, the Library's index) are kept on the computer's disk, in the app's own data folder: the space left is the disk's. When the web or desktop app cannot save (the disk or the browser's storage is full), it says so, and saves as soon as there is room again; until then, what you do is kept only while the app stays open.

## Slow right after an update

After an update the app may need to remap your workspaces and the Library. It
waits until you have had the app open for a few seconds and nothing is moving,
then runs as a background job (**Updating maps** in Jobs), pausing between
workspaces so taps and scrolling stay smooth. It runs once per update.

## "Saved app state could not be read"

If the app closes unexpectedly while saving, its saved list of rooms,
Library entries and settings can come back damaged. The app then loads the
last good copy it keeps (a notice says so), or — when there is none — starts
**without overwriting** the damaged state, and says so. Your messages,
documents and files are stored separately and are not affected. Settings →
Diagnostics → **Saved app state** shows its size and what happened. A PDF
whose text came out in the wrong characters (Chinese signs for a Spanish
text) is read correctly now: import it again.

