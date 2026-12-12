const dayLength = 86400000;
const pad = number => String(number).padStart(2, '0');

export function timeLabel(minutes) {
  return pad(Math.floor(minutes / 60)) + ':' + pad(minutes % 60);
}

export function minutes(value) {
  const [hour, minute] = value.split(':').map(Number);
  return hour * 60 + minute;
}

export function shanghaiNow(now = Date.now()) {
  const local = new Date(now + 8 * 3600000);
  return { day: local.toISOString().slice(0,10), minute: local.getUTCHours() * 60 + local.getUTCMinutes() };
}

export function nextDay(day) {
  return new Date(Date.parse(day) + dayLength).toISOString().slice(0,10);
}

export function defaultQuery(now = shanghaiNow()) {
  const nextMorning = now.minute >= 21 * 60;
  const from = now.minute < 420 || nextMorning ? 480 : now.minute;
  return { day: nextMorning ? nextDay(now.day) : now.day, from, to: from + 60, campus:'', building:'' };
}

export function teachingDay(data, day) {
  if (!data || day < data.start || day > data.end) return null;
  const target = Object.hasOwn(data.exceptions, day) ? data.exceptions[day] : day;
  if (!target) return null;
  const offset = (Date.parse(target) - Date.parse(data.start)) / dayLength;
  return { week: Math.floor(offset / 7) + 1, weekday: offset % 7 + 1 };
}

// Periods are half-open intervals. The short breaks within one continuous
// course are occupied too, even when a query only spans that break.
export function scheduleFor(room, query, data, day = teachingDay(data, query.day)) {
  const inside = query.from >= room.open && query.to <= room.close;
  if (room.library) return { status: inside ? 'open' : 'outside', slots: [] };
  const records = data?.rooms[room.id];
  const known = day && records?.length;
  const slots = Array(data?.periods.length || 11).fill(known ? 'free' : 'unknown');
  let status = known ? 'free' : 'unknown';
  if (known) {
    for (const [weekday, first, last, weeks] of records) {
      if (day.weekday !== weekday || !weeks.includes(day.week)) continue;
      slots.fill('busy', first - 1, last);
      const start = minutes(data.periods[first - 1][0]);
      const end = minutes(data.periods[last - 1][1]);
      if (start < query.to && end > query.from) status = 'busy';
    }
  }
  return { status: inside ? status : 'outside', slots };
}

export function freshReport(record, now = Date.now()) {
  return record?.status && record.updatedAt * 1000 + 1800000 > now ? record.status : null;
}
