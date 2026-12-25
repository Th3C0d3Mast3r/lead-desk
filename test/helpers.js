import { openDb, migrate } from '../server/db.js';
import { createApp } from '../server/app.js';
import { createMailer } from '../server/lib/mailer.js';

export function freshDb() {
  const db = openDb(':memory:');
  migrate(db);
  return db;
}

// Starts the API on a random port with a fresh in-memory database.
// Pass the same `db` to two servers to act like two copies of the API in production.
export async function startTestServer({ clock, db = freshDb(), mailer = createMailer(db, { delayMs: 5 }) } = {}) {
  const app = createApp({ db, mailer, clock });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  server.unref(); // a failed test must not keep the test run open
  const base = `http://127.0.0.1:${server.address().port}`;

  async function request(path, { method = 'GET', body, userId } = {}) {
    const res = await fetch(base + path, {
      method,
      headers: { 'content-type': 'application/json', ...(userId ? { 'x-user-id': String(userId) } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json().catch(() => null) };
  }

  return { db, request, close: () => new Promise((r) => server.close(r)) };
}

export function addUser(db, { id, role, team }) {
  db.prepare('INSERT INTO users (id, name, email, role, team) VALUES (?, ?, ?, ?, ?)').run(
    id,
    `User ${id}`,
    `user${id}@test.example`,
    role,
    team,
  );
}

export function addLead(db, { name = 'Lead', team = 'sales', ownerId = null, createdAt = new Date().toISOString() } = {}) {
  const result = db
    .prepare('INSERT INTO leads (name, email, message, team, owner_id, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(name, 'lead@mail.example', 'Hello', team, ownerId, createdAt);
  return Number(result.lastInsertRowid);
}
