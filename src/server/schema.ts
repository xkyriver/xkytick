// Versioned schema of one family's SQLite database (DATABASE.md). Instants are
// UTC epoch milliseconds; points are signed integers on movements and one
// positive magnitude on tasks. Since schema 4 names and notes are ids of the
// lists in src/lib/catalogue.ts and guardians.ts (`children.nickname` is the
// guardian; `icon` and `avatar` are empty: they come from the lists). Add a new entry to MIGRATIONS for every change;
// never edit an applied one.

import type { Db } from './db'
import { convertTexts, markAppRoutines } from './texts'

const V1 = `
CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);

CREATE TABLE children (
  id TEXT PRIMARY KEY,
  nickname TEXT NOT NULL,
  avatar TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  archived_at INTEGER
);

CREATE TABLE devices (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('parent', 'child')),
  child_id TEXT REFERENCES children(id),
  label TEXT NOT NULL,
  lang TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  confirmed_at INTEGER,
  revoked_at INTEGER,
  last_seen_at INTEGER,
  alerts INTEGER NOT NULL DEFAULT 1,
  push_endpoint TEXT,
  push_p256dh TEXT,
  push_auth TEXT,
  push_status TEXT NOT NULL DEFAULT 'off',
  sound_tested_at INTEGER,
  invite_id TEXT,
  CHECK (role = 'parent' OR child_id IS NOT NULL)
);

CREATE TABLE invites (
  id TEXT PRIMARY KEY,
  child_id TEXT NOT NULL REFERENCES children(id),
  code_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER,
  device_id TEXT,
  cancelled_at INTEGER
);
CREATE INDEX invites_hash ON invites (code_hash);

CREATE TABLE pair_failures (at INTEGER NOT NULL);

CREATE TABLE templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  icon TEXT NOT NULL,
  duration_ms INTEGER NOT NULL CHECK (duration_ms > 0),
  value INTEGER NOT NULL CHECK (value > 0),
  version INTEGER NOT NULL,
  archived_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE routines (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  steps TEXT NOT NULL,
  version INTEGER NOT NULL,
  archived_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE runs (
  id TEXT PRIMARY KEY,
  routine_id TEXT,
  child_id TEXT NOT NULL REFERENCES children(id),
  name TEXT NOT NULL,
  steps TEXT NOT NULL,
  position INTEGER NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('active', 'done', 'ended')),
  created_at INTEGER NOT NULL,
  closed_at INTEGER
);

CREATE TABLE schedules (
  id TEXT PRIMARY KEY,
  child_id TEXT NOT NULL REFERENCES children(id),
  kind TEXT NOT NULL CHECK (kind IN ('task', 'routine')),
  payload TEXT NOT NULL,
  local_date TEXT NOT NULL,
  local_time TEXT NOT NULL,
  zone TEXT NOT NULL,
  due_at INTEGER NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('pending', 'started', 'conflict', 'missed', 'cancelled')),
  task_id TEXT,
  created_at INTEGER NOT NULL,
  closed_at INTEGER
);

CREATE TABLE tasks (
  id TEXT PRIMARY KEY,
  child_id TEXT NOT NULL REFERENCES children(id),
  origin TEXT NOT NULL CHECK (origin IN ('manual', 'schedule', 'routine')),
  template_id TEXT,
  schedule_id TEXT,
  run_id TEXT,
  step_index INTEGER,
  name TEXT NOT NULL,
  icon TEXT NOT NULL,
  initial_duration_ms INTEGER NOT NULL CHECK (initial_duration_ms > 0),
  duration_ms INTEGER NOT NULL CHECK (duration_ms > 0),
  value INTEGER NOT NULL CHECK (value > 0),
  state TEXT NOT NULL CHECK (state IN ('ready', 'running', 'paused', 'awaiting', 'evaluated', 'cancelled')),
  version INTEGER NOT NULL,
  attempt INTEGER NOT NULL,
  gen INTEGER NOT NULL,
  emitted TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  started_at INTEGER,
  frozen_ms INTEGER,
  frozen_at INTEGER,
  received_at INTEGER,
  opened_at INTEGER,
  noack_at INTEGER,
  deadline_at INTEGER,
  closed_at INTEGER,
  deleted_at INTEGER
);
-- One task running, paused or waiting for a decision per child.
CREATE UNIQUE INDEX one_open_task ON tasks (child_id) WHERE state IN ('running', 'paused', 'awaiting');
CREATE INDEX tasks_child ON tasks (child_id, state);
-- Each routine step starts at most once per run.
CREATE UNIQUE INDEX one_task_per_step ON tasks (run_id, step_index) WHERE run_id IS NOT NULL;

CREATE TABLE segments (
  task_id TEXT NOT NULL REFERENCES tasks(id),
  attempt INTEGER NOT NULL,
  start_at INTEGER NOT NULL,
  end_at INTEGER,
  end_cause TEXT,
  CHECK (end_at IS NULL OR end_at >= start_at)
);
CREATE INDEX segments_task ON segments (task_id, attempt);

CREATE TABLE declarations (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  attempt INTEGER NOT NULL,
  device_id TEXT NOT NULL,
  tap_at INTEGER NOT NULL,
  received_at INTEGER NOT NULL,
  delay_ms INTEGER,
  confidence TEXT NOT NULL CHECK (confidence IN ('confirmed', 'uncertain')),
  estimate_ms INTEGER,
  receipt_ms INTEGER,
  status TEXT NOT NULL CHECK (status IN ('applied', 'stale', 'duplicate'))
);

CREATE TABLE evaluations (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES tasks(id),
  attempt INTEGER NOT NULL,
  revision INTEGER NOT NULL,
  active_ms INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL,
  value INTEGER NOT NULL,
  rule_version INTEGER NOT NULL,
  proposal INTEGER NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('approve', 'reject', 'neutral', 'void')),
  points INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  time_basis TEXT,
  completed_at INTEGER NOT NULL,
  author TEXT NOT NULL,
  at INTEGER NOT NULL,
  reason TEXT,
  UNIQUE (task_id, revision)
);

CREATE TABLE adjustments (
  id TEXT PRIMARY KEY,
  child_id TEXT NOT NULL REFERENCES children(id),
  kind TEXT NOT NULL CHECK (kind IN ('opening', 'manual')),
  delta INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  revision INTEGER NOT NULL,
  author TEXT NOT NULL,
  at INTEGER NOT NULL,
  voided_at INTEGER
);

CREATE TABLE periods (
  id TEXT PRIMARY KEY,
  child_id TEXT NOT NULL REFERENCES children(id),
  start_at INTEGER NOT NULL,
  end_at INTEGER,
  mode TEXT NOT NULL,
  base INTEGER NOT NULL,
  closed_at INTEGER,
  UNIQUE (child_id, start_at)
);

CREATE TABLE movements (
  child_id TEXT NOT NULL REFERENCES children(id),
  seq INTEGER NOT NULL,
  at INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('opening', 'manual', 'task', 'correction', 'void', 'reset', 'compensation')),
  origin TEXT NOT NULL,
  rev INTEGER NOT NULL,
  delta INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  period_id TEXT NOT NULL,
  label TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  author TEXT,
  PRIMARY KEY (child_id, seq),
  UNIQUE (origin, rev, kind)
);

CREATE TABLE commands (
  key TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  hash TEXT NOT NULL,
  result TEXT NOT NULL,
  at INTEGER NOT NULL
);

CREATE TABLE jobs (
  key TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  due_at INTEGER NOT NULL,
  task_id TEXT,
  attempt INTEGER,
  gen INTEGER,
  ref TEXT,
  state TEXT NOT NULL CHECK (state IN ('pending', 'done', 'stale')),
  done_at INTEGER
);
CREATE INDEX jobs_due ON jobs (state, due_at);

CREATE TABLE deliveries (
  id TEXT PRIMARY KEY,
  event TEXT NOT NULL,
  device_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  task_id TEXT,
  attempt INTEGER,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  url TEXT NOT NULL,
  tag TEXT NOT NULL,
  ttl INTEGER NOT NULL,
  urgency TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued', 'sent', 'failed', 'gone', 'skipped', 'expired')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_at INTEGER,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  sent_at INTEGER,
  received_at INTEGER,
  opened_at INTEGER,
  error TEXT,
  UNIQUE (event, device_id)
);
CREATE INDEX deliveries_due ON deliveries (status, next_at);

CREATE TABLE notices (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  child_id TEXT,
  task_id TEXT,
  ref TEXT NOT NULL,
  params TEXT NOT NULL DEFAULT '{}',
  at INTEGER NOT NULL,
  dismissed_at INTEGER,
  UNIQUE (kind, ref)
);
`

// Points the child exchanged for time. Only adds a table: the ledger keeps its
// shape, and an exchange is there as a 'manual' line of origin `exchange:<id>`.
const V2 = `
CREATE TABLE exchanges (
  id TEXT PRIMARY KEY,
  child_id TEXT NOT NULL REFERENCES children(id),
  points INTEGER NOT NULL CHECK (points > 0),
  minutes INTEGER NOT NULL CHECK (minutes > 0),
  at INTEGER NOT NULL,
  voided_at INTEGER
);
CREATE INDEX exchanges_child ON exchanges (child_id, at);
`

/** Reads that must not grow with the family's history. */
const V3 = `
CREATE INDEX declarations_task ON declarations (task_id, attempt);
CREATE INDEX schedules_state ON schedules (state, due_at);
CREATE INDEX tasks_closed ON tasks (child_id, closed_at) WHERE state IN ('evaluated', 'cancelled') AND deleted_at IS NULL;
CREATE INDEX notices_open ON notices (at) WHERE dismissed_at IS NULL;
`

/** Nothing typed is kept any more (texts.ts). This one cannot be undone. */
const V4 = convertTexts

/** Which routines are the app's own, to tell them from the family's. */
const V5 = (db: Db): void => {
  db.run('ALTER TABLE routines ADD COLUMN starter TEXT')
  markAppRoutines(db)
}

export const MIGRATIONS: (string | ((db: Db) => void))[] = [V1, V2, V3, V4, V5]

export function schemaVersion(db: Db): number {
  const t = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'meta'")
  if (t.length === 0) return 0
  const r = db.all<{ v: string }>("SELECT v FROM meta WHERE k = 'schema'")
  return r.length ? Number(r[0].v) : 0
}

/** Applies the missing migrations in order, each in its own transaction. */
export function migrate(db: Db): number {
  let v = schemaVersion(db)
  while (v < MIGRATIONS.length) {
    const next = v + 1
    db.tx(() => {
      const m = MIGRATIONS[v]
      if (typeof m === 'string') db.run(m)
      else m(db)
      db.run("INSERT INTO meta (k, v) VALUES ('schema', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", String(next))
    })
    v = next
  }
  return v
}
