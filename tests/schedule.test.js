import assert from 'node:assert/strict';
import test from 'node:test';
import { rooms } from '../docs/rooms.js';
import {
  defaultQuery, freshReport, minutes, scheduleFor, shanghaiNow, teachingDay, timeLabel
} from '../docs/schedule.js';
import term from '../docs/timetable.json' with { type: 'json' };

const directory = new Map(rooms.map(room => [room.id, room]));

function query(id, day, from, to, data = term) {
  return scheduleFor(directory.get(id), { day, from: minutes(from), to: minutes(to) }, data);
}

test('the published timetable covers both campuses and references unique, known classrooms', () => {
  assert.equal(directory.size, rooms.length);
  assert.equal(term.periods.length, 11);
  assert.ok(Object.keys(term.rooms).length >= 190);
  const campuses = new Set();
  for (const [id, records] of Object.entries(term.rooms)) {
    const room = directory.get(id);
    assert.ok(room && !room.library, id);
    campuses.add(room.campus);
    assert.ok(records.length, id);
    for (const [weekday, first, last, weeks] of records) {
      assert.ok(Number.isInteger(weekday) && weekday >= 1 && weekday <= 7, id);
      assert.ok(Number.isInteger(first) && Number.isInteger(last) &&
        first >= 1 && first <= last && last <= term.periods.length, id);
      assert.ok(weeks.length && weeks.every(w => Number.isInteger(w) && w >= 1 && w <= 16), id);
    }
  }
  assert.deepEqual(campuses, new Set(['siping', 'jiading']));
});

test('teaching weeks start on Mondays and exclude holidays and exam weeks', () => {
  assert.deepEqual(teachingDay(term, '2026-09-14'), { week: 1, weekday: 1 });
  assert.deepEqual(teachingDay(term, '2026-12-13'), { week: 13, weekday: 7 });
  assert.deepEqual(teachingDay(term, '2026-12-31'), { week: 16, weekday: 4 });
  for (const day of ['2026-09-13', '2026-09-25', '2026-10-01', '2026-10-06',
    '2026-10-07', '2027-01-01', '2027-01-03', '2027-01-04']) {
    assert.equal(teachingDay(term, day), null, day);
    assert.equal(query('north-101', day, '08:00', '09:00').status, 'unknown', day);
  }
});

test('make-up weekends use the displaced teaching week and weekday', () => {
  assert.deepEqual(teachingDay(term, '2026-09-20'), { week: 4, weekday: 2 });
  assert.deepEqual(teachingDay(term, '2026-10-10'), { week: 4, weekday: 3 });
  assert.equal(query('north-101', '2026-09-20', '15:30', '16:15').status, 'busy');
  assert.equal(query('bo-201', '2026-10-10', '10:00', '10:45').status, 'busy');
});

test('room slots respect alternating weeks and courses ending before week 16', () => {
  const odd = query('north-101', '2026-09-17', '10:00', '11:35');
  const even = query('north-101', '2026-09-24', '10:00', '11:35');
  assert.equal(odd.status, 'free');
  assert.deepEqual(odd.slots.slice(1, 5), ['busy', 'free', 'free', 'busy']);
  assert.equal(even.status, 'busy');
  assert.deepEqual(even.slots.slice(2, 4), ['busy', 'busy']);
  assert.equal(query('bo-201', '2026-11-30', '13:30', '14:15').status, 'busy');
  assert.equal(query('bo-201', '2026-12-07', '13:30', '14:15').status, 'free');
});

test('a lesson includes its internal break but excludes both adjacent intervals', () => {
  const status = (from, to) => query('north-101', '2026-09-14', from, to).status;
  assert.equal(status('07:00', '08:00'), 'free');
  assert.equal(status('07:59', '08:01'), 'busy');
  assert.equal(status('08:45', '08:50'), 'busy');
  assert.equal(status('09:35', '10:00'), 'free');
  assert.equal(status('20:54', '21:00'), 'busy');
  assert.equal(status('20:55', '22:00'), 'free');
});

test('unlisted classrooms, empty records and missing data never imply availability', () => {
  for (const [id, data] of [['zhangwu-203', term], ['north-118', term],
    ['south-101', { ...term, rooms: { 'south-101': [] } }], ['north-101', null]]) {
    assert.deepEqual(query(id, '2026-09-14', '08:00', '09:00', data),
      { status: 'unknown', slots: Array(11).fill('unknown') }, id);
  }
});

test('opening hours cover the entire requested interval, including 24-hour study rooms', () => {
  const day = '2026-09-14';
  assert.equal(query('north-101', day, '06:59', '08:30').status, 'outside');
  assert.equal(query('zhangwu-203', day, '21:00', '22:01').status, 'outside');
  assert.equal(query('german', day, '07:29', '08:30').status, 'outside');
  assert.deepEqual(query('reading', day, '07:30', '22:30'), { status: 'open', slots: [] });
  assert.equal(query('reading', day, '22:00', '22:31').status, 'outside');
  assert.deepEqual(query('study', day, '00:00', '24:00', null), { status: 'open', slots: [] });
});

test('Shanghai clock and the evening cutoff move default searches to the correct day', () => {
  const instant = Date.parse('2026-12-31T16:00:00Z');
  assert.deepEqual(shanghaiNow(instant), { day: '2027-01-01', minute: 0 });
  for (const [time, date, start] of [['06:59', '2026-12-31', '08:00'],
    ['07:00', '2026-12-31', '07:00'], ['20:59', '2026-12-31', '20:59'],
    ['21:00', '2027-01-01', '08:00']]) {
    const result = defaultQuery({ day: '2026-12-31', minute: minutes(time) });
    assert.equal(result.day, date);
    assert.equal(timeLabel(result.from), start);
    assert.equal(result.to - result.from, 60);
  }
});

test('reports use Unix seconds and expire at exactly thirty minutes', () => {
  const now = Date.parse('2026-12-13T04:00:00Z');
  const report = { status: 'few', updatedAt: now / 1000 };
  assert.equal(freshReport(report, now + 1_799_999), 'few');
  assert.equal(freshReport(report, now + 1_800_000), null);
  assert.equal(freshReport({ status: null, updatedAt: null, rating: 5 }, now), null);
  assert.equal(freshReport(undefined, now), null);
});
