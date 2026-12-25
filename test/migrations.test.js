import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, migrate } from '../server/db.js';
import { startTestServer, addUser, addLead } from './helpers.js';

const MIGRATIONS = fileURLToPath(new URL('../server/migrations/', import.meta.url));

// A database migrated only up to and including `last`, like production before this release.
function dbMigratedTo(last) {
  const dir = mkdtempSync(join(tmpdir(), 'lead-desk-'));
  try {
    for (const f of readdirSync(MIGRATIONS)) if (f <= last) copyFileSync(join(MIGRATIONS, f), join(dir, f));
    const db = openDb(':memory:');
    migrate(db, dir);
    return db;
  } finally {
    rmSync(dir, { recursive: true });
  }
}

test('notes written before the content column show their text after migrating', async () => {
  const db = dbMigratedTo('002_notes.sql');
  addUser(db, { id: 1, role: 'admin', team: 'sales' });
  const leadId = addLead(db);
  db.prepare('INSERT INTO notes (lead_id, author_id, body) VALUES (?, 1, ?)').run(leadId, 'Old note');
  migrate(db);
  const t = await startTestServer({ db });
  const { body } = await t.request(`/api/leads/${leadId}`, { userId: 1 });
  assert.deepEqual(body.notes.map((n) => n.text), ['Old note']);
  await t.close();
});

test('repairing old notes does not overwrite notes that already have content', () => {
  const db = dbMigratedTo('003_notes_content.sql');
  addUser(db, { id: 1, role: 'admin', team: 'sales' });
  const leadId = addLead(db);
  db.prepare("INSERT INTO notes (lead_id, author_id, body, content) VALUES (?, 1, 'old', 'new')").run(leadId);
  migrate(db);
  assert.equal(db.prepare('SELECT content FROM notes').get().content, 'new');
});

test('duplicate leads already in production are kept, and do not block the migration', () => {
  const db = dbMigratedTo('003_notes_content.sql');
  const insert = db.prepare("INSERT INTO leads (name, email, message, submission_id) VALUES ('A', 'a@mail.example', 'Hi', ?)");
  for (const id of ['tap', 'tap', 'other', null, null]) insert.run(id);
  migrate(db);
  assert.deepEqual(
    db.prepare('SELECT submission_id FROM leads ORDER BY id').all().map((r) => r.submission_id),
    ['tap', 'tap#duplicate-2', 'other', null, null],
  );
  assert.throws(() => insert.run('tap'), /UNIQUE/);
});
