# Photos and what assistants see

You can send a photo to an assistant and ask about it: "what is this?", "read the text on this label", "find this on Amazon".

## Send a photo

1. In a room with an assistant, tap **+** next to the message box, then **Photo** or **Camera**.
2. Pick photos or videos, one or several (up to 10 at once). They appear above the message box. Tap **×** to remove one.
3. Type what you want to know and send. You can also send photos without any text: the assistant says what it sees. A model that can see is shown one still frame of a video.

## Open and zoom a photo

Tap a photo or video in a message to open the conversation's media viewer. Swipe left or right to go through every photo and video in the conversation, both the ones you sent and the ones assistants brought. Videos play with their own controls. The ⋯ menu saves to your gallery, shares the file itself, or opens it in the Library. Pinch to zoom, drag to look around, double-tap to zoom in on a spot or back out. Long-press the photo for the message menu. To close it, swipe up from the bottom edge: the photo follows your finger, and if you let go early it springs back.

## Draw and mask

In the photo viewer, tap the pencil to draw on the photo.

- One finger draws. Pinch with two fingers to zoom in on a detail and move around; the fit button returns to the whole photo.
- The bar at the bottom has **Mask**, the colours in one line, and the brush. The last circle is your own colour: tap it, then drag along the colour and brightness bars. Tap the brush to set its size with a slider.
- The colour circles are the colours you picked last. The rainbow circle is the colour picker: drag on the square for shade and brightness, and along the bar for the hue.
- **Mask** paints the area an assistant should work on (shown in pink). Undo, clear, cancel (✕) and save (✓) are at the top.

## Assistants and your masks

Assistants can see what you drew: where the mask is, how much of the photo it covers, and the colours of your drawings. They can also look at the photo with your marks on it. A typical job:

1. "Send me 10 photos from the Trip folder" — they appear on the reply. "Send 10 more" continues where it stopped.
2. Open each photo and paint a mask over what should change.
3. "Blur the masked area — test on one first." The assistant blurs one photo and shows it; you check the strength.
4. "Good, now all of them." It does the rest, up to 200 at a time. The progress shows in Jobs.

Blur, pixelate, black out and colour fill run on the phone, inside the mask or outside it. The results are new photos next to the originals, which stay unchanged. For other work, such as removing an object, an assistant with **Commands** can copy the photos and their masks to your computer and run a script there.

## How the assistant sees it

Most models that answer can't see images, and sending a picture with every message would be slow and costly. So a model that can see looks at the photo first, with only your request, not the whole room. It writes a short description: what it is, the details and text visible on it, and what matters for your request, such as an exact search query.

The assistant then answers from that description. What was seen is kept with the photo: open the photo's info in the Library to read it. A photo that no model has looked at yet (sent alone, or when no model that can see was set up) is looked at with your next message. If it needs another detail, it asks the seeing model one specific question ("Looking again: …"). The description stays in the room, so follow-up questions still know what was in the photo.

The assistant also knows where each photo was in the conversation: the ones you sent, the ones you forwarded and the pictures it made, in order. "Make a picture of the last image" uses the newest photo sent, a forwarded one included, not an older picture it made itself. Every photo you sent or forwarded since its last answer is looked at, even one a model already described in another room.

## Which model sees

- **Seeing images** in Settings → Providers → **Routing**, if you set it;
- otherwise one of the assistant's own models that can see (such as Claude, GPT-4o, Gemini, Llama 4 or Qwen-VL);
- otherwise any provider you added that can.

If none can, the reply comes with a warning saying the photo couldn't be read. On-device models don't see photos.

## See what happened

Long-press the reply → **Message info** → **How it got here** shows the look step (which model, what it was sent, what it saw), any searches, and the answer.

## Review generated pictures

Every picture an assistant or a workflow makes starts as a **Candidate**. Open
its info to see the prompt, the model and the reference photos it was made
from, and to set its review: **Reference for next tries**, **Reviewed by me**,
**Identity approved**, **Approved for dataset** or **Rejected**. Approvals are
yours alone — an assistant can mark a picture as a reference or rejected, but a
"looks good, continue" never approves anything. When an assistant builds a
dataset manifest, only pictures you approved for the dataset go in.

When asking for a picture from several photos, you can say what each one is
for — "this one for the person, this one for the room" — and the assistant
passes those roles to the image model. They state intent; the model can still
drift, so look before you approve.

## Pictures between the Library, conversations and projects

Select photos in the Library (long-press, then tap more) and open ⋯:
- **Copy to a project…** puts the original files into the project's
  `images` folder, each caption next to its picture as a `.txt` file with the
  same name. The project remembers which Library photo each file is.
- **Export as ZIP (with captions)…** writes one ZIP — the pictures, their
  captions and a `manifest.json` with ids, review and how each was made — into
  a project, or saves it to this device.
- **Send to a conversation…** forwards them all at once.

In a project, open a picture file and tap **To Library**: a picture that came
from the Library is linked back to the same entry (no copy); a new one becomes
a Library photo, with its `.txt` caption. Assistants can do all of this too
when you ask, and a picture's review never changes on the way.

Each photo's info has a **Caption** field: what is particular to that picture.


## Searching folders

While you search the Library, the folder strip stays: with no words it is the
same as always (without the +); as you type, it shows every folder whose name
matches, at any depth. Tap one to search inside it.
