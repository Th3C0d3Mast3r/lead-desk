import { test } from 'node:test';
import assert from 'node:assert/strict';
import { digestWindow, runDigest } from '../server/lib/digest.js';
import { freshDb, addLead } from './helpers.js';

// 9:00 AM IST on 19 December, when the scheduler runs.
const NOW = new Date('2026-12-19T09:00:00+05:30');

for (const tz of ['UTC', 'Asia/Kolkata']) {
  test(`summary covers the whole IST day when the server clock is ${tz}`, async (t) => {
    const oldTz = process.env.TZ;
    process.env.TZ = tz;
    t.after(() => {
      if (oldTz === undefined) delete process.env.TZ;
      else process.env.TZ = oldTz;
    });
    assert.equal(NOW.getTimezoneOffset(), tz === 'UTC' ? 0 : -330, 'time zone change took effect');

    const { ymd, start, end } = digestWindow(NOW);
    assert.equal(ymd, '2026-12-18');
    assert.equal(start.toISOString(), '2026-12-17T18:30:00.000Z');
    assert.equal(end.toISOString(), '2026-12-18T18:29:59.999Z');

    const db = freshDb();
    const add = (name, ist) => addLead(db, { name, createdAt: new Date(`${ist}+05:30`).toISOString() });
    add('day before', '2026-12-17T23:59:59.999');
    add('midnight', '2026-12-18T00:00:00.000');
    add('late night', '2026-12-18T02:00:00.000');
    add('last moment', '2026-12-18T23:59:59.999');
    add('today', '2026-12-19T00:00:00.000');

    const digest = await runDigest(db, { send: async () => {} }, NOW);
    assert.deepEqual(
      digest.leads.map((l) => l.name),
      ['midnight', 'late night', 'last moment'],
    );
  });
}
