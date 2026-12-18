/**
 * THE schema. This file is the only place a table, column, index, trigger or
 * virtual table is created or changed. No other module may run DDL — not
 * "ensure a column exists", not "create if missing". Two owners of one schema
 * is how the old `assistant_memory.track` collision happened: the runtime path
 * added the column first, the ladder's ALTER then failed, and initDB rejected
 * on every launch after.
 *
 * RULES
 *
 *  1. Append-only. `PRAGMA user_version` counts the entries that have run. A
 *     shipped entry is never edited, removed or reordered; a mistake is fixed
 *     by a new entry.
 *  2. One transaction per entry, committed together with its version bump,
 *     so an interrupted upgrade never replays a finished step.
 *  3. An entry is a SQL string OR an async function `(db) => void`. Use a
 *     function whenever a step is not naturally idempotent (ADD COLUMN) or
 *     depends on what is already there: check `hasColumn` / `hasTable` first.
 *     A function receives the raw connection inside the migration
 *     transaction; it must only run SQL on it, never call db/queue.
 *
 * DERIVED TABLES
 *
 * `rag_documents`, `rag_chunks` and `rag_fts` are an index, not data. Every
 * row is rebuilt from a source that lives elsewhere: the bundled manual
 * (docs/vexy → src/generated/vexyDocs.js) and notebook artifacts. Boot always
 * reconciles the index against those sources (useAppBoot → seedAppDocs,
 * reconcileArtifacts), so a migration MAY drop and recreate these three
 * tables with a new shape instead of migrating rows. That stays true only
 * while every source is still on the device; the day imported files become
 * a source, keep the originals on disk or this rule is void.
 *
 * BASELINE
 *
 * v1 is a squash of the pre-release ladder (old v1–v6 plus the columns that
 * snapshots.js and rag/schema.js used to add at runtime). Nothing had shipped,
 * so no device needs the old steps; the database file was renamed at the same
 * time (see db.js) so a development install starts clean instead of trying to
 * reconcile a v6 file with a new v1.
 */

export async function hasTable(db, name) {
  const row = await db.getFirstAsync(
    "SELECT 1 AS x FROM sqlite_master WHERE type IN ('table','view') AND name = ?", [name]);
  return !!row;
}

export async function hasColumn(db, table, column) {
  const cols = await db.getAllAsync(`PRAGMA table_info(${table})`);
  return cols.some(c => c.name === column);
}

/** The only idempotent way to add a column. Use it inside function steps. */
export async function addColumnIfMissing(db, table, column, type) {
  if (!(await hasColumn(db, table, column))) {
    await db.execAsync(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  }
}

export const MIGRATIONS = [
  // ── v1 — baseline ──────────────────────────────────────────────────────────
  `
  CREATE TABLE rooms (
    id            TEXT PRIMARY KEY,
    title         TEXT,
    code          TEXT,
    contact_id    TEXT,
    server_id     TEXT,
    assistant_id  TEXT,
    is_assistant  INTEGER DEFAULT 0,
    avatar_icon   TEXT,
    avatar_color  TEXT,
    avatar_uri    TEXT,
    settings      TEXT,
    created_at    TEXT,
    updated_at    TEXT,
    last_message  TEXT
  );
  CREATE INDEX rooms_updated ON rooms(updated_at DESC);
  CREATE INDEX rooms_contact ON rooms(contact_id);
  CREATE INDEX rooms_server  ON rooms(server_id);

  CREATE TABLE messages (
    id            TEXT PRIMARY KEY,
    client_id     TEXT,
    room_id       TEXT NOT NULL,
    user_id       TEXT,
    display_name  TEXT,
    role          TEXT,
    original_text TEXT,
    source_lang   TEXT,
    view_lang     TEXT,
    audio         TEXT,
    avatar_color  TEXT,
    created_at    TEXT,
    edited_at     TEXT,
    seq           INTEGER
  );
  -- (seq, id) so paging stays exact when two messages share a seq.
  CREATE INDEX messages_room_seq_id ON messages(room_id, seq, id);
  CREATE INDEX messages_client ON messages(client_id);

  CREATE TABLE translations (
    message_id TEXT NOT NULL,
    lang       TEXT NOT NULL,
    text       TEXT,
    PRIMARY KEY (message_id, lang)
  );

  -- The audit record of one assistant answer. Pointers, not copies.
  CREATE TABLE context_snapshots (
    id            TEXT PRIMARY KEY,
    message_id    TEXT,
    room_id       TEXT,
    assistant_id  TEXT,
    created_at    TEXT,
    connection_id TEXT,     -- NULL when every connection failed
    provider      TEXT,
    model         TEXT,
    strategy      TEXT,
    system_prompt TEXT,
    pointers      TEXT,     -- json: message ids, chunk ids, memory ids
    budget        TEXT,     -- json: window, reserve, spend per label
    usage         TEXT,     -- json: prompt/completion tokens, estimated flag
    latency_ms    INTEGER,
    error         TEXT,     -- set only when the turn failed
    attempts      TEXT,     -- json: connections tried before the one that answered
    rules_version INTEGER,
    job_id        TEXT,
    step_id       TEXT
  );
  CREATE INDEX snapshots_message ON context_snapshots(message_id);
  CREATE INDEX snapshots_room ON context_snapshots(room_id, created_at DESC);
  CREATE INDEX snapshots_job ON context_snapshots(job_id, created_at);

  CREATE TABLE assistant_memory (
    id                TEXT PRIMARY KEY,
    assistant_id      TEXT NOT NULL,
    user_id           TEXT,
    track             TEXT,
    scope             TEXT,
    text              TEXT NOT NULL,
    source_message_id TEXT,
    pinned            INTEGER DEFAULT 0,
    created_at        TEXT,
    updated_at        TEXT
  );
  CREATE INDEX assistant_memory_a
    ON assistant_memory(assistant_id, pinned DESC, created_at DESC);

  CREATE TABLE jobs (
    id           TEXT PRIMARY KEY,
    kind         TEXT NOT NULL,   -- tts | ingest | research | image | transcribe
    status       TEXT NOT NULL,   -- queued | running | done | error | cancelled | interrupted
    title        TEXT,
    room_id      TEXT,
    message_id   TEXT,
    assistant_id TEXT,
    artifact_id  TEXT,
    progress     REAL,
    params       TEXT,            -- json: what was asked
    result       TEXT,            -- json: small facts about the output
    error        TEXT,
    created_at   TEXT,
    started_at   TEXT,
    finished_at  TEXT
  );
  CREATE INDEX jobs_created  ON jobs(created_at DESC);
  CREATE INDEX jobs_artifact ON jobs(artifact_id);

  CREATE TABLE job_steps (
    id          TEXT PRIMARY KEY,
    job_id      TEXT NOT NULL,
    seq         INTEGER NOT NULL,
    kind        TEXT NOT NULL,    -- plan | search | read | retrieve | draft | synthesize | ocr | embed
    label       TEXT,
    status      TEXT,
    engine      TEXT,             -- json { kind, provider, model, voice }
    detail      TEXT,             -- json; web sources kept as {url,title}
    started_at  TEXT,
    finished_at TEXT
  );
  CREATE INDEX job_steps_job ON job_steps(job_id, seq);

  -- ── Retrieval index (derived; see header) ───────────────────────────────
  CREATE TABLE rag_documents (
    id           TEXT PRIMARY KEY,
    corpus       TEXT NOT NULL,   -- app_docs | artifacts | user
    title        TEXT,
    source_uri   TEXT,
    mime         TEXT,
    assistant_id TEXT,
    room_id      TEXT,
    artifact_id  TEXT,
    hash         TEXT,            -- chunker version + content; equal hash = no work
    chunk_count  INTEGER NOT NULL DEFAULT 0,
    embed_model  TEXT,            -- tag of the embedder the vectors came from
    created_at   TEXT,
    updated_at   TEXT
  );
  CREATE INDEX rag_documents_corpus ON rag_documents(corpus);
  CREATE INDEX rag_documents_artifact ON rag_documents(artifact_id);

  CREATE TABLE rag_chunks (
    id           TEXT PRIMARY KEY,
    document_id  TEXT NOT NULL,
    seq          INTEGER NOT NULL,
    corpus       TEXT NOT NULL,
    room_id      TEXT,
    assistant_id TEXT,
    title        TEXT,
    heading      TEXT,
    text         TEXT NOT NULL,
    vector       BLOB,            -- Float32 bytes; NULL = keyword search only
    embed_model  TEXT,            -- vectors are only compared within one tag
    created_at   TEXT
  );
  CREATE INDEX rag_chunks_doc   ON rag_chunks(document_id, seq);
  CREATE INDEX rag_chunks_scope ON rag_chunks(corpus, assistant_id);
  CREATE INDEX rag_chunks_room  ON rag_chunks(room_id);

  -- Keyword index over rag_chunks. Maintained by TRIGGERS, so an index row is
  -- written and deleted in the same statement as its chunk — never by a
  -- sweep. (The pre-release messages_fts had no triggers and was dropped as
  -- dead weight; that must not happen twice.)
  CREATE VIRTUAL TABLE rag_fts USING fts5(
    title, heading, text,
    content='rag_chunks', content_rowid='rowid',
    tokenize='porter unicode61 remove_diacritics 2'
  );
  CREATE TRIGGER rag_chunks_ai AFTER INSERT ON rag_chunks BEGIN
    INSERT INTO rag_fts(rowid, title, heading, text)
    VALUES (new.rowid, new.title, new.heading, new.text);
  END;
  CREATE TRIGGER rag_chunks_ad AFTER DELETE ON rag_chunks BEGIN
    INSERT INTO rag_fts(rag_fts, rowid, title, heading, text)
    VALUES ('delete', old.rowid, old.title, old.heading, old.text);
  END;
  -- OF title, heading, text: writing a vector must not re-index the words.
  CREATE TRIGGER rag_chunks_au AFTER UPDATE OF title, heading, text ON rag_chunks BEGIN
    INSERT INTO rag_fts(rag_fts, rowid, title, heading, text)
    VALUES ('delete', old.rowid, old.title, old.heading, old.text);
    INSERT INTO rag_fts(rowid, title, heading, text)
    VALUES (new.rowid, new.title, new.heading, new.text);
  END;
  `,

  // ── v2 — a reply can point at a Notebook document it wrote ───────────────
  // (tools: create_document). Conditional, per the rules above.
  async (db) => {
    await addColumnIfMissing(db, 'messages', 'artifact_id', 'TEXT');
  },

  // ── v3 — a reply can carry a warning or an error the bubble shows ───────
  async (db) => {
    await addColumnIfMissing(db, 'messages', 'status', 'TEXT');   // null | 'warning' | 'error'
    await addColumnIfMissing(db, 'messages', 'notice', 'TEXT');   // one line explaining it
  },

  // ── v4 — a message can carry attachments (photos): JSON [{ type, artifactId, uri, mime }]
  async (db) => {
    await addColumnIfMissing(db, 'messages', 'attachments', 'TEXT');
  },

  // ── v5 — the steps a reply went through, shown on its bubble:
  //         JSON [{ label, kind, status: 'running' | 'done' | 'failed' }]
  async (db) => {
    await addColumnIfMissing(db, 'messages', 'steps', 'TEXT');
  },

  // ── v6 — L2 facts (framework v2) and the research cache ─────────────────
  `
  -- Structured facts: the layer assistants merge into and read from, shared
  -- across assistants when scope = 'global' (db/facts.js, claudish.js).
  CREATE TABLE context_facts (
    id             TEXT PRIMARY KEY,
    key            TEXT NOT NULL,
    scope          TEXT NOT NULL DEFAULT 'global',   -- global | assistant | room
    assistant_id   TEXT,          -- set when scope = 'assistant'
    room_id        TEXT,          -- set when scope = 'room'
    user_id        TEXT,
    value          TEXT NOT NULL, -- Claudish-encoded value
    type           TEXT,
    unit           TEXT,
    confidence     REAL NOT NULL DEFAULT 0.5,
    state          TEXT NOT NULL DEFAULT 'draft',    -- draft | confirmed | stale | disputed
    confirmations  INTEGER NOT NULL DEFAULT 1,
    durability     TEXT NOT NULL DEFAULT 'durable',  -- durable | session | transient
    expires_after  INTEGER,       -- days without confirmation before stale
    tags           TEXT,          -- json array
    source         TEXT,          -- json { instance_id, session_id }
    created_at     TEXT,
    updated_at     TEXT
  );
  -- One row per (key, scope, owner, user): merging happens in place.
  CREATE UNIQUE INDEX context_facts_key
    ON context_facts(key, scope, COALESCE(assistant_id,''), COALESCE(room_id,''), COALESCE(user_id,''));
  CREATE INDEX context_facts_read ON context_facts(scope, state, confidence DESC);

  -- Research already paid for: survives a dropped connection and a failed
  -- turn, so a retry doesn't search or fetch the same thing again.
  CREATE TABLE tool_cache (
    id         TEXT PRIMARY KEY,   -- room + tool + arguments
    room_id    TEXT,
    name       TEXT NOT NULL,
    args       TEXT,
    content    TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX tool_cache_age ON tool_cache(created_at);
  `,

  // ── v7 — the map engine (docs/plans/mapped-context.md) ───────────────────
  // Generic: a map is nodes + edges, whatever they describe (the Notebook, a
  // conversation, a project from a zip). Sync-ready by shape: text ids,
  // updated_at, and a tombstone (deleted) instead of hard deletes, so these
  // rows map onto the planned PostgreSQL tables one to one.
  `
  CREATE TABLE maps (
    id          TEXT PRIMARY KEY,
    kind        TEXT NOT NULL,          -- library | conversation | project | …
    title       TEXT,
    scope_id    TEXT,                   -- room id / workspace id / null for global
    root_id     TEXT,                   -- the node to start from
    summary     TEXT,
    meta        TEXT,                   -- json: counts, limitations, builder version
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted     INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX maps_kind ON maps(kind, scope_id);

  CREATE TABLE map_nodes (
    id           TEXT PRIMARY KEY,      -- stable: <map>:<type>:<key>
    map_id       TEXT NOT NULL,
    type         TEXT NOT NULL,         -- file, function, artifact, message, …
    title        TEXT NOT NULL,
    summary      TEXT,
    keywords     TEXT,                  -- space-separated, for search
    content_ref  TEXT,                  -- where the source lives (uri, artifact id, message id)
    line_from    INTEGER,               -- for code: where in content_ref
    line_to      INTEGER,
    status       TEXT,
    confidence   REAL,
    provenance   TEXT,                  -- parsed | searched | documented | executed | inferred
    meta         TEXT,
    updated_at   TEXT NOT NULL,
    deleted      INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX map_nodes_map ON map_nodes(map_id, type);

  CREATE TABLE map_edges (
    id          TEXT PRIMARY KEY,       -- <source>|<relation>|<target>
    map_id      TEXT NOT NULL,
    source      TEXT NOT NULL,
    relation    TEXT NOT NULL,          -- contains, imports, defines, references, …
    target      TEXT NOT NULL,
    confidence  REAL,
    provenance  TEXT,
    updated_at  TEXT NOT NULL,
    deleted     INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX map_edges_source ON map_edges(source, relation);
  CREATE INDEX map_edges_target ON map_edges(target, relation);

  -- Find a node by what it is called and what it is about.
  CREATE VIRTUAL TABLE map_nodes_fts USING fts5(
    title, summary, keywords, content='map_nodes', content_rowid='rowid', tokenize='unicode61'
  );
  CREATE TRIGGER map_nodes_ai AFTER INSERT ON map_nodes BEGIN
    INSERT INTO map_nodes_fts(rowid, title, summary, keywords) VALUES (new.rowid, new.title, new.summary, new.keywords);
  END;
  CREATE TRIGGER map_nodes_ad AFTER DELETE ON map_nodes BEGIN
    INSERT INTO map_nodes_fts(map_nodes_fts, rowid, title, summary, keywords) VALUES ('delete', old.rowid, old.title, old.summary, old.keywords);
  END;
  CREATE TRIGGER map_nodes_au AFTER UPDATE ON map_nodes BEGIN
    INSERT INTO map_nodes_fts(map_nodes_fts, rowid, title, summary, keywords) VALUES ('delete', old.rowid, old.title, old.summary, old.keywords);
    INSERT INTO map_nodes_fts(rowid, title, summary, keywords) VALUES (new.rowid, new.title, new.summary, new.keywords);
  END;
  `,

  // ── v8 — map rows have an OWNER: the file, artefact or message that
  //         produced them. An edit replaces one owner's rows, nothing else.
  async (db) => {
    await addColumnIfMissing(db, 'map_nodes', 'owner', 'TEXT');
    await addColumnIfMissing(db, 'map_edges', 'owner', 'TEXT');
    await db.execAsync(`
      CREATE INDEX IF NOT EXISTS map_nodes_owner ON map_nodes(map_id, owner);
      CREATE INDEX IF NOT EXISTS map_edges_owner ON map_edges(map_id, owner);
    `);
  },

  // ── v9 — which engine produced a translation (Message info) ─────────────
  async (db) => {
    await addColumnIfMissing(db, 'translations', 'engine', 'TEXT');
  },

  // ── v10 — room material: what was read and found in a room, kept after a
  //          stopped reply, offered to the next model as a list (db/material.js)
  `
  CREATE TABLE room_material (
    id            TEXT PRIMARY KEY,
    room_id       TEXT NOT NULL,
    kind          TEXT NOT NULL,        -- finding | page | wiki | search
    key           TEXT NOT NULL,        -- url, or the query / finding text hash
    url           TEXT,
    title         TEXT,
    gist          TEXT,                 -- one line: what it is / what it says
    body          TEXT,                 -- full text, read only on request
    meta          TEXT,                 -- json: links on a page, engine…
    assistant_id  TEXT,
    uses          INTEGER NOT NULL DEFAULT 1,
    pinned        INTEGER NOT NULL DEFAULT 0,   -- cited in an answer
    created_at    TEXT NOT NULL,
    last_used_at  TEXT NOT NULL,
    expires_at    TEXT NOT NULL
  );
  CREATE UNIQUE INDEX room_material_key ON room_material(room_id, kind, key);
  CREATE INDEX room_material_room ON room_material(room_id, expires_at);
  `,

  // ── v11 — indexes for queries that ran as full scans (audit 2026-09-25):
  //          notes about you are read on EVERY reply; assistant statistics;
  //          chunks when a document is re-indexed or removed.
  `
  CREATE INDEX IF NOT EXISTS assistant_memory_assistant ON assistant_memory(assistant_id);
  CREATE INDEX IF NOT EXISTS context_snapshots_assistant ON context_snapshots(assistant_id, created_at);
  CREATE INDEX IF NOT EXISTS context_snapshots_created ON context_snapshots(created_at);
  CREATE INDEX IF NOT EXISTS rag_chunks_document ON rag_chunks(document_id);
  CREATE INDEX IF NOT EXISTS map_nodes_type ON map_nodes(type);
  `,

  // ── v12 — workspace change journal; workflow runs and their steps.
  //          Sync-ready (text ids, timestamps); runs are the "execution
  //          nodes" of the backend plan: command, inputs, outputs, exit.
  `
  CREATE TABLE IF NOT EXISTS workspace_changes (
    id            TEXT PRIMARY KEY,
    workspace_id  TEXT NOT NULL,
    change_set    TEXT NOT NULL,
    label         TEXT,
    actor         TEXT,
    kind          TEXT NOT NULL,          -- edit | create | delete | checkpoint
    path          TEXT,
    before_text   TEXT,
    after_text    TEXT,
    before_hash   TEXT,
    after_hash    TEXT,
    undoable      INTEGER NOT NULL DEFAULT 1,
    undone_by     TEXT,
    revert_of     TEXT,
    created_at    TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS workspace_changes_ws ON workspace_changes(workspace_id, created_at);
  CREATE INDEX IF NOT EXISTS workspace_changes_set ON workspace_changes(change_set);
  CREATE TABLE IF NOT EXISTS workflow_runs (
    id            TEXT PRIMARY KEY,
    workflow_id   TEXT NOT NULL,
    workflow_hash TEXT NOT NULL,
    title         TEXT,
    trigger       TEXT,                   -- manual | assistant | routine
    status        TEXT NOT NULL,          -- running | ok | failed | cancelled | refused
    summary       TEXT,
    started_at    TEXT NOT NULL,
    ended_at      TEXT
  );
  CREATE INDEX IF NOT EXISTS workflow_runs_wf ON workflow_runs(workflow_id, started_at);
  CREATE TABLE IF NOT EXISTS workflow_run_steps (
    run_id    TEXT NOT NULL,
    seq       INTEGER NOT NULL,
    name      TEXT,
    target    TEXT,
    command   TEXT,
    status    TEXT,
    exit_code INTEGER,
    stdout    TEXT,
    stderr    TEXT,
    ms        INTEGER,
    attempts  INTEGER,
    PRIMARY KEY (run_id, seq)
  );
  `,

  // ── v13 — the translation cache in its own table: a new translation is one
  //          row, not a rewrite of the whole persisted app state.
  `
  CREATE TABLE IF NOT EXISTS translation_cache (
    hash        TEXT PRIMARY KEY,
    text        TEXT NOT NULL,
    source_lang TEXT,
    target_lang TEXT,
    variant     TEXT,
    source      TEXT,
    ts          INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS translation_cache_ts ON translation_cache(ts);
  `,

  // ── v14+ ─ append below ─────────────────────────────────────────────────
  // ── v14 — explicit project/workspace identity and archive provenance.
  //          Display names are labels only; imports never infer ownership from
  //          a zip filename or its top-level directory.
  `
  CREATE TABLE IF NOT EXISTS projects (
    id           TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS projects_name ON projects(display_name COLLATE NOCASE);

  CREATE TABLE IF NOT EXISTS workspaces (
    id            TEXT PRIMARY KEY,
    project_id    TEXT NOT NULL,
    display_name  TEXT NOT NULL,
    root_key      TEXT NOT NULL,
    created_at    TEXT NOT NULL,
    updated_at    TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS workspaces_project ON workspaces(project_id);
  CREATE INDEX IF NOT EXISTS workspaces_name ON workspaces(display_name COLLATE NOCASE);

  CREATE TABLE IF NOT EXISTS workspace_imports (
    id             TEXT PRIMARY KEY,
    workspace_id   TEXT NOT NULL,
    archive_name   TEXT,
    archive_root   TEXT,
    byte_count     INTEGER NOT NULL DEFAULT 0,
    rejected_paths TEXT,
    provenance     TEXT,
    imported_at    TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS workspace_imports_workspace ON workspace_imports(workspace_id, imported_at DESC);
  `,

  // ── v15 — durable references to external runner output for workflow steps.
  async (db) => {
    await addColumnIfMissing(db, 'workflow_run_steps', 'output_id', 'TEXT');
    await addColumnIfMissing(db, 'workflow_run_steps', 'output_meta', 'TEXT');
    await db.execAsync('CREATE INDEX IF NOT EXISTS workflow_run_steps_output ON workflow_run_steps(output_id)');
  },

  // ── v16 — durable continuation state for assistant plans and workflows.
  `
  CREATE TABLE IF NOT EXISTS continuation_state (
    id             TEXT PRIMARY KEY,
    project_id     TEXT,
    workspace_id   TEXT,
    objective      TEXT,
    status         TEXT NOT NULL,
    current_step   INTEGER,
    completed      TEXT,
    pending        TEXT,
    next_action    TEXT,
    facts          TEXT,
    decisions      TEXT,
    last_error     TEXT,
    updated_at     TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS continuation_workspace ON continuation_state(workspace_id, updated_at DESC);
  CREATE INDEX IF NOT EXISTS continuation_project ON continuation_state(project_id, updated_at DESC);
  `,

  // ── v17 — bind assistant work to the conversation and the assistant that
  //          performed it. Workflow continuations remain separate records.
  async (db) => {
    await addColumnIfMissing(db, 'continuation_state', 'room_id', 'TEXT');
    await addColumnIfMissing(db, 'continuation_state', 'assistant_id', 'TEXT');
    await addColumnIfMissing(db, 'continuation_state', 'source_message_id', 'TEXT');
    await db.execAsync(`CREATE INDEX IF NOT EXISTS continuation_room_assistant
      ON continuation_state(room_id, assistant_id, updated_at DESC)`);
  },

  // ── v18 — distinguish project execution from long-form investigation.
  async (db) => {
    await addColumnIfMissing(db, 'continuation_state', 'kind', "TEXT NOT NULL DEFAULT 'project'");
  },

  // ── v19 — investigation findings outlive the bounded context preview.
  async (db) => {
    await db.execAsync(`CREATE TABLE investigation_findings (
      continuation_id TEXT NOT NULL REFERENCES continuation_state(id) ON DELETE CASCADE,
      seq INTEGER NOT NULL,
      text TEXT NOT NULL,
      artifact_id TEXT,
      source TEXT,
      created_at TEXT NOT NULL,
      PRIMARY KEY (continuation_id, seq)
    );`);
    const rows = await db.getAllAsync("SELECT id, facts FROM continuation_state WHERE kind = 'investigation' AND facts IS NOT NULL");
    for (const row of rows) {
      let facts;
      try { facts = JSON.parse(row.facts); } catch { facts = []; }
      let seq = 0;
      for (const finding of (Array.isArray(facts) ? facts : []).filter(f => f?.type === 'finding')) {
        await db.runAsync(
          'INSERT INTO investigation_findings (continuation_id, seq, text, artifact_id, source, created_at) VALUES (?,?,?,?,?,?)',
          [row.id, seq++, String(finding.text || '').slice(0, 400), finding.artifactId || null,
            finding.source || null, new Date().toISOString()]);
      }
    }
  },

  // ── v20 — every inspected source keeps its cursor beyond prompt previews.
  async (db) => {
    await db.execAsync(`CREATE TABLE continuation_sources (
      continuation_id TEXT NOT NULL REFERENCES continuation_state(id) ON DELETE CASCADE,
      source_id TEXT NOT NULL,
      source_kind TEXT NOT NULL,
      artifact_id TEXT,
      workspace_id TEXT,
      path TEXT,
      title TEXT,
      next_line INTEGER NOT NULL,
      next_char INTEGER NOT NULL DEFAULT 0,
      total_lines INTEGER NOT NULL,
      revision TEXT,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (continuation_id, source_id)
    );
    CREATE INDEX continuation_sources_recent ON continuation_sources(continuation_id, updated_at DESC);`);
    const rows = await db.getAllAsync('SELECT id, facts FROM continuation_state WHERE facts IS NOT NULL');
    for (const row of rows) {
      let facts;
      try { facts = JSON.parse(row.facts); } catch { facts = []; }
      for (const cursor of (Array.isArray(facts) ? facts : []).filter(f => f?.type === 'source_cursor' && f.sourceId)) {
        await db.runAsync(
          `INSERT OR REPLACE INTO continuation_sources
           (continuation_id, source_id, source_kind, artifact_id, workspace_id, path, title,
            next_line, next_char, total_lines, revision, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
          [row.id, cursor.sourceId, cursor.sourceKind || 'artifact', cursor.artifactId || null,
            cursor.workspaceId || null, cursor.path || null, cursor.title || null,
            cursor.nextLine || 1, cursor.nextChar || 0, cursor.totalLines || 0,
            cursor.revision || null, new Date().toISOString()]);
      }
    }
  },

  // ── v21 — every ongoing task, not only projects: the latest intent, the
  //          requests that shaped it, the user's standing constraints, an
  //          interrupted step, restore hints (tool groups), and stable
  //          references to the messages, tool results, files and findings
  //          it produced (task_refs) — read back by id instead of redone.
  async (db) => {
    await addColumnIfMissing(db, 'continuation_state', 'intent', 'TEXT');
    await addColumnIfMissing(db, 'continuation_state', 'requests', 'TEXT');
    await addColumnIfMissing(db, 'continuation_state', 'constraints', 'TEXT');
    await addColumnIfMissing(db, 'continuation_state', 'interrupted', 'TEXT');
    await addColumnIfMissing(db, 'continuation_state', 'meta', 'TEXT');
    await db.execAsync(`CREATE TABLE IF NOT EXISTS task_refs (
      id TEXT PRIMARY KEY,
      continuation_id TEXT NOT NULL REFERENCES continuation_state(id) ON DELETE CASCADE,
      seq INTEGER NOT NULL,
      kind TEXT NOT NULL,
      tool TEXT,
      label TEXT,
      pointer TEXT,
      content TEXT,
      chars INTEGER NOT NULL DEFAULT 0,
      ok INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS task_refs_continuation ON task_refs(continuation_id, seq);`);
  },

  // ── v22 — a reply may write several Notebook documents: every one is
  //          linked from its message (artifact_id keeps the first).
  async (db) => {
    await addColumnIfMissing(db, 'messages', 'artifact_ids', 'TEXT');
  },

  // ── v23 — a workflow step's record says what it used and from where
  //          (an answer, a run input, an earlier step's output).
  async (db) => {
    await addColumnIfMissing(db, 'workflow_run_steps', 'uses', 'TEXT');
  },

  // ── v24 — the change journal says HOW MUCH changed (lines added /
  //          removed per file) and which request made a change (a retried
  //          request returns its first result instead of writing twice).
  async (db) => {
    await addColumnIfMissing(db, 'workspace_changes', 'added_lines', 'INTEGER');
    await addColumnIfMissing(db, 'workspace_changes', 'removed_lines', 'INTEGER');
    await addColumnIfMissing(db, 'workspace_changes', 'request_id', 'TEXT');
    await db.execAsync('CREATE INDEX IF NOT EXISTS workspace_changes_request ON workspace_changes(workspace_id, request_id)');
  },

  // ── v25 — a message's other facts kept across restarts (round 57): which
  //          assistant, a host reply's info and style, where a post came
  //          from… (they lived only in memory — host replies lost their steps,
  //          pictures and info when the app restarted).
  async (db) => {
    await addColumnIfMissing(db, 'messages', 'meta', 'TEXT');
  },
];

/**
 * Runs every entry after the device's user_version. Called once, by db.js,
 * before the connection is handed to anyone — so nothing else can be using
 * the connection while a step's transaction is open.
 */
/**
 * THE WEB BUILD (round 64): the browser's SQLite (expo-sqlite's WebAssembly build) has no FTS5, so
 * keyword indexes and the triggers that keep them are left out there — the same migrations, minus
 * those statements. Searches that use them fall back (maps.js / rag) and on-device search is not
 * offered on the web. Phones run every migration exactly as shipped. Pure — tested.
 */
export function withoutFts(sql) {
  return String(sql)
    .replace(/CREATE VIRTUAL TABLE\s+\w+\s+USING\s+fts5\s*\([\s\S]*?\);/gi, '')
    .replace(/CREATE TRIGGER\s+\w+[\s\S]*?\bBEGIN\b([\s\S]*?)\bEND;/gi, (all, body) => (/_fts\b/i.test(body) ? '' : all));
}

const ON_WEB = (() => { try { return require('react-native').Platform.OS === 'web'; } catch { return false; } })();

export async function runMigrations(db) {
  const row = await db.getFirstAsync('PRAGMA user_version');
  const from = row?.user_version ?? 0;
  if (from > MIGRATIONS.length) {
    // A newer build wrote this file (downgrade during development). Refuse
    // rather than run against a schema this build doesn't know.
    throw new Error(`db_newer_than_app: file v${from}, app knows v${MIGRATIONS.length}`);
  }
  for (let v = from; v < MIGRATIONS.length; v++) {
    const step = MIGRATIONS[v];
    await db.withTransactionAsync(async () => {
      if (typeof step === 'function') await step(db);
      else await db.execAsync(ON_WEB ? withoutFts(step) : step);
      await db.execAsync(`PRAGMA user_version = ${v + 1}`);
    });
  }
  return { from, to: MIGRATIONS.length };
}
