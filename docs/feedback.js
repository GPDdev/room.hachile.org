import { freshReport } from './schedule.js';

const api = location.hostname === 'room.hachile.org' ? 'https://room-api.hachile.org' : '';
const prefix = 'tongji-room:v1:';
export const scores = ['quiet','power','comfort'];
export const statuses = ['many','few','full','class','closed'];

export function read(key) {
  try { return JSON.parse(localStorage.getItem(prefix + key)) || {}; }
  catch { return {}; }
}

export function write(key, value) {
  try { localStorage.setItem(prefix + key, JSON.stringify(value)); }
  catch { throw new Error('storage'); }
}

export async function fetchReports() {
  const result = await fetch(api + '/api/rooms', { cache:'no-store', signal:AbortSignal.timeout(8500) });
  if (!result.ok) throw new Error('unavailable');
  const { rooms } = await result.json();
  if (!rooms) throw new Error('unavailable');
  return rooms;
}

function newToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2,'0')).join('');
}

export async function submit(roomId, kind, values, remove) {
  const record = read(roomId);
  record.token ||= newToken();
  write(roomId, record);
  const result = await fetch(api + '/api/' + kind, {
    method:remove ? 'DELETE' : 'POST',
    headers:{ 'Content-Type':'application/json' },
    body:JSON.stringify({roomId,token:record.token, ...values}),
    signal:AbortSignal.timeout(12000)
  });
  if (result.status === 429) throw new Error('limit');
  if (!result.ok || !(await result.json()).ok) throw new Error('error');
  if (remove) delete record[kind];
  else record[kind] = {...values,updatedAt:Math.floor(Date.now()/1000)};
  if (!freshReport(record.report)) delete record.report;
  write(roomId, record);
}
