/**
 * Posting to OTHER rooms (round 55) — list_my_rooms, post_to_room. See features/rooms/roomPosts.js
 * for the rules: never without the person (a draft card here, or "trusted" + asked to send now),
 * every post logged.
 */
import { t as tx } from '../../../i18n';
import { appGetState, appDispatchAction } from '../../appState';
import { requestApproval } from '../../approvals';
import { logRoomPost } from '../../../store/slices/roomsSlice';
import { patchArtifact } from '../../../store/slices/notebookSlice';
import { canAccess } from '../../../features/notebook/access';
import { roomsOfAssistant, resolveRoom, composePost, deliverPost, postingOf, newPostId } from '../../../features/rooms/roomPosts';

const rooms = () => appGetState().rooms?.rooms || [];

export default {
  id: 'roomPosts',
  applies: (ctx) => !!ctx.assistant?.id && postingOf(ctx.assistant) !== 'off',
  system: (ctx) => (ctx.toolsOffered
    ? `You can post to OTHER rooms you are in (list_my_rooms, post_to_room) — only when the person asks. ${postingOf(ctx.assistant) === 'trusted' ? 'send_now: true sends at once ONLY when they said to send it now; otherwise it is a draft they approve.' : 'Every post is a draft the person approves here before it is sent.'} Never claim it was sent until the tool says so.`
    : null),
  tools: (ctx) => [
    {
      name: 'list_my_rooms',
      brief: 'The other rooms you are in (to post to).',
      description: 'The other rooms you are a member of: id, name.',
      parameters: { type: 'object', properties: {} },
      activity: () => tx('steps.listRooms', 'Looking at my rooms'),
      async run() {
        const list = roomsOfAssistant(ctx.assistant.id, rooms(), ctx.roomId);
        return list.length ? list.map(r => `${r.id} · ${r.title || 'Conversation'}`).join('\n') : 'You are in no other room.';
      },
    },
    {
      name: 'post_to_room',
      brief: 'Post a message (text, Library entries, links) to another room you are in — a draft the person approves.',
      description: 'Post to another room you are a member of, when the person asked you to. room: its id or name (list_my_rooms). text: the message. entries: Library entry ids to carry (photos, documents) — only ones you can see. links: URLs. send_now: true only if the person said to send without showing a draft (works only if they allowed it in your settings). Otherwise the person sees a draft here and approves or declines it.',
      parameters: {
        type: 'object',
        properties: {
          room: { type: 'string' }, text: { type: 'string' },
          entries: { type: 'array', items: { type: 'string' } }, links: { type: 'array', items: { type: 'string' } },
          send_now: { type: 'boolean' },
        },
        required: ['room', 'text'],
      },
      activity: (a) => tx('steps.postToRoom', 'Posting to {{room}}', { room: String(a?.room || '').slice(0, 40) }),
      async run(args, turn) {
        const mine = roomsOfAssistant(ctx.assistant.id, rooms(), ctx.roomId);
        const r = resolveRoom(args.room, mine);
        if (r.error) return r.error;
        const to = r.room;
        const from = rooms().find(x => x.id === ctx.roomId) || { id: ctx.roomId, title: null };
        const arts = appGetState().notebook?.artifacts || [];
        const ids = Array.isArray(args.entries) ? args.entries : [];
        const entries = ids.map(id => arts.find(a => a.id === id)).filter(a => a && canAccess(a, { assistantId: ctx.assistant.id, roomId: ctx.roomId }));
        const missing = ids.filter(id => !entries.some(a => a.id === id));
        if (missing.length) return `ENTRY_NOT_VISIBLE: ${missing.join(', ')} — not entries you can see. Nothing was posted.`;
        if (!String(args.text || '').trim() && !entries.length) return 'Nothing to post (no text, no entries).';
        const links = (Array.isArray(args.links) ? args.links : []).filter(u => /^https?:\/\//i.test(String(u))).slice(0, 10);
        const postId = newPostId();
        const record = {
          id: postId, at: new Date().toISOString(), fromRoomId: from.id, fromTitle: from.title || null, toRoomId: to.id, toTitle: to.title || null,
          assistantId: ctx.assistant.id, assistantName: ctx.assistant.name || null,
          text: String(args.text || '').slice(0, 2000), entryIds: entries.map(a => a.id), links,
        };
        const post = composePost({ postId, from, to, assistant: ctx.assistant, text: args.text, entries, links });
        const deps = { dispatch: appDispatchAction, logRoomPost, patchArtifact };
        const now = args.send_now === true && postingOf(ctx.assistant) === 'trusted';
        if (now) {
          deliverPost({ post, record: { ...record, mode: 'now', decidedBy: 'settings: trusted + asked to send now' }, entries, to, deps });
          return `Sent to ${to.title || to.id} (post ${postId}).`;
        }
        appDispatchAction(logRoomPost({ ...record, mode: 'draft', status: 'pending' }));
        const ok = await requestApproval({
          roomId: ctx.roomId, assistant: ctx.assistant, signal: turn?.signal,
          // A post draft (round 56): the card's head says where; the box holds only the message.
          kind: 'post',
          title: tx('rooms.post.to', 'To «{{room}}»', { room: to.title || 'Conversation' }),
          detail: [String(args.text || '').trim(), ...links].filter(Boolean).join('\n'),
          meta: { toRoomId: to.id, entries: entries.map(a => a.title || a.id) },
        });
        if (!ok) {
          appDispatchAction(logRoomPost({ id: postId, status: turn?.signal?.aborted ? 'cancelled' : 'declined', decidedAt: new Date().toISOString(), decidedBy: 'you' }));
          return `Not sent: the person did not approve the post to ${to.title || to.id}. Do not post it another way.`;
        }
        deliverPost({ post, record: { ...record, mode: 'draft', decidedBy: 'you', decidedAt: new Date().toISOString() }, entries, to, deps });
        return `Approved and sent to ${to.title || to.id} (post ${postId}).`;
      },
    },
  ],
};
