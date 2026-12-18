/**
 * SKILLS — abilities only some assistants have.
 *
 * A skill's tools and instructions reach ONLY assistants that have it
 * (assistant.skills), never everyone's default prompt. When an assistant is
 * created or edited, suggestSkills() reads its persona and goals and proposes
 * the ones that fit; the user switches them on or off (Skills in the editor).
 * New abilities (and later workflows / workspaces) are added here.
 */
export const SKILLS = [
  {
    id: 'pronunciation',
    icon: 'volume-2',
    name: 'Pronunciation',
    description: 'Marks foreign words so you can tap them to hear them and see how they are pronounced.',
    fits: /\b(language|languages|tutor|teach|teacher|lesson|learn|learning|vocabulary|pronunc|accent|spanish|english|russian|chinese|french|german|italian|japanese|idioma|lengua|profesor|язык|учитель)\w*/i,
  },
  {
    id: 'reminders',
    icon: 'bell',
    name: 'Reminders',
    description: 'Schedules a notification on your phone at a time you agree on.',
    fits: /\b(remind|reminder|schedule|habit|routine|coach|plan|planner|deadline|appointment|medication|workout|study plan|recordar|horario|напомин|расписан)\w*/i,
  },
];

export const skillById = (id) => SKILLS.find(s => s.id === id) || null;

/** Skills that fit a blueprint (persona, description, goals). */
export function suggestSkills(bp = {}) {
  const text = [bp.persona, bp.description, bp.name, ...(bp.goals || [])].filter(Boolean).join(' ');
  return SKILLS.filter(s => s.fits.test(text)).map(s => s.id);
}

export const hasSkill = (assistant, id) => (assistant?.skills || assistant?.blueprint?.skills || []).includes(id);
