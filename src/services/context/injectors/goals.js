/**
 * GOALS FROM THE CONVERSATION (round 74). "Every morning check the orders and tell me which are late",
 * "keep an eye on the price of X", "remind yourself to…": the assistant can set a GOAL for itself in
 * this room — it then checks on its own on the room's host, decides each time whether to act, and
 * reports here (features/goals, server goals.rs). It says what it set and where to change or stop it
 * (Room menu → Goals); limits are the person's: how often, how much a day.
 */
import { appGetState } from '../../appState';
import { Platform } from 'react-native';
import { hostOf, listGoals, saveGoal, deleteGoal, scheduleText, timeNote } from '../../../features/goals/goals';
import { remindHere, whenOf } from '../../notify/reminders';
import { saveDeviceGoal, listDeviceGoals, deleteDeviceGoal } from '../../goals/deviceGoals';
import { parseRails } from '../../../features/goals/rails';
import { serverText } from '../../server/protocol';
import { t as tx } from '../../../i18n';

// Round 123: a goal's sources and rules, as the tools take them → the goal's `rails` (or null).
const railsArgs = (a) => (Array.isArray(a.sources) || Array.isArray(a.allow_domains) || Array.isArray(a.allow_tools) || a.dry_run === true
  ? { sources: a.sources || [], domains: a.allow_domains || [], tools: Array.isArray(a.allow_tools) ? a.allow_tools : undefined, dryRun: a.dry_run === true } : null);

const roomOf = (ctx) => (appGetState().rooms?.rooms || []).find(r => r.id === ctx.roomId) || null;

/** Can this assistant's goals run on the room's host? (a server's room, or it answers on the host) */
const hostRuns = (ctx) => { const room = roomOf(ctx); return !!hostOf(room) && !room?.e2e && (!!room?.serverId || !!room?.sync?.serverId || ctx.assistant?.answersOn === 'host'); };

export default {
  id: 'goals',
  // Round 120: reminders work everywhere (on this device when the room is on no host); goals need a host.
  applies: (ctx) => !!ctx.assistant?.id,
  system: (ctx) => (ctx.toolsOffered
    ? `Goals: when the person wants something done REPEATEDLY or WATCHED over time ("every morning…", "keep an eye on…", "until X, check…", "let me know when…"), offer to set a goal with set_goal — you then check on your own, on the schedule, and act or stay quiet each time. Say plainly what you set (how often, the daily limits) and that they change or stop it in Room menu → Goals. Choose the least frequent schedule that does the job; a few checks a day is usually enough. For something to be said at a time ("remind me at 9", "in a minute tell me…", "tomorrow tell me…") use remind — no checks, no tokens. To CHANGE a goal, call list_goals for its id and set_goal again with that id (never a second goal beside it); delete_goal removes one. To watch a page or a price, give set_goal a watch: the host looks without you and wakes you only when it becomes true. ${timeNote()}`
    : null),
  tools: (ctx) => [
    {
      name: 'remind',
      brief: 'Remind the person at a time (once or repeating) — no tokens.',
      description: 'Remind the person at a time: the text arrives as a notification (and, when the room is on a host, as your message in the room). Once, or repeating. No checking, no tokens.',
      parameters: {
        type: 'object',
        properties: {
          text: { type: 'string', description: 'What the reminder says, written to them' },
          at: { type: 'string', description: `When, an ISO time with the person's offset. ${timeNote()}` },
          in_minutes: { type: 'integer', description: 'Or: in this many minutes' },
          repeat: { type: 'string', description: 'Optional: "daily:HH:MM" or "weekly:mon,thu@HH:MM" (local time)' },
          alarm: { type: 'boolean', description: 'Optional: RING like a call at that time (an alarm: "wake me at 7", "call me at…") instead of a quiet notification' },
        },
        required: ['text'],
      },
      activity: () => tx('steps.settingReminder', 'Setting a reminder'),
      async run(args) {
        const text = String(args.text || '').trim();
        if (!text) return 'Not set: say what to remind.';
        if (hostRuns(ctx)) {
          const h = hostOf(roomOf(ctx));
          const schedule = args.repeat || (args.at ? `at:${args.at}` : args.in_minutes ? `at:${new Date(Date.now() + Number(args.in_minutes) * 60000).toISOString()}` : '');
          if (!schedule) return 'Not set: say when (at, in_minutes or repeat).';
          try {
            const r = await saveGoal(h, { assistant: ctx.assistant.id, instruction: `Reminder: ${text}`, title: text.slice(0, 60), schedule, action: args.alarm === true ? 'alarm' : 'notify', text, runsPerDay: 24 });
            return `Reminder set on the host — ${scheduleText(r?.goal?.schedule, tx)}. It reaches every device and this room. Tell the person, and that Room menu → Goals changes or removes it.`;
          } catch (e) { return `Not set: ${serverText(e)}`; }
        }
        // On this device (round 122): the text comes as your message in this room at that moment while
        // Vexyline is open, and as a notification when this device can show one (also with the app
        // closed, on a phone). Notifications off no longer means no reminder.
        const once = args.repeat ? null : whenOf({ at: args.at, in_minutes: args.in_minutes });
        if (!args.repeat && !once) return 'Not set: say when — a time still to come (at or in_minutes).';
        let notified = false;
        let why = '';
        if (!(Platform.OS === 'web' && args.repeat)) {
          try { await remindHere({ text, at: args.at, in_minutes: args.in_minutes, repeat: args.repeat, roomId: ctx.roomId, title: ctx.assistant?.name || null, alarm: args.alarm === true }); notified = true; } catch (e) { why = String(e?.message || e); }
        }
        if (!ctx.roomId) return notified ? 'Reminder set: a notification on this device.' : `Not set: ${why}`;
        try {
          const g = await saveDeviceGoal({ roomId: ctx.roomId, assistantId: ctx.assistant.id, title: text.slice(0, 60), instruction: `Reminder: ${text}`, text, action: args.alarm === true ? 'alarm' : 'notify', notified,
            schedule: args.repeat || `at:${once.toISOString()}` });
          return `Reminder set on this device — ${scheduleText(g.schedule, tx)} (id ${g.id}). It comes as your message in this room${notified ? ' and as a notification' : ` while Vexyline is open (no notification: ${why || 'this device cannot show them'})`}. Tell the person.`;
        } catch (e) { return notified ? 'Reminder set: a notification on this device.' : `Not set: ${e?.message || e}`; }
      },
    },
    // Round 121 (phase 8): no host, or an encrypted room — a goal on THIS device (runs while the app is open).
    // Round 122: it can be changed (id, or the same title), listed and removed; one time "in N minutes";
    // a schedule it does not know is refused (it was read as "every 4 hours").
    ...(!(hostOf(roomOf(ctx)) && !roomOf(ctx)?.e2e) && ctx.roomId ? [{
      name: 'set_goal',
      brief: 'Set or change a goal you check on your own, on this device.',
      description: 'Set a goal for yourself in this room, or change one (give its id from list_goals), kept and run on THIS device (this room is encrypted or on no host): you check it on its schedule while Vexyline is open here (a check missed while closed runs when it opens), act with your tools and report, or answer just "—" when nothing needs doing. For something only said at a time use remind instead.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'To change a goal: its id (list_goals)' },
          instruction: { type: 'string', description: 'What to keep an eye on and what to do, in the person\'s words' },
          title: { type: 'string', description: 'A short name (the same name changes that goal)' },
          schedule: { type: 'string', description: `"every:<minutes>" (at least 15), "daily:HH:MM", "weekly:mon,thu@HH:MM" or "at:<ISO time with offset>" (once). ${timeNote()}` },
          in_minutes: { type: 'integer', description: 'Or, once: in this many minutes' },
          sources: { type: 'array', items: { type: 'string' }, description: 'Optional: up to 5 feeds (RSS/Atom, JSON lists) or pages it follows — each check gets their NEW items or changed text as data. For "follow…", "from these sources"' },
          allow_domains: { type: 'array', items: { type: 'string' }, description: 'Optional: the only sites its checks may reach (and subdomains; the sources\' sites always). Set it to the sources\' sites for a goal built from sources unless they want the open web' },
          allow_tools: { type: 'array', items: { type: 'string' }, description: 'Optional: the only tools its checks may use (names); omit for all of yours' },
          dry_run: { type: 'boolean', description: 'Optional: try it safely — nothing that changes anything is done; each check says what it WOULD do. Suggest it for goals that act until they trust it' },
        },
      },
      activity: () => tx('steps.settingGoal', 'Setting a goal'),
      async run(args) {
        try {
          const schedule = args.in_minutes ? `at:${new Date(Date.now() + Number(args.in_minutes) * 60000).toISOString()}` : args.schedule ? String(args.schedule) : undefined;
          if (!args.id && !schedule) return 'Not set: say when (schedule or in_minutes).';
          if (!args.id && !String(args.instruction || '').trim()) return 'Not set: say what to do (instruction).';
          const g = await saveDeviceGoal({ roomId: ctx.roomId, assistantId: ctx.assistant.id,
            ...(args.id ? { id: String(args.id) } : {}),
            ...(args.instruction ? { instruction: String(args.instruction) } : {}),
            ...(args.title ? { title: String(args.title) } : {}),
            ...(schedule ? { schedule } : {}),
            ...(railsArgs(args) ? { rails: parseRails(railsArgs(args), u => /^https?:\/\//.test(u)) } : {}) });
          const next = g.nextRunAt ? new Date(g.nextRunAt).toLocaleString() : 'not scheduled';
          return `Goal "${g.title}" (id ${g.id}) saved on this device — ${scheduleText(g.schedule, tx)}; next check ${next} local time. Instruction: ${g.instruction}. It runs while Vexyline is open here; tell the person, and that Room menu → Goals changes or removes it.`;
        } catch (e) { return `Not set: ${e?.message || e}`; }
      },
    }, {
      name: 'list_goals',
      brief: 'The goals and reminders set in this room, with their ids.',
      description: 'The goals and reminders on this device for this room: id, what, when, on or done, the last checks.',
      parameters: { type: 'object', properties: {} },
      activity: () => tx('steps.listingGoals', 'Looking at the goals'),
      async run() {
        const list = await listDeviceGoals(ctx.roomId);
        return list.map(g => `${g.id} — "${g.title}" (${g.action === 'notify' ? 'reminder, ' : g.action === 'alarm' ? 'alarm, ' : ''}${g.rails?.dryRun ? 'dry run, ' : ''}${g.state}) ${scheduleText(g.schedule, tx)}${g.nextRunAt ? `, next ${new Date(g.nextRunAt).toLocaleString()}` : ''}: ${String(g.instruction).slice(0, 200)}`).join('\n') || 'No goals here yet.';
      },
    }, {
      name: 'delete_goal',
      brief: 'Remove a goal or reminder of this room.',
      description: 'Remove a goal or reminder of this room on this device, by its id (list_goals). Only when the person asked.',
      parameters: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      activity: () => tx('steps.settingGoal', 'Setting a goal'),
      async run(args) {
        const list = await listDeviceGoals(ctx.roomId);
        if (!list.some(g => g.id === args.id)) return `No goal ${args.id} in this room.`;
        await deleteDeviceGoal(String(args.id));
        return 'Removed.';
      },
    }] : []),
    // Goals need the room's host (they run there).
    // …and never in an encrypted room: the host cannot read it (round 120).
    ...(hostOf(roomOf(ctx)) && !roomOf(ctx)?.e2e ? [
    {
      name: 'set_goal',
      brief: 'Set a goal you then check on your own, on a schedule.',
      description: 'Set a goal for yourself in this room: you check it on your own on its schedule (also while the person\'s phone sleeps), act with your tools when something needs doing and report here, or stay silent. Only when the person asked for something repeated or watched over time.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'To change a goal: its id (list_goals) — the rest you give replaces what it had' },
          instruction: { type: 'string', description: 'What to keep an eye on and what to do, in the person\'s own words where possible' },
          title: { type: 'string', description: 'A short name' },
          schedule: { type: 'string', description: `"every:<minutes>" (e.g. every:240), "daily:HH:MM" or "weekly:mon,thu@HH:MM" in the person's local time, "at:<ISO time with offset>" (once), or "event". ${timeNote()}` },
          until: { type: 'string', description: 'Optional end, an ISO time with offset' },
          watch: {
            type: 'object',
            description: 'Optional: what the host checks WITHOUT you before waking you (no tokens while nothing changes)',
            properties: {
              url: { type: 'string', description: 'A public page or JSON API' },
              pick: { type: 'string', description: '"" the page\'s text, "/a/0/price" a JSON pointer, or "after:Price" the first number after a label' },
              when: { type: 'string', description: 'changed | above:<n> | below:<n> | contains:<text> | missing:<text> | new (new items in an RSS/Atom feed, or a JSON list at pick)' },
            },
            required: ['url'],
          },
          notify_only: { type: 'string', description: 'Optional: instead of waking you, send this text when it fires ({{value}} = the watched value)' },
          call_url: { type: 'string', description: 'Optional: instead of waking you, POST what fired as JSON to this address of theirs (a webhook: Zapier, n8n, Home Assistant, their app)' },
          then_goal: { type: 'string', description: 'Optional: the id of another of their goals (list_goals) to start after this one acted' },
          mission: { type: 'boolean', description: 'Optional: a MISSION — bigger work done step by step with a plan; it keeps going by itself until done, within its daily limits' },
          sources: { type: 'array', items: { type: 'string' }, description: 'Optional: up to 5 feeds (RSS/Atom, JSON lists) or pages it follows — each check gets their NEW items or changed text as data. For "follow…", "from these sources"' },
          allow_domains: { type: 'array', items: { type: 'string' }, description: 'Optional: the only sites its checks may reach (and subdomains; the sources\' sites always). Set it to the sources\' sites for a goal built from sources unless they want the open web' },
          allow_tools: { type: 'array', items: { type: 'string' }, description: 'Optional: the only tools its checks may use (names); omit for all of yours' },
          dry_run: { type: 'boolean', description: 'Optional: try it safely — nothing that changes anything is done; each check says what it WOULD do. Suggest it for goals that act until they trust it' },
          runs_per_day: { type: 'integer', description: 'At most this many checks a day (default 6)' },
        },
        required: ['instruction', 'schedule'],
      },
      activity: () => tx('steps.settingGoal', 'Setting a goal'),
      async run(args) {
        const h = hostOf(roomOf(ctx));
        if (!h) return 'Not set: this room is on no host (goals run there). Ask the person to keep it in sync with a host.';
        const room = roomOf(ctx);
        if (!room?.serverId && !room?.sync?.serverId && ctx.assistant.answersOn !== 'host') return 'Not set: you answer on the person\'s phone, and goals run on the host. Ask them to turn on "Answers on the host" in your settings (Connect), then set it again.';
        try {
          // Round 122: a change keeps what it does not name (the host replaces the whole goal).
          const prev = args.id ? (await listGoals(h))?.goals?.find(x => x.id === args.id) : null;
          if (args.id && !prev) return `Not set: no goal ${args.id} in this room (list_goals).`;
          const r = await saveGoal(h, { ...(prev ? { id: prev.id, runsPerDay: prev.runsPerDay, tokensPerDay: prev.tokensPerDay } : {}), assistant: ctx.assistant.id,
            instruction: String(args.instruction || prev?.instruction || ''), title: args.title || prev?.title || '', schedule: String(args.schedule || prev?.schedule || ''),
            ...(args.runs_per_day ? { runsPerDay: Number(args.runs_per_day) } : {}),
            ...(args.until ? { until: String(args.until) } : {}),
            ...(args.watch?.url ? { watch: { url: String(args.watch.url), pick: String(args.watch.pick || ''), when: String(args.watch.when || 'changed') } } : {}),
            ...(args.notify_only ? { action: 'notify', text: String(args.notify_only) } : {}),
            ...(args.call_url ? { action: 'call', callUrl: String(args.call_url) } : {}),
            ...(args.then_goal ? { thenGoal: String(args.then_goal) } : {}),
            ...(args.mission === true ? { mission: true } : {}),
            ...(railsArgs(args) ? { rails: railsArgs(args) } : {}) });
          const g = r?.goal;
          return `Goal set: "${g?.title}" (id ${g?.id}) — ${scheduleText(g?.schedule, tx)}, at most ${g?.runsPerDay} checks and ${g?.tokensPerDay} tokens a day; next check ${g?.nextRunAt || 'soon'}. Tell the person, and that Room menu → Goals changes or stops it.`;
        } catch (e) { return `Not set: ${serverText(e)}`; }
      },
    },
    {
      name: 'list_goals',
      brief: 'The goals set in this room.',
      description: 'The goals in this room: what, how often, on or paused, today\'s checks.',
      parameters: { type: 'object', properties: {} },
      activity: () => tx('steps.listingGoals', 'Looking at the goals'),
      async run() {
        const h = hostOf(roomOf(ctx));
        if (!h) return 'This room is on no host: it has no goals.';
        try {
          const r = await listGoals(h);
          return (r?.goals || []).map(g => `${g.id} — "${g.title}" (${g.state}) ${scheduleText(g.schedule, tx)}${g.nextRunAt ? `, next ${new Date(g.nextRunAt).toLocaleString()}` : ''}; today ${g.today?.runs || 0}/${g.runsPerDay} checks: ${g.instruction.slice(0, 200)}`).join('\n') || 'No goals here yet.';
        } catch (e) { return serverText(e); }
      },
    },
    {
      name: 'delete_goal',
      brief: 'Remove a goal or reminder of this room.',
      description: 'Remove a goal or reminder of this room, by its id (list_goals). Only when the person asked.',
      parameters: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      activity: () => tx('steps.settingGoal', 'Setting a goal'),
      async run(args) {
        const h = hostOf(roomOf(ctx));
        try {
          const r = await listGoals(h);
          if (!(r?.goals || []).some(g => g.id === args.id)) return `No goal ${args.id} in this room.`;
          await deleteGoal(h, String(args.id));
          return 'Removed.';
        } catch (e) { return `Not removed: ${serverText(e)}`; }
      },
    },
    ] : []),
  ],
};
