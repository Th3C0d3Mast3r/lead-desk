import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, addUser, addLead } from './helpers.js';

function addNote(db, leadId, authorId) {
  db.prepare('INSERT INTO notes (lead_id, author_id, body, content) VALUES (?, ?, ?, ?)').run(leadId, authorId, 'x', 'x');
}

test('the leads list uses the same number of queries however many leads there are', async () => {
  const t = await startTestServer();
  addUser(t.db, { id: 1, role: 'admin', team: 'sales' });

  let queries = 0;
  const prepare = t.db.prepare.bind(t.db);
  t.db.prepare = (sql) => {
    queries += 1;
    return prepare(sql);
  };
  async function queriesForList() {
    queries = 0;
    await t.request('/api/leads', { userId: 1 });
    return queries;
  }

  addLead(t.db, { ownerId: 1 });
  const withOne = await queriesForList();
  for (let i = 0; i < 50; i++) addLead(t.db, { ownerId: 1 });
  assert.equal(await queriesForList(), withOne);
  assert.equal(withOne, 2); // the signed-in user, then the list
  await t.close();
});

test('the leads list keeps the owner name, notes count and order', async () => {
  const t = await startTestServer();
  addUser(t.db, { id: 1, role: 'admin', team: 'sales' });
  const older = addLead(t.db, { name: 'older', ownerId: 1, createdAt: '2026-12-01T00:00:00.000Z' });
  addLead(t.db, { name: 'newer', createdAt: '2026-12-02T00:00:00.000Z' });
  addNote(t.db, older, 1);
  addNote(t.db, older, 1);

  const { body } = await t.request('/api/leads', { userId: 1 });
  assert.deepEqual(
    body.map((l) => [l.name, l.owner_name, l.notes_count]),
    [
      ['newer', null, 0],
      ['older', 'User 1', 2],
    ],
  );
  await t.close();
});
