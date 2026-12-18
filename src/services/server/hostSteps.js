/**
 * A HOST REPLY'S STEPS, IN THIS APP'S WORDS (round 43 A1). The host sends
 * what each step was — its tool, a short argument, its state — and what the
 * assistant said between steps; the words are the app's (translated here,
 * not on the host). The same shape the phone's own steps have (StepsRow):
 * { kind, label, status } and { kind: 'note', label }.
 */
import { t as tx, currentLocale } from '../../i18n';
import { pluralPick } from '../../i18n/plural';

/** "Searching · 3 times" in the language's own plural form (round 125). */
const timesLine = (label, n) => pluralPick(n, currentLocale(), {
  two: tx('room.hostStep.two', '{{label}} · {{n}} times', { label, n }), few: tx('room.hostStep.few', '{{label}} · {{n}} times', { label, n }),
  many: tx('room.hostStep.many', '{{label}} · {{n}} times', { label, n }), other: tx('room.hostStep.other', '{{label}} · {{n}} times', { label, n }),
});

const q = (a, k = 'query', n = 60) => String((a && a[k]) || '').slice(0, n);
/**
 * Round 51: the PHONE's own words for the same kind of tool (its injectors'
 * `activity`, the same translation keys) — a host reply's steps read exactly
 * like a phone reply's. `a` = the call's arguments (sent by the host), `arg` = its short form.
 */
const LABEL = {
  web_search: (arg, a) => tx('steps.searching', 'Searching: {{p1}}', { p1: q(a) || arg }),
  library_list: () => tx('steps.checkingTheNotebook', 'Checking the Library'),
  library_folders: () => tx('steps.lookingAtFolders', 'Looking at the folders'),
  library_read: () => tx('steps.readingANotebookEntry', 'Reading a Library entry'),
  library_save: (arg) => tx('room.hostStep.save', 'Saved to the Library: {{arg}}', { arg }),
  machine_run: (arg, a) => tx('steps.runningOnYourMachine', 'Running on your machine: {{p1}}', { p1: q(a, 'command', 50) || arg.slice(0, 50) }),
  machine_put: (arg, a) => tx('steps.sendingToMachine', 'Copying {{n}} image(s) to the machine', { n: (a?.entries || a?.paths || []).length || 1 }),
  machine_take: (arg, a) => tx('steps.sendingFiles', 'Bringing {{n}} file(s) to the chat', { n: (a?.paths || []).length || 1 }),
  // Round 75: the host looks at photos with the server's vision model.
  view_image: (arg, a) => tx('steps.lookingAtPhotos', 'Looking at {{n}} photo(s)', { n: (a?.references || []).length || a?.recent || 1 }),
  generate_image: (arg, a) => ((a?.references?.length || a?.recent_references)
    ? tx('steps.generatingImageFrom', 'Making a picture from {{n}} reference(s)', { n: a?.references?.length || a?.recent_references })
    : tx('steps.generatingImage', 'Making a picture')) + (a?.title ? ` · ${String(a.title).slice(0, 48)}` : ''),
  notify: () => tx('room.hostStep.notify', 'Sent a notification'),
  call_people: () => tx('room.hostStep.call', 'Called you'),
  // The phone's own words for loading a group of tools (agent.js need_tools).
  need_tools: (arg) => tx('steps.loading', 'Loading {{p1}}', { p1: arg || 'tools' }),
  // Round 59: pages and the room's gathered material on the host.
  read_page: (arg, a) => tx('room.hostStep.readPage', 'Reading {{arg}}', { arg: String(q(a, 'url') || arg).replace(/^https?:\/\/(www\.)?/, '').slice(0, 60) }),
  note_finding: () => tx('room.hostStep.noteFinding', 'Noted a finding'),
  open_material: () => tx('room.hostStep.openMaterial', 'Looking at what was gathered here'),
  // Round 57: the manual, skills and projects on the host.
  app_help: () => tx('steps.checkingTheAppManual', 'Checking the app manual'),
  use_skill: (arg, a) => tx('room.hostStep.skill', 'Reading the skill: {{arg}}', { arg: q(a, 'name') || arg }),
  workspace_list: () => tx('room.hostStep.projects', 'Looking at the projects'),
  workspace_files: () => tx('room.hostStep.projectFiles', 'Listing the project files'),
  workspace_read: (arg, a) => tx('room.hostStep.readFile', 'Reading {{arg}}', { arg: q(a, 'path') || arg }),
  workspace_search: (arg, a) => tx('room.hostStep.searchFiles', 'Searching the project: {{arg}}', { arg: q(a) || arg }),
  workspace_edit: (arg, a) => tx('room.hostStep.editFile', 'Edited {{arg}}', { arg: q(a, 'path') || arg }),
  workspace_write: (arg, a) => tx('room.hostStep.writeFile', 'Wrote {{arg}}', { arg: q(a, 'path') || arg }),
  workspace_delete: (arg, a) => tx('room.hostStep.deleteFile', 'Deleted {{arg}}', { arg: q(a, 'path') || arg }),
  workspace_create: (arg, a) => tx('room.hostStep.createProject', 'Created the project {{arg}}', { arg: q(a, 'title') || arg }),
  workflow_save: (arg, a) => tx('room.hostStep.saveWorkflow', 'Saved the workflow {{arg}}', { arg: q(a, 'title') || arg }),
  // Round 122: every host tool in the app's words — these showed as their raw names ("set_goal").
  app_manual: () => tx('steps.checkingTheAppManual', 'Checking the app manual'),
  load_tools: (arg) => tx('steps.loading', 'Loading {{p1}}', { p1: arg || 'tools' }),
  set_goal: (arg, a) => tx('room.hostStep.setGoal', 'Set a goal: {{arg}}', { arg: q(a, 'title') || arg }),
  start_goal: (arg, a) => tx('room.hostStep.setGoal', 'Set a goal: {{arg}}', { arg: q(a, 'title') || arg }),
  list_goals: () => tx('steps.listingGoals', 'Looking at the goals'),
  goal_status: () => tx('steps.listingGoals', 'Looking at the goals'),
  pause_goal: () => tx('room.hostStep.pauseGoal', 'Paused a goal'),
  finish_goal: () => tx('room.hostStep.finishGoal', 'Finished the goal'),
  remind: (arg, a) => tx('room.hostStep.remind', 'Set a reminder: {{arg}}', { arg: q(a, 'text', 50) || arg }),
  remember: () => tx('room.hostStep.remember', 'Noted for the next checks'),
  ask_approval: (arg, a) => tx('room.hostStep.askApproval', 'Asked for your OK: {{arg}}', { arg: q(a, 'title', 60) || arg }),
  plan_set: (arg, a) => tx('room.hostStep.planSet', 'Made a plan · {{n}} steps', { n: (a?.steps || []).length || 1 }),
  plan_update: () => tx('room.hostStep.planUpdate', 'Updated the plan'),
  delegate: (arg, a) => tx('room.hostStep.delegate', 'Asked {{n}} helper(s)', { n: (a?.tasks || []).length || 1 }),
  machine_browse: (arg, a) => tx('room.hostStep.browse', 'Opening a page in the browser: {{arg}}', { arg: String(q(a, 'url') || arg).replace(/^https?:\/\/(www\.)?/, '').slice(0, 60) }),
  read_conversation: () => tx('room.hostStep.readConversation', 'Reading the conversation'),
  stay_silent: () => tx('room.hostStep.silent', 'Nothing to say'),
  write_file: (arg, a) => tx('room.hostStep.writeFile', 'Wrote {{arg}}', { arg: q(a, 'path') || arg }),
  library_save_3d_model: (arg, a) => tx('room.hostStep.save', 'Saved to the Library: {{arg}}', { arg: q(a, 'title') || arg }),
  save_3d_model: (arg, a) => tx('room.hostStep.save', 'Saved to the Library: {{arg}}', { arg: q(a, 'title') || arg }),
  list_3d_models: () => tx('steps.checkingTheNotebook', 'Checking the Library'),
  read_3d_model: () => tx('steps.readingANotebookEntry', 'Reading a Library entry'),
};
const MANY = {
  machine_put: (n) => tx('room.hostStep.putMany', 'Copied {{n}} files to the machine', { n }),
  machine_take: (n) => tx('room.hostStep.takeMany', 'Brought back {{n}} files', { n }),
  library_read: (n) => tx('room.hostStep.readMany', 'Read {{n}} entries', { n }),
  machine_run: (n, a) => tx('room.hostStep.runMany', 'Ran {{n}} commands — last: {{arg}}', { n, arg: a }),
  web_search: (n) => tx('room.hostStep.searchMany', 'Searched the web {{n}} times', { n }),
  library_save: (n) => tx('room.hostStep.saveMany', 'Saved {{n}} entries to the Library', { n }),
};
const KIND = {
  image: 'image', look: 'image', search: 'search', read: 'read', lookup: 'lookup', document: 'document', run: 'step', load: 'load', notify: 'help', tool: 'step', edit: 'document' };

/** Host steps → the bubble's steps. Pure — tested. */
const FILES = (x) => (x?.args?.entries || x?.args?.paths || []).length || 1;
const MERGE = new Set(['machine_put', 'machine_take']);
/**
 * Copies one file at a time (round 57): consecutive copies to or from the
 * machine are ONE step with the total ("Copied 12 files…"), not a line each.
 */
export function mergeCopies(steps) {
  const out = [];
  for (const x of steps) {
    const last = out[out.length - 1];
    if (last && MERGE.has(x?.tool) && last.tool === x.tool && last.kind !== 'note') {
      const files = (last.files || FILES(last)) + FILES(x);
      out[out.length - 1] = { ...last, files, count: files, status: x.status === 'running' ? 'running' : (last.status === 'failed' || x.status === 'failed') ? 'failed' : 'done' };
    } else out.push(x);
  }
  return out;
}

/** A tool this app has no words for yet (a newer host): "Used a tool · name", translated. */
const unknownTool = (tool, arg) => tx('room.hostStep.tool', 'Used a tool: {{arg}}', { arg: `${String(tool || 'tool')}${arg ? ` — ${arg}` : ''}` });

/** Every host tool the app words itself (round 122 — tested against the host's list). */
export const WORDED = Object.keys(LABEL);

export function hostStepsOf(steps) {
  if (!Array.isArray(steps)) return undefined;
  return mergeCopies(steps.slice(0, 60)).map((x) => {
    if (x?.kind === 'note') return { kind: 'note', label: String(x.text || x.label || '') };
    // A step the phone made before it handed the turn over (round 45 C2): already in the app's words.
    if (!x?.tool && x?.label) return { kind: String(x.kind || 'step'), label: String(x.label), status: x.status === 'failed' ? 'failed' : x.status === 'running' ? 'running' : 'done' };
    const arg = String(x?.arg || '');
    const n = Number(x?.count) || 1;
    // Many of the same (round 44 H2): one step with a count.
    const a = x?.args && typeof x.args === 'object' ? x.args : null;
    // Older hosts still group (a count); newer ones send one step per call, like the phone.
    const label = (n > 1 && MANY[x?.tool]?.(n, arg))
      || (n > 1 ? timesLine(LABEL[x?.tool]?.(arg, a) || x?.tool || 'tool', n) : null)
      || LABEL[x?.tool]?.(arg, a) || unknownTool(x?.tool, arg);
    const out = { kind: KIND[x?.kind] || 'step', label, status: x?.status === 'failed' ? 'failed' : x?.status === 'running' ? 'running' : 'done' };
    // What it found — opened under the step, as on the phone (round 51).
    if (x?.detail) out.detail = String(x.detail).slice(0, 400);
    return out;
  });
}

/** The live line of a host reply that is still working. */
export const hostWorking = () => tx('room.hostStep.working', 'Working…');
