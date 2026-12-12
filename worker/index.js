import { rooms } from '../docs/rooms.js';

const validRooms = new Set(rooms.map(room => room.id));
const statuses = new Set(['many', 'few', 'full', 'class', 'closed']);
const dimensions = ['quiet', 'power', 'comfort'];
const reportCutoff = () => Math.floor(Date.now() / 1000) - 30 * 60;

async function digest(value) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function summary(db) {
  // An updated report gets a new sequence number, even within the same second.
  const { results } = await db.prepare(`
    WITH latest AS (
      SELECT room_id, MAX(seq) AS seq FROM reports WHERE updated_at > ? GROUP BY room_id
    ), scores AS (
      SELECT room_id, COUNT(*) AS count, ROUND(AVG(quiet + power + comfort) / 3, 1) AS rating,
        ROUND(AVG(quiet), 1) AS quiet, ROUND(AVG(power), 1) AS power, ROUND(AVG(comfort), 1) AS comfort
      FROM reviews GROUP BY room_id
    ), ids AS (
      SELECT room_id FROM latest UNION SELECT room_id FROM scores
    )
    SELECT ids.room_id, r.status, r.updated_at AS updatedAt, scores.rating,
      COALESCE(scores.count, 0) AS count, scores.quiet, scores.power, scores.comfort
    FROM ids LEFT JOIN latest USING (room_id)
      LEFT JOIN reports r ON r.seq = latest.seq LEFT JOIN scores ON scores.room_id = ids.room_id
  `).bind(reportCutoff()).all();
  const feedback = {};
  for (const { room_id, ...fields } of results) {
    if (validRooms.has(room_id)) feedback[room_id] = fields;
  }
  return { rooms: feedback };
}

function validInput(data, isReport, removing) {
  if (!data || !validRooms.has(data.roomId) || typeof data.token !== 'string' ||
      !/^[a-f0-9]{64}$/.test(data.token)) return false;
  const count = Object.keys(data).length;
  if (removing) return count === 2;
  if (isReport) return count === 3 && statuses.has(data.status);
  return count === 5 && dimensions.every(key =>
    Number.isInteger(data[key]) && data[key] >= 1 && data[key] <= 5);
}

async function save(db, data, isReport, removing) {
  const hash = await digest(data.roomId + ':' + data.token);
  if (removing) {
    const sql = isReport ? 'DELETE FROM reports WHERE room_id = ? AND token_hash = ?'
                         : 'DELETE FROM reviews WHERE room_id = ? AND token_hash = ?';
    await db.prepare(sql).bind(data.roomId, hash).run();
  } else if (isReport) {
    await db.prepare(`
      INSERT OR REPLACE INTO reports (room_id, token_hash, status, updated_at)
      VALUES (?, ?, ?, ?)
    `).bind(data.roomId, hash, data.status, Math.floor(Date.now() / 1000)).run();
  } else {
    await db.prepare(`
      INSERT INTO reviews (room_id, token_hash, quiet, power, comfort) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(room_id, token_hash) DO UPDATE SET
        quiet = excluded.quiet, power = excluded.power, comfort = excluded.comfort
    `).bind(data.roomId, hash, data.quiet, data.power, data.comfort).run();
  }
}

export default {
  async scheduled(event, env) {
    await env.DB.prepare('DELETE FROM reports WHERE updated_at <= ?').bind(reportCutoff()).run();
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    const allowed = env.SITE_ORIGIN === 'same-origin' ? url.origin : env.SITE_ORIGIN;
    const origin = request.headers.get('Origin');
    const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin' });
    const send = (data, status = 200) => Response.json(data, { status, headers });
    if (origin && origin === allowed) headers.set('Access-Control-Allow-Origin', origin);
    try {
      if (url.pathname === '/api/rooms' && request.method === 'GET') {
        return send(await summary(env.DB));
      }
      const isReport = url.pathname === '/api/report';
      if (!isReport && url.pathname !== '/api/review' && url.pathname !== '/api/rooms') {
        return send({ error: 'not_found' }, 404);
      }
      if (!origin || origin !== allowed) return send({ error: 'forbidden_origin' }, 403);
      if (request.method === 'OPTIONS') {
        headers.set('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
        headers.set('Access-Control-Allow-Headers', 'Content-Type');
        headers.set('Access-Control-Max-Age', '3600');
        return new Response(null, { status: 204, headers });
      }
      const removing = request.method === 'DELETE';
      if (url.pathname === '/api/rooms' || (!removing && request.method !== 'POST')) {
        return send({ error: 'method_not_allowed' }, 405);
      }
      const key = await digest(request.headers.get('CF-Connecting-IP') || 'local');
      const { success } = await env.WRITES.limit({ key });
      if (!success) return send({ error: 'rate_limited' }, 429);
      const mime = request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
      if (mime !== 'application/json') return send({ error: 'invalid_content_type' }, 415);
      const length = Number(request.headers.get('Content-Length'));
      if (!length || length > 1024) return send({ error: 'invalid_length' }, 413);
      const data = await request.json().catch(() => null);
      if (!validInput(data, isReport, removing)) return send({ error: 'invalid_fields' }, 400);
      await save(env.DB, data, isReport, removing);
      return send({ ok: true });
    } catch {
      return send({ error: 'service_unavailable' }, 503);
    }
  }
};
