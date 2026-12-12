import { rooms, sources } from './rooms.js';
import { icon } from './icons.js';
import { timeLabel, minutes, defaultQuery, shanghaiNow, nextDay, teachingDay, scheduleFor, freshReport } from './schedule.js';
import { fetchReports, read, write, submit, scores, statuses } from './feedback.js';
import { mountUniGun } from './unigun.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const t = JSON.parse($('#i18n').textContent);
const format = (key, values) => t[key].replace(/{(\w+)}/g, (_, name) => values[name]);
const panel = $('#panel');
const byId = new Map(rooms.map(room => [room.id,room]));
const language = document.documentElement.lang;
const dateFormat = new Intl.DateTimeFormat(language,{month:'short',day:'numeric',timeZone:'UTC'});
const scoreFormat = new Intl.NumberFormat(language,{minimumFractionDigits:1,maximumFractionDigits:1});
const filters = ['all','free','seats','library','daylong'];
const params = new URLSearchParams(location.search);
const select = (key, keys) => keys.includes(params.get(key)) ? params.get(key) : keys[0];
let tab = select('tab',['find','saved','mine']);
let filter = select('filter',filters);
let view = read('view') === 'list' ? 'list' : 'grid';
const initialQuery = defaultQuery();
let query = initialQuery;
let limit = 12;
let timetable, activeRoom, toastTimer;
let records = {};
let failed = false;
let pending = false;
let refreshIndex = 0;
let saved;

function notify(text) {
  clearTimeout(toastTimer);
  const toast = $('#toast');
  toast.textContent = text;
  toastTimer = setTimeout(() => toast.textContent = '', 3000);
}

function validTime() {
  return $('#from').value && $('#to').value && $('#from').value < $('#to').value;
}

function showTimes() {
  const date = $('#day').value;
  const today = shanghaiNow().day;
  const relative = date === today ? t.today : date === nextDay(today) ? t.tomorrow : '';
  const label = $('#date-label');
  label.textContent = '';
  if (date) {
    const iso = new Date(date);
    const localDate = date.slice(0,4) === today.slice(0,4) ? dateFormat.format(iso) : iso.toLocaleDateString(language,{timeZone:'UTC'});
    label.textContent = relative ? relative + ' ' + localDate : localDate;
    if (label.scrollWidth > label.clientWidth) label.textContent = localDate;
  }
  $('#invalid').hidden = !!validTime();
  $('#time-label').textContent = $('#from').value + ' – ' + $('#to').value;
}

function updateBuildings() {
  const campus = $('#campus').value;
  const choices = new Set(rooms.filter(r => !campus || r.campus === campus).map(r => r.building));
  for (const opt of $('#building').options) opt.hidden = opt.disabled = !!opt.value && !choices.has(opt.value);
  if (!choices.has($('#building').value)) $('#building').value = '';
}

function fillForm(values, initial = false) {
  $('#campus').value = initial ? params.get('campus') || '' : values.campus;
  $('#building').value = initial ? params.get('building') || '' : values.building;
  for (const field of [$('#campus'),$('#building')]) if (!field.value) field.selectedIndex = 0;
  updateBuildings();
  $('#day').value = initial ? params.get('day') || '' : values.day;
  if (!$('#day').value || $('#day').value.length !== 10) $('#day').value = values.day;
  for (const key of ['from','to']) $('#' + key).value = initial ? params.get(key) || '' : '';
  if (!validTime()) {
    $('#from').value = timeLabel(values.from);
    $('#to').value = timeLabel(values.to);
  }
  showTimes();
}

function pressed(key, value) {
  for (const el of $$('[data-' + key + ']')) el.setAttribute('aria-pressed', String(el.dataset[key] === value));
}

function syncLanguages() {
  // Preserve the current query across locale paths without sharing it with third parties.
  const q = new URLSearchParams();
  if (query.day !== initialQuery.day || query.from !== initialQuery.from || query.to !== initialQuery.to) {
    q.set('day',query.day);
    q.set('from',timeLabel(query.from));
    q.set('to',timeLabel(query.to));
  }
  for (const [k,v] of Object.entries({campus:query.campus,building:query.building,q:$('#keyword').value})) if (v) q.set(k,v);
  if (filter !== 'all') q.set('filter',filter);
  if (tab !== 'find') q.set('tab',tab);
  for (const link of $$('.languages a')) link.search = q.toString();
}

function applyQuery() {
  if (!$('#day').reportValidity()) return;
  if (!validTime()) {
    $('#time').open = true;
    $('#from').focus();
    return;
  }
  $('#time').open = false;
  query = {campus:$('#campus').value, building:$('#building').value, day:$('#day').value,
    from:minutes($('#from').value), to:minutes($('#to').value)};
  render(true);
}

function reset() {
  filter = 'all';
  $('#keyword').value = '';
  fillForm(defaultQuery());
  applyQuery();
}

function preset(key) {
  const now = shanghaiNow();
  if (key === 'now' && now.minute >= 1380) return;
  const [from,to] = {morning:[480,720],afternoon:[810,1020],evening:[1080,1260],
    now:[now.minute,now.minute + 60]}[key];
  if (key === 'now') $('#day').value = now.day;
  $('#from').value = timeLabel(from);
  $('#to').value = timeLabel(to);
  showTimes();
}

const nameOf = r => r.library ? t[r.id] : t[r.building] + ' ' + r.number;
const locationOf = r => [t[r.campus], r.library && r.id !== r.building && t[r.building],
  r.floor && format('floor',{n:r.floor})].filter(Boolean).join(' / ');
const hours = r => r.close - r.open === 1440 ? t.daylong : timeLabel(r.open) + ' – ' + timeLabel(r.close);
const badge = key => `<span class="badge ${key}">${t[key]}</span>`;
const external = (key,title) => `<a target="_blank" rel="noopener noreferrer" href="${sources[key]}">${t[title]} ${icon('external')}</a>`;
const normalize = str => str.normalize('NFKC').toLowerCase().replace(/\s/g,'');
function liveStatus(record) {
  const status = freshReport(record);
  if (!status) return '';
  const age = Math.floor((Date.now() - record.updatedAt * 1000) / 60000);
  return `${badge(status)} <small>${age < 1 ? t.justNow : format('minutes',{n:age})}</small>`;
}

function card({room:r, status, slots}) {
  const record = records[r.id];
  const isSaved = saved.has(r.id);
  const bookmark = isSaved ? t.remove : t.add;
  const score = record?.count ? scoreFormat.format(record.rating) + ' (' + record.count + ')' : t.noReviews;
  const strip = slots.map((value,i) => {
    const period = timetable?.periods[i]?.join('–') || '';
    const label = format('period',{n:i+1}) + ' ' + period + ' ' + t[value];
    return `<span class="${value}" title="${label}" aria-label="${label}">${i+1}</span>`;
  }).join('');
  return `<article class="room" data-room="${r.id}">
    <div class="identity"><div class="room-title"><h3>${nameOf(r)}</h3>${badge(status)}</div>
      <div class="location">${icon('pin')}${locationOf(r)}</div></div>
    <button class="save" data-action="save" aria-pressed="${isSaved}" title="${bookmark}" aria-label="${bookmark} ${nameOf(r)}">${icon('bookmark')}</button>
    ${r.library ? `<div class="open-hours">${icon('clock')}${hours(r)}</div>` : `<div class="strip" aria-label="${t.schedule}">${strip}</div>`}
    <div class="room-end">
      <span class="rating ${record?.count ? 'rated' : ''}">${icon('star')}${score}</span>
      ${freshReport(record) ? `<span class="live">${liveStatus(record)}</span>` : ''}
      <button class="detail" data-action="detail" aria-label="${t.details} ${nameOf(r)}">${t.details}${icon('right')}</button>
    </div>
  </article>`;
}

function matchingRooms(day) {
  const needle = normalize($('#keyword').value);
  return rooms.filter(r => {
    if (tab === 'saved' && !saved.has(r.id)) return false;
    if (tab === 'mine' && !read(r.id).review) return false;
    if (query.campus && query.campus !== r.campus || query.building && query.building !== r.building) return false;
    if (filter === 'library' && !r.library || filter === 'daylong' && r.close - r.open !== 1440) return false;
    if (filter === 'seats' && !['many','few'].includes(freshReport(records[r.id]))) return false;
    return !needle || normalize(nameOf(r) + locationOf(r) + r.id).includes(needle);
  }).map(room => ({room, ...scheduleFor(room,query,timetable,day)}))
    .filter(item => filter !== 'free' || item.status === 'free');
}

function render(restart = false) {
  if (restart) limit = 12;
  pressed('tab',tab);
  pressed('filter',filter);
  pressed('view',view);
  syncLanguages();
  const day = teachingDay(timetable,query.day);
  const matches = matchingRooms(day);
  $('#section-title').textContent = tab === 'find' ? t.spaces : t[tab];
  $('#count').textContent = format('count',{n:matches.length});
  const messages = [];
  if (timetable === null) messages.push(t.missing);
  else if (timetable && !day && !['library','daylong'].includes(filter)) messages.push(t.noTerm);
  if (failed) messages.push(t.unavailable);
  if (filter === 'seats') messages.push(t.nowOnly);
  $('#warnings').innerHTML = messages.map(s => `<p>${icon('info')}${s}</p>`).join('') +
    (failed || timetable === null ? `<button data-action="retry">${t.retry}</button>` : '');
  const cards = $('#cards');
  const focus = document.activeElement.closest('[data-room]');
  const restore = focus && '[data-room="' + focus.dataset.room + '"] [data-action="' + document.activeElement.dataset.action + '"]';
  cards.className = 'cards ' + view;
  cards.setAttribute('aria-busy',String(timetable === undefined));
  if (matches.length) cards.innerHTML = matches.slice(0,limit).map(card).join('');
  else {
    const blank = tab === 'saved' && !saved.size ? 'noSaved' :
      tab === 'mine' && !rooms.some(r => read(r.id).review) ? 'noMine' : 'noResults';
    cards.innerHTML = `<div class="empty">${icon(tab === 'saved' ? 'bookmark' : tab === 'mine' ? 'star' : 'search')}
      <p>${t[blank]}</p><button class="soft" data-action="${blank === 'noResults' ? 'reset' : 'back'}">${blank === 'noResults' ? t.clear : t.find}</button></div>`;
  }
  if (restore) $(restore)?.focus({preventScroll:true});
  $('#more').hidden = matches.length <= limit;
}

async function loadTimetable() {
  try {
    const result = await fetch('/timetable.json');
    if (!result.ok) throw new Error();
    timetable = await result.json();
  } catch { timetable = null; }
  render();
}

async function refresh() {
  const index = ++refreshIndex;
  try {
    const next = await fetchReports();
    if (index !== refreshIndex) return;
    failed = false;
    records = next;
  } catch {
    if (index !== refreshIndex) return;
    failed = true;
    records = {};
  }
  render();
  if (panel.open && $('#summary-feedback')) $('#summary-feedback').innerHTML = summary(activeRoom);
}

function dialog(title, body) {
  panel.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${title}</h2>
    <button class="close" aria-label="${t.close}" data-action="close">${icon('close')}</button></div>
    <div class="dialog-body">${body}</div>`;
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
  $('.close').focus({preventScroll:true});
}

function help() {
  const links = {schedule:'timetableLink',venues:'venueLink',hours:'hoursLink',library:'libLink',study:'studyLink',
    reserve:'reservedLink',seats:'seatsLink',campus:'portal'};
  dialog(t.help,`<h3>${t.how}</h3><div class="legend">${['free','busy','unknown','outside'].map(badge).join('')}</div>
    <p>${t.guide} ${t.note}</p><p>${t.rules}</p><p>${t.nowOnly} ${t.privacy}</p>
    <h3>${t.sources}</h3><p>${timetable ? format('range',timetable) : t.missing}</p>
    <div class="links">${Object.entries(links).map(([key,value]) => external(key,value)).join('')}</div>
    <p>${t.independent}</p>`);
}

function summary(r) {
  const record = records[r.id];
  const current = liveStatus(record) || t.noReports;
  const rating = record?.count ? `<b>${scoreFormat.format(record.rating)} / 5</b> ${format('reviews',{n:record.count})}` : t.noReviews;
  return `<section><div class="line"><h3>${t.live}</h3><button class="soft" data-action="report">${icon('chat')}${t.report}</button></div>
    <div class="live">${failed ? t.unavailable : current}</div></section>
    <section><div class="line"><h3>${t.environment}</h3><button class="soft" data-action="review">${icon('star')}${read(r.id).review ? t.reviewed : t.review}</button></div>
    <p>${failed ? t.unavailable : rating}</p>
    ${record?.count ? `<div class="metrics">${scores.map(key => `<span>${t[key]} <b>${scoreFormat.format(record[key])}</b></span>`).join('')}</div>` : ''}</section>`;
}

function details(r, message = '') {
  activeRoom = r;
  const {status,slots} = scheduleFor(r,query,timetable);
  const schedule = !r.library && timetable && !slots.includes('unknown') ?
    `<div class="periods">${slots.map((v,i) => `<div class="${v}"><b>${i+1}</b> ${timetable.periods[i].join('–')} <span>${t[v]}</span></div>`).join('')}</div>` :
    `<p>${!timetable ? t.missing : teachingDay(timetable,query.day) ? t.noRoom : t.noTerm}</p>`;
  dialog(nameOf(r),`${message ? `<p role="status" class="success">${message}</p>` : ''}
    <div class="location">${icon('pin')}${locationOf(r)}</div>
    <p>${t.hours} &nbsp; ${hours(r)}</p>
    ${r.id === 'study' ? `<p class="reserve">${t.reserveNote}</p>` : ''}
    <div class="line"><b>${query.day} &nbsp; ${timeLabel(query.from)} – ${timeLabel(query.to)}</b>${badge(status)}</div>
    <div id="summary-feedback">${summary(r)}</div>
    ${r.library ? `<p>${t.rules}</p>` : `<section><h3>${t.schedule}</h3>${schedule}<p>${t.note}</p></section>`}
    <div class="links">${external(r.source,'sourceLink')}${r.library ? external('seats','seatsLink') : external('campus','portal')}</div>`);
}

function feedback(kind) {
  const report = kind === 'report';
  const existing = read(activeRoom.id)[kind];
  const hasPrevious = report ? !!freshReport(existing) : !!existing;
  const choices = report ? `<div class="choices">${statuses.map(key =>
    `<label><input type="radio" name="status" value="${key}" ${hasPrevious && existing.status === key ? 'checked' : ''}>${t[key]}</label>`).join('')}</div>` :
    scores.map(key => `<fieldset><legend>${t[key]}</legend><div class="stars">${[1,2,3,4,5].map(n =>
      `<label><input type="radio" name="${key}" value="${n}" aria-label="${format('rating',{n})}" ${existing?.[key] === n ? 'checked' : ''}>${icon('star')}</label>`
    ).join('')}</div></fieldset>`).join('');
  dialog(t[kind],`<h3>${nameOf(activeRoom)}</h3><p>${report ? t.reportNote : t.reviewNote}</p>
    <form id="feedback" data-kind="${kind}">${choices}<p>${t.privacy}</p><p role="alert" id="form-error"></p>
      <div class="actions">${hasPrevious ? `<button class="withdraw" type="button" data-action="withdraw">${t.withdraw}</button>` : ''}
      <button class="soft" type="button" data-action="cancel">${t.cancel}</button><button class="primary" type="submit">${t.send}</button></div>
    </form>`);
}

async function send(remove) {
  if (pending) return;
  const form = $('#feedback');
  const kind = form.dataset.kind;
  const data = new FormData(form);
  const values = {};
  if (!remove) {
    if (kind === 'report') values.status = data.get('status');
    else for (const key of scores) values[key] = Number(data.get(key));
    if (Object.values(values).some(value => !value)) {
      $('#form-error').textContent = t.pick;
      return;
    }
  }
  const room = activeRoom;
  pending = true;
  form.querySelectorAll('button').forEach(btn => btn.disabled = true);
  try {
    await submit(room.id,kind,values,remove);
    const message = remove ? t.removed : t.sent;
    if (panel.open && form.isConnected) details(room,message);
    else notify(message);
    await refresh();
  } catch (e) {
    const message = ['storage','limit'].includes(e.message) ? t[e.message] : t.error;
    if (form.isConnected && panel.open) $('#form-error').textContent = message;
    else notify(message);
  } finally {
    pending = false;
    form.querySelectorAll('button').forEach(btn => btn.disabled = false);
  }
}

$('#finder').onsubmit = e => { e.preventDefault(); applyQuery(); };
$('#campus').onchange = updateBuildings;
$('#time').ontoggle = () => { $('[data-time="now"]').disabled = shanghaiNow().minute >= 1380; };
window.addEventListener('resize',showTimes);
$('#day').onclick = () => { try { $('#day').showPicker(); } catch {} };
for (const input of $$('#finder input')) input.oninput = showTimes;
$('#confirm-time').onclick = () => { if (validTime()) $('#time').open = false; };
$('#keyword').oninput = () => render(true);
$('#more').onclick = () => { limit += 12; render(); };
panel.onsubmit = e => { e.preventDefault(); send(false); };
panel.onclose = () => {
  if (activeRoom) $('[data-room="' + activeRoom.id + '"] .detail')?.focus({preventScroll:true});
  activeRoom = null;
};
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') for (const d of $$('.dropdown[open]')) d.open = false;
});
document.addEventListener('click', e => {
  for (const d of $$('.dropdown[open]')) if (!d.contains(e.target)) d.open = false;
  if (e.target === panel) {
    const rect = panel.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) panel.close();
    return;
  }
  const btn = e.target.closest('button');
  const r = byId.get(e.target.closest('[data-room]')?.dataset.room);
  if (!btn) { if (r) details(r); return; }
  const d = btn.dataset;
  if (d.tab) { tab = d.tab; reset(); }
  if (d.filter) { filter = d.filter; render(true); }
  if (d.time) preset(d.time);
  if (d.view) {
    view = d.view;
    try { write('view',view); } catch {}
    render();
  }
  switch (d.action) {
    case 'back': tab = 'find'; reset(); break;
    case 'reset': reset(); break;
    case 'save': account.toggle(r.id); break;
    case 'detail': details(r); break;
    case 'help': help(); break;
    case 'close': panel.close(); break;
    case 'retry': loadTimetable(); refresh(); break;
    case 'report': case 'review': feedback(d.action); break;
    case 'cancel': details(activeRoom); break;
    case 'withdraw': send(true); break;
  }
});

fillForm(query,true);
$('#keyword').value = (params.get('q') || '').slice(0,80);
const account = mountUniGun({
  site: 'room', root: $('#unigun'), lang: language === 'zh-Hant' ? 'fz' : language,
  read: () => read('saved').ids,
  write: ids => write('saved', { ids }),
  valid: id => byId.has(id),
  onChange(ids) {
    const initial = !saved;
    saved = ids;
    if (!initial) render();
  }
});
applyQuery();
loadTimetable();
refresh();
setInterval(() => { if (!document.hidden && !pending) refresh(); },60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
