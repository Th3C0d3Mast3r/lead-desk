import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, addLead } from './helpers.js';

const enquiry = { name: 'A', email: 'a@mail.example', message: 'Hi' };

test('every copy of the API reports the same "leads today", including a new copy', async () => {
  const one = await startTestServer();
  const two = await startTestServer({ db: one.db });
  await one.request('/api/leads', { method: 'POST', body: enquiry });
  await one.request('/api/leads', { method: 'POST', body: enquiry });
  await two.request('/api/leads', { method: 'POST', body: enquiry });
  const three = await startTestServer({ db: one.db });

  for (const copy of [one, two, three]) {
    assert.equal((await copy.request('/api/stats')).body.leadsToday, 3);
  }
  await Promise.all([one.close(), two.close(), three.close()]);
});

test('"today" is the IST day', async () => {
  // 1:00 AM IST on the 19th is still the 18th in UTC.
  const t = await startTestServer({ clock: () => new Date('2026-12-19T01:00:00+05:30') });
  addLead(t.db, { createdAt: new Date('2026-12-18T23:59:00+05:30').toISOString() });
  addLead(t.db, { createdAt: new Date('2026-12-19T00:00:00+05:30').toISOString() });
  addLead(t.db, { createdAt: new Date('2026-12-19T00:30:00+05:30').toISOString() });
  assert.equal((await t.request('/api/stats')).body.leadsToday, 2);
  await t.close();
});
