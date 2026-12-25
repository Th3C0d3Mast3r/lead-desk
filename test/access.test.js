import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, addUser, addLead } from './helpers.js';

const ADMIN = 1;
const SALES_MANAGER = 2;
const SALES_MEMBER = 4;

async function setup() {
  const t = await startTestServer();
  addUser(t.db, { id: ADMIN, role: 'admin', team: 'sales' });
  addUser(t.db, { id: SALES_MANAGER, role: 'manager', team: 'sales' });
  addUser(t.db, { id: 3, role: 'manager', team: 'accounts' });
  addUser(t.db, { id: SALES_MEMBER, role: 'member', team: 'sales' });
  const leads = {
    unassigned: addLead(t.db, { team: 'sales' }),
    mine: addLead(t.db, { team: 'sales', ownerId: SALES_MEMBER }),
    managers: addLead(t.db, { team: 'sales', ownerId: SALES_MANAGER }),
    accounts: addLead(t.db, { team: 'accounts' }),
  };
  return { t, leads };
}

const allowed = {
  [ADMIN]: ['unassigned', 'mine', 'managers', 'accounts'],
  [SALES_MANAGER]: ['unassigned', 'mine', 'managers'],
  [SALES_MEMBER]: ['unassigned', 'mine'],
};
const roles = { [ADMIN]: 'admin', [SALES_MANAGER]: 'manager', [SALES_MEMBER]: 'member' };

for (const [userId, names] of Object.entries(allowed)) {
  test(`${roles[userId]}: list, open and add note all follow the same access rule`, async () => {
    const { t, leads } = await setup();

    const list = await t.request('/api/leads', { userId });
    assert.deepEqual(list.body.map((l) => l.id).sort(), names.map((n) => leads[n]).sort());

    for (const [name, id] of Object.entries(leads)) {
      const canSee = names.includes(name);
      const open = await t.request(`/api/leads/${id}`, { userId });
      assert.equal(open.status, canSee ? 200 : 404, `open ${name}`);
      const note = await t.request(`/api/leads/${id}/notes`, { method: 'POST', userId, body: { text: 'Hi' } });
      assert.equal(note.status, canSee ? 201 : 404, `add note to ${name}`);
      const { n } = t.db.prepare('SELECT COUNT(*) AS n FROM notes WHERE lead_id = ?').get(id);
      assert.equal(n, canSee ? 1 : 0, `notes saved on ${name}`);
    }
    await t.close();
  });
}

test('a hidden lead looks exactly like one that does not exist', async () => {
  const { t, leads } = await setup();
  const hidden = await t.request(`/api/leads/${leads.accounts}`, { userId: SALES_MANAGER });
  const missing = await t.request('/api/leads/99999', { userId: SALES_MANAGER });
  assert.deepEqual(hidden, missing);
  await t.close();
});
