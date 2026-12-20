/**
 * Which instructions and tools a message needs — decided locally, instantly
 * (patterns, no model call), BEFORE anything is sent.
 *
 * The prompt used to carry every tool group's rules and tools on every turn,
 * whether "hi" or "refactor the store". Now each turn carries CORE (persona,
 * notes, facts, time, the app line) plus only the groups its message points
 * at. Anything else stays one line away: the model can call need_tools to
 * load a group mid-turn (services/context/agent.js), so a wrong guess costs
 * one round, not a missing ability.
 */
// JavaScript's \b only knows ASCII letters: around Cyrillic words it never
// matches, so the Russian alternatives inside the patterns below never fired.
// Each group has an `ru` pattern without word boundaries as well.
const RU = {
  research: /(найди|поищи|что такое|кто так|почему|когда был|сколько)/i,
  notebook: /(блокнот|заметк|запис[ьи]|документ|вчера|раньше|измени|исправь|перешли)/i,
  maps: /(проект|код[аеу]?\s|функци|карт[ауы]|граф|связ[ьи]|зависимост)/i,
  commands: /(запусти|выполни|команд|терминал|установи)/i,
  scripts: /(рутин|воркфлоу|workflow|питон|python|javascript|песочниц|(запусти|выполни)\S*.{0,30}скрипт)/i,
  documents: /((напиши|составь|создай|сделай|подготовь).{0,40}(отч[её]т|стать|документ|план|сценари|конспект|сводк|письм))|документ|отч[её]т/i,
  team: /(спроси|передай|попроси).{0,20}ассистент/i,
  makeAssistants: /((созда|сдела|нов|измени|поменя|настро)\S*.{0,30}ассистент)/i,
  serverSetup: /((настро|организ|подготов|созда)\S*.{0,30}(сервер|пространств|комнат|рол))/i,
  goals: /(кажд(ый|ое|ую) (утро|день|час|вечер|недел)|ежедневн|следи|отслежива|сообщи,? когда|напоминай|цель|сам[ао]? проверя|автономн)/i,
  images: /(фото|картин|изображен|маск|размой|размыть|пиксел|нарисова|нарисуй|перерисуй|сгенерир|арт\b|аватар|(сделай|создай).{0,25}(так|похож|верси|в стиле|из это|по это))/i,
  apps: /(приложени|игр[уаы]|сайт|страниц|калькулятор|виджет)/i,
  files: /(файл|архив|zip|docx|ворд|word|скача|выгрузи|csv|таблиц|(скопируй|перенеси|добавь|положи).{0,40}(проект|воркспейс|приложени))/i,
  model3d: /(3d|3д|трёхмер|трехмер|модел\S* (для )?печат|3d[- ]?печат|сцен[аеуы]\b|меш|полигон)/i,
};

// Round 127: goals in the app's other languages, and feeds. "Puedes hacer alguna meta automática que
// se dispara con algún evento de rss feed" loaded no goal tools — the assistant then described menus it
// guessed at, and wrote its calls out as text. No \b: it fails around non-ASCII letters.
const INTL = {
  goals: new RegExp([
    '\\b(rss|atom)\\b', '\\bfeeds?\\b', '\\bmetas?\\b', 'objetivos? autom', 'autom[aá]tic[ao]s?\\b', 'se dispar[ae]', 'cada vez que', 'cuando (aparezca|salga|llegue|haya)',
    'objectifs?\\b', 'chaque (jour|matin|soir|semaine|fois que)', 'surveill', 'pr[ée]viens[- ]moi',
    '\\bziele?\\b', 'jeden (tag|morgen|abend)', '[üu]berwach', 'benachrichtig', 'sobald',
    'codziennie', 'ka[żz]d(y|ego) (dzie[ńn]|rano|ranka|tydzie[ńn])', 'pilnuj', 'powiadom', '\\bcel\\b',
    'هدف', 'كل يوم', 'راقب', 'أخبرني عندما', 'نبهني',
    'هر روز', 'زیر نظر', 'خبرم کن', 'هر وقت',
    'מטרה', 'יעד', 'כל יום', 'תעקוב', 'תודיע לי', 'תתריע',
    '毎日', '毎朝', '監視', '目標', '通知して', '新しい記事', 'フィード',
    '每天', '每当', '监控', '目标', '通知我', '订阅',
  ].join('|'), 'i'),
  // Round 130: workflows, workspaces and the sandbox in the app's languages — a goal "ejecuta el flujo de
  // trabajo cada mañana" loaded no workflow tools (its check is a turn like any other: tools by its words).
  scripts: new RegExp([
    'flujos? de trabajo', 'espacios? de trabajo', 'flux de travail', 'espaces? de travail', 'arbeitsabl[aä]uf', 'arbeitsbereich',
    'przep[łl]yw\\w* pracy', 'obszar\\w* robocz', 'سير العمل', 'مساحة العمل', 'گردش کار', 'فضای کار', 'תהליך עבודה', 'סביבת עבודה',
    'ワークフロー', 'ワークスペース', 'サンドボックス', '工作流', '工作区', '沙盒', '沙箱', 'воркфлоу', 'воркспейс', 'рабоч\\w* процесс', 'рабоч\\w* пространств', 'песочниц',
  ].join('|'), 'i'),
  commands: new RegExp([
    'ejecut', '\\bcomandos?\\b', '\\bterminal\\b', 'ex[ée]cut', '\\bcommandes?\\b', 'ausf[üu]hr', '\\bbefehl', 'wykonaj', 'polecen',
    'نفّذ', 'نفذ', 'أوامر', 'اجرا کن', 'دستور', 'הרץ', 'פקוד', '実行', 'コマンド', '执行', '运行', '命令',
  ].join('|'), 'i'),
};

export const GROUPS = {
  // Round 157: arm the server this room is in (spaces, rooms, roles, assistants).
  serverSetup: {
    injectors: ['serverSetup'],
    line: 'arm this server: spaces, rooms, roles',
    re: /\b((set ?up|arm|organi[sz]e|structure|shape|prepare)\b.{0,30}\b(server|spaces?|rooms?|roles?|team)|(create|make|add)\b.{0,20}\b(spaces?|roles?|rooms? for)|(organiza|prepara|configura)\w*\b.{0,30}\b(servidor|espacios?|salas?|roles?))\b/i,
  },
  // Round 156: make or change the person's own assistants from a conversation.
  makeAssistants: {
    injectors: ['assistants'],
    line: 'create/update/list_assistants — their own',
    re: /\b((make|create|build|set up|new|add)\b.{0,30}\bassistants?|assistants?\b.{0,30}\b(instructions|settings|persona|rename|icon|colou?r)|(change|edit|update|rename|tweak)\b.{0,30}\bassistants?|(crea|haz|nuevo|cambia|edita)\w*\b.{0,30}\basistentes?)\b/i,
  },
  // Round 74: something repeated or watched over time → the assistant may set itself a goal.
  goals: {
    injectors: ['goals'],
    line: 'set_goal — act on your own on a schedule',
    re: /\b(every (morning|day|evening|night|hour|week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|each (morning|day|week)|daily|hourly|weekly|keep an eye|monitor|watch (for|over)|let me know (when|if)|notify me|check (regularly|periodically|again)|goals?|on (its|your) own|autonomous\w*|cada (d[ií]a|ma[ñn]ana|semana|hora)|av[ií]same|vigila\w*)\b/i,
  },
  research: {
    injectors: ['web'],
    line: 'wikipedia_search/article, web_search, read_page, note_finding',
    re: /\b(search|look ?up|find (out|info)|google|wiki|wikipedia|internet|online|web|news|latest|current|today'?s?|price|who (is|was)|what (is|are|was)|when (did|was|is)|where (is|was)|how (many|much)|source|article|https?:\/\/|busca|buscar|найди|поищи|что такое|кто такой)\b/i,
  },
  notebook: {
    injectors: ['artifacts', 'contextCard'],
    line: 'list_artifacts, read_artifact, edit_document (by line), set_notes, forward_artifact; context_card',
    re: /\b(notebook|entry|entries|document|doc|note|notes|saved|earlier|yesterday|before|last time|the (report|script|summary|plan|draft)|edit|update|change|fix|rewrite|forward|remember|context card|what do you (know|remember))\b/i,
  },
  maps: {
    injectors: ['maps'],
    line: 'map_find/open/symbol/related/path; code_context (source+deps+callers); read_file, edit_file',
    re: /\b(project|code|codebase|repo|function|class|file|module|import|calls?|defined|map|graph|relation|related|connected|path|trace|depends?|zip|refactor|bug|stack ?trace|-->|\[\[)\b/i,
  },
  commands: {
    injectors: ['runner'],
    line: "run_command on your machines (approval: see Permissions)",
    re: /\b(run|execute|command|terminal|shell|bash|install|build|compile|deploy|git|npm|pip|cargo|script|server|machine|computer|ssh|workflows?|routines?|rutinas?|sync|push|pull|workspace|checkpoint|sandbox|debug|test)\b/i,
  },
  scripts: {
    injectors: ['workflows'],
    line: "list/select/create_workspace, save_project_plan, write_file, run_script (js/python sandbox), plan/create/list/run/resume_workflow, list_continuations, workspace_history, change_diff, undo_change, checkpoint / restore_checkpoint; sync_workspace (machines)",
    // Clearly CODE words only: "script", "file", "test", "undo" alone are
    // just as often a document ("update the script we wrote yesterday").
    re: /\b(workflows?|routines?|rutinas?|sandbox|workspaces?|python|javascript|node\.?js|typescript|checkpoints?)\b|\b\w+\.(py|js|ts|sh)\b|\b(run|execute|ejecuta|exec)\w*\b.{0,30}\bscripts?\b|\bscripts?\b.{0,30}\b(python|js|javascript|sandbox|run|execute)\b/i,
  },
  documents: {
    injectors: ['document'],
    line: 'create_document: write long text (report, script, article, plan…) into a new Library entry (an "artifact")',
    re: /\b(write|draft|compose|create|generate|make|prepare|save)\b.{0,40}\b(report|article|essay|script|podcast|guide|plan|document|doc|story|chapter|summary|letter|proposal|tutorial|lesson|artifact|artefact|entry|note)\b|\b(long|detailed|full) (report|document|write-?up|guide)\b|\b(artifact|artefact|documento|artefacto|informe|документ\w*|стать\w+|отч[её]т\w*)\b/i,
  },
  // Round 55: posting to other rooms the assistant is in (a draft the person approves).
  rooms: {
    injectors: ['roomPosts'],
    line: 'post_to_room (a draft you approve)',
    re: /\b(post|send|share|tell|write|message|forward)\b.{0,40}\b(room|chat|conversation|group|channel)\b|\b(publica|env[ií]a|manda)\b.{0,30}\b(sala|chat|conversaci[oó]n|grupo)\b/i,
  },
  images: {
    injectors: ['images'],
    line: 'list/show/generate images, captions, review, projects, export_images_zip, masks',
    re: /\b(images?|photos?|pictures?|pics?|fotos?|im[aá]genes|gallery|galer[ií]a|masks?|masked|m[aá]scaras?|blur\w*|desenfoc\w*|pixelat\w*|black ?out|draw(n|ings?)?|painted|marked|generate|render|illustrat\w*|portrait|avatar|logo|dibuja\w*|ret?rato|like this|same style|in the style of|version of (it|this|that))\b/i,
  },
  // Apps: making one AND changing one — with the project tools it needs
  // (read_file / edit_file from maps, write_file from workflows).
  apps: {
    injectors: ['apps', 'files', 'maps', 'workflows'],
    line: 'create_app_project, list_apps, open_app (to edit one), check_app, use_app, send_to_app',
    // Round 157: "make a card that says…" — the card maker app is a tool (use_app).
    re: /\b(mini ?apps?|web ?apps?|apps?|application|website|web ?page|landing page|react|frontend|calculator|game|games|html|widget|tracker|dashboard|counter|timer|quiz app|to-?do|card maker|(make|draw|create) (me )?(a |an )?(\w+ )?cards?)\b|\bapp'?s\b/i,
  },
  // Round 87: 3D is its own ability ("3D should be its own skill"): the model tools, and workspaces
  // for bigger work (scripts that generate geometry, several files, a game project).
  model3d: {
    injectors: ['files', 'workflows'],
    line: 'create/update_3d_model (steps, PBR, look, views), inspect_3d_model (map), look_at_3d_model (see it)',
    re: /\b(3d|3-d|three\.?js|glb|gltf|stl|3mf|obj model|meshe?s?|low ?poly|polygons?|voxels?|sculpt\w*|figurine|miniature|3d[- ]?print\w*|blender|bevy|pbr)\b|\bmodel (of|for) (a|an|the)\b/i,
  },
  files: {
    injectors: ['files'],
    line: 'make_file (.zip .docx .csv…), send_file, copy_to_workspace, list_my_files, save_from_link',
    re: /\b(files?|zip|zipped|archives?|docx|word (file|doc(ument)?)|xlsx|csv|tsv|json file|download(able)?|attach(ment)?|send (me|it|them)|export|archivo|descarga\w*)\b|\.\w{2,4}\b.{0,20}\bfile\b|\b(video|photo|image|pdf|mp4)\b.{0,40}\b(link|url|https?:)|https?:\/\/\S+\.(mp4|mov|webm|jpe?g|png|pdf)\b|\b(mini ?app|web ?app|html|website|web ?page|landing page|react|frontend|calculator|game)\b|\b(make|build|create|write)\b.{0,30}\bapp\b|\b(copy|put|add|use|move)\b.{0,40}\b(workspace|project|app)\b/i,
  },
  team: {
    injectors: ['handoff'],
    line: 'hand_off a step to another assistant',
    re: /@|\b(ask|hand|pass|forward|delegate|let)\b.{0,20}\b(assistant|to [A-Z])/i,
  },
  // MCP servers (Settings → MCP servers): only for an assistant that has some.
  // Loaded when the message names one of them or says "MCP"; otherwise one
  // need_tools(["mcp"]) away — their tool names stay out of other turns.
  mcp: {
    injectors: ['mcp'],
    line: 'mcp_tools (a server\'s tools / one tool\'s parameters), mcp_call',
    re: /\bmcp\b/i,
  },
  vision: {
    injectors: ['vision'],
    line: 'look again at an attached photo',
    re: null,   // only when the turn carries images
  },
};

/** Injectors every turn carries. */
// Skills are core FOR THE ASSISTANTS THAT HAVE THEM (their applies() checks).
// 'document' (create_document) is core: writing a document is too basic to
// sit behind a group the model has to guess the name of.
export const CORE = new Set(['app', 'permissions', 'continuation', 'skills', 'document', 'roomAside', 'forwarded', 'previousWork', 'material', 'pronunciation', 'reminders', 'time', 'facts', 'assistantMemory', 'recall', 'knowledge']);

/** → Set of group names for this turn. */
export function selectGroups(text = '', { images = null, assistant = null, otherAssistants = [], mcpNames = [] } = {}) {
  const t = String(text || '');
  const out = new Set();
  for (const [name, g] of Object.entries(GROUPS)) {
    // A turn that carries photos can ask to MAKE one from them in any words ("make one like this"):
    // the picture tools come with the looking ones (round 74 — it described the photo instead).
    if (name === 'vision') { if (images?.length) { out.add(name); out.add('images'); } continue; }
    if (name === 'mcp') {
      if (!mcpNames.length) continue;
      const low = t.toLowerCase();
      if (g.re.test(t) || mcpNames.some(n => n && n.length > 2 && low.includes(String(n).toLowerCase()))) out.add(name);
      continue;
    }
    if (name === 'commands' && assistant?.commands !== true) continue;
    if ((g.re && g.re.test(t)) || (RU[name] && RU[name].test(t)) || (INTL[name] && INTL[name].test(t))) out.add(name);
  }
  // Naming another assistant is a reason to be able to hand a step to it.
  const low = t.toLowerCase();
  if (otherAssistants.some(n => n && n.length > 2 && low.includes(String(n).toLowerCase()))) out.add('team');
  // A question that names something specific ("Why is the sea cold in
  // Valparaíso?") usually wants a lookup even without "search" in it.
  const named = /\?/.test(t) && /\s[A-ZÀ-ÖØ-ÞА-ЯЁ][\wÀ-ÿА-яЁё-]{2,}/.test(t);
  if (named || /\b(why|how (does|do|did|is|are)|explain|почему|por qué|pourquoi)\b/i.test(t)) out.add('research');
  return out;
}

/** Injector ids allowed this turn (core + chosen groups). */
export function allowedInjectors(groups) {
  const ids = new Set(CORE);
  for (const gname of groups) (GROUPS[gname]?.injectors || []).forEach(id => ids.add(id));
  return ids;
}


/** Words a model uses for a group (need_tools accepts these, and tool names). */
const SYNONYMS = {
  documents: ['document', 'documents', 'doc', 'docs', 'artifact', 'artifacts', 'artefact', 'writing', 'write', 'report', 'create_document'],
  notebook: ['notebook', 'notes', 'entries', 'entry', 'artifacts_list', 'list_artifacts', 'read_artifact', 'edit_document', 'set_notes', 'forward_artifact'],
  research: ['research', 'web', 'search', 'wikipedia', 'internet', 'browse', 'read_page', 'web_search'],
  maps: ['maps', 'map', 'graph', 'nodes', 'relations', 'project', 'code', 'files', 'map_find', 'map_related', 'map_path', 'map_symbol', 'map_index_status', 'code_context'],
  commands: ['commands', 'command', 'shell', 'terminal', 'run_command'],
  scripts: ['scripts', 'script', 'workflow', 'workflows', 'routine', 'sandbox', 'workspace', 'files', 'write_file', 'create_workspace', 'select_workspace', 'save_project_plan', 'list_workspaces', 'run_script', 'plan_workflow', 'run_workflow', 'resume_workflow', 'list_continuations', 'create_workflow', 'list_workflows', 'sync_workspace', 'workspace_history', 'undo_change', 'checkpoint', 'change_diff'],
  files: ['files', 'file', 'zip', 'docx', 'archive', 'download', 'make_file', 'send_file', 'list_my_files', 'save_from_link', 'app', 'apps', 'html', 'create_app'],
  model3d: ['model3d', '3d', '3d model', '3d models', '3d-models', 'models3d', 'three.js', 'threejs', 'mesh', 'scene', 'create_3d_model', 'update_3d_model', '3d printing', 'print', 'stl', 'glb'],
  team: ['team', 'handoff', 'hand_off', 'assistants', 'delegate'],
  images: ['images', 'image', 'photos', 'photo', 'pictures', 'mask', 'masks', 'blur', 'gallery', 'list_images', 'show_images', 'describe_marks', 'apply_mask_effect', 'generate_image', 'set_review', 'set_caption', 'caption', 'captions', 'dataset', 'copy_images_to_project', 'import_images_from_project', 'export_images_zip', 'dataset_manifest'],
  rooms: ['rooms', 'room', 'post', 'post_to_room', 'list_my_rooms', 'other room', 'chats'],
  goals: ['goals', 'goal', 'set_goal', 'list_goals', 'schedule', 'autonomous', 'monitor'],
  serverSetup: ['serversetup', 'server_structure', 'create_space', 'create_room', 'create_role', 'set_room_assistants', 'add_assistant_to_server', 'spaces', 'roles', 'arm server'],
  makeAssistants: ['makeassistants', 'create_assistant', 'update_assistant', 'list_assistants', 'new assistant', 'assistant settings', 'my assistants'],
  vision: ['vision', 'image', 'photo', 'look_again'],
  apps: ['apps', 'app', 'list_apps', 'open_app', 'check_app', 'create_app_project', 'create_app', 'application', 'use_app', 'app actions'],
  mcp: ['mcp', 'mcp_tools', 'mcp_call', 'mcp_servers', 'integrations', 'integration', 'connector', 'connectors'],
};

/** Map what a model asked for ("artifact", "create_document", "maps") to group names. */
export function resolveGroupNames(asked = []) {
  const out = new Set();
  for (const raw of asked) {
    const w = String(raw || '').toLowerCase().trim();
    if (GROUPS[w]) { out.add(w); continue; }
    for (const [g, words] of Object.entries(SYNONYMS)) if (words.includes(w)) out.add(g);
  }
  return [...out];
}

/**
 * The CAPABILITY MAP: every ability group and its tools, one compact line
 * each, loaded ones marked. In every prompt that offers tools, so a model
 * SEES what it can do before deciding — instead of guessing tool names or
 * searching the app manual (which is for the user's questions about the app).
 */
export function capabilityMap(loadedGroups = new Set(), { commands = false, mcpNames = [] } = {}) {
  const lines = Object.entries(GROUPS)
    .filter(([name]) => (name !== 'commands' || commands) && (name !== 'mcp' || mcpNames.length))
    .map(([name, g]) => `${loadedGroups.has(name) ? '●' : '○'} ${name}: ${name === 'mcp' ? `${g.line} — servers: ${mcpNames.slice(0, 6).join(', ')}` : g.line}`);
  return [
    'YOUR ABILITIES (● loaded now; ○ load with need_tools(["group"]); tool_help(name) explains a tool). Always: create_document (write a long text into a new Library entry / artifact).',
    ...lines,
    'Work: 1) what the user wants; 2) which of YOUR tools do it (this map); 3) load or expand only those; 4) act. app_help is only for questions about using the app, not for your abilities.',
    'Honesty: say you did something (found, read, edited, saved) ONLY if a tool call in this reply did it. If a step failed, say so. Never say a tool is unavailable when it is in this map.',
  ].join('\n');
}
