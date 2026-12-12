import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import api from '../worker/index.js';
import { rooms } from '../docs/rooms.js';

const origin = 'https://room.hachile.org';
const guest = { roomId: rooms[0].id, token: 'a'.repeat(64) };
const other = { ...guest, token: 'b'.repeat(64) };

function setup(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(readFileSync(new URL('../worker/migrations/0001_feedback.sql', import.meta.url), 'utf8'));
  const env = {
    SITE_ORIGIN: origin,
    WRITES: { limit: () => ({ success: true }) },
    DB: {
      prepare(sql) {
        const stmt = db.prepare(sql);
        return { bind: (...args) => ({
          all: () => ({ results: stmt.all(...args) }),
          run: () => stmt.run(...args)
        }) };
      }
    }
  };
  function request(path, data, method = 'POST', source = origin) {
    const body = JSON.stringify(data);
    const headers = new Headers({ Origin: source });
    if (body) {
      headers.set('Content-Type', 'application/json');
      headers.set('Content-Length', Buffer.byteLength(body));
    }
    return api.fetch(new Request('https://room-api.hachile.org/api/' + path, { headers, method, body }), env);
  }
  async function room() {
    const response = await request('rooms', undefined, 'GET');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
    return (await response.json()).rooms[guest.roomId];
  }
  return { request, room, db, env };
}

test('latest report wins, withdrawal restores the previous status, expiry is immediate', async t => {
  const { request, room, db, env } = setup(t);
  assert.equal(await room(), undefined);
  for (const [who, status] of [[guest, 'many'], [other, 'class'], [guest, 'few']]) {
    const response = await request('report', { ...who, status });
    assert.equal(response.status, 200);
    assert.equal((await room()).status, status);
  }
  assert.equal(db.prepare('SELECT count(*) AS n FROM reports').get().n, 2);
  await request('report', guest, 'DELETE');
  assert.equal((await room()).status, 'class');
  db.exec('UPDATE reports SET updated_at = unixepoch() - 1800');
  assert.equal(await room(), undefined);
  await api.scheduled({}, env);
  assert.equal(db.prepare('SELECT count(*) AS n FROM reports').get().n, 0);
});

test('one review per token per room, only aggregate scores are returned', async t => {
  const { request, room, db } = setup(t);
  await request('review', { ...guest, quiet: 5, power: 4, comfort: 3 });
  await request('review', { ...guest, quiet: 1, power: 2, comfort: 3 });
  await request('review', { ...other, quiet: 3, power: 4, comfort: 5 });
  assert.deepEqual(await room(), {
    status: null, updatedAt: null, quiet: 2, power: 3, comfort: 4, rating: 3, count: 2
  });
  assert.notEqual(db.prepare('SELECT token_hash FROM reviews LIMIT 1').get().token_hash, guest.token);
  await request('report', { ...guest, status: 'closed' });
  await request('review', guest, 'DELETE');
  await request('review', guest, 'DELETE');
  assert.equal((await room()).count, 1);
  assert.equal((await room()).rating, 4);
  assert.equal((await room()).status, 'closed');
});

test('rejects foreign writes, invalid values, extra text and rate-limited requests', async t => {
  const { request, room, env } = setup(t);
  const report = { ...guest, status: 'full' };
  assert.equal((await request('report', undefined, 'OPTIONS')).status, 204);
  assert.equal((await request('report', report, 'POST', 'https://example.org')).status, 403);
  for (const invalid of [{ status: 'empty' }, { roomId: 'unlisted' }, { token: 'wrong' }, { text: 'extra' }]) {
    assert.equal((await request('report', { ...report, ...invalid })).status, 400);
  }
  for (const quiet of [0, 1.5, 6, '1']) {
    assert.equal((await request('review', { ...guest, quiet, power: 3, comfort: 4 })).status, 400);
  }
  env.WRITES.limit = () => ({ success: false });
  assert.equal((await request('report', report)).status, 429);
  assert.equal(await room(), undefined);
});
