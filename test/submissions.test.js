import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers.js';

const enquiry = { name: 'A', email: 'a@mail.example', message: 'Hi' };
const count = (db, table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
const send = (t, extra = {}) => t.request('/api/leads', { method: 'POST', body: { ...enquiry, ...extra } });

test('tapping Send several times creates one lead and one email, even across copies of the API', async () => {
  const one = await startTestServer();
  const two = await startTestServer({ db: one.db });
  const taps = await Promise.all([one, two, one, two].map((t) => send(t, { submission_id: 'tap' })));
  taps.push(await send(two, { submission_id: 'tap' })); // a late retry

  assert.equal(count(one.db, 'leads'), 1);
  assert.equal(count(one.db, 'outbox'), 1);
  assert.equal(new Set(taps.map((r) => r.body.id)).size, 1);
  assert.ok(taps.every((r) => r.status === 200 || r.status === 201));
  await Promise.all([one.close(), two.close()]);
});

test('separate enquiries are not merged', async () => {
  const t = await startTestServer();
  await send(t, { submission_id: 'first' });
  await send(t, { submission_id: 'second' });
  await send(t); // no submission id
  await send(t);
  await send(t, { submission_id: '' });
  await send(t, { submission_id: '' });
  assert.equal(count(t.db, 'leads'), 6);
  assert.equal(count(t.db, 'outbox'), 6);
  await t.close();
});

test('a lead is still saved when the thank-you email fails', async (ctx) => {
  ctx.mock.method(console, 'error', () => {});
  const mailer = { send: async () => { throw new Error('provider down'); } };
  const t = await startTestServer({ mailer });
  const res = await send(t, { submission_id: 'tap' });
  assert.equal(res.status, 201);
  assert.equal(count(t.db, 'leads'), 1);
  await t.close();
});
