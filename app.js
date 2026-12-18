const DB = 'https://scheduler-pw-tf.aws-ap-southeast-2.turso.io/v2/pipeline';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const fmtD = (s, o) => parse(s).toLocaleDateString(undefined, { timeZone: 'UTC', ...o });
const UNITS = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' };
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const PEOPLE = ['Brett', 'Demi'];
const PRIORITY = ['Low', 'Normal', 'High'];

// Lucide line icons
const ICONS = {
  left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>',
  settings: '<path d="M20 7h-9M14 17H5"/><circle cx="17" cy="17" r="3"/><circle cx="7" cy="7" r="3"/>',
  list: '<path d="M3 6h.01M3 12h.01M3 18h.01M8 6h13M8 12h13M8 18h13"/>',
  week: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M9 10v12M15 10v12"/>',
  month: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01"/>',
  plus: '<path d="M5 12h14M12 5v14"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>', check: '<path d="M20 6 9 17l-5-5"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  trash: '<path d="M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
  flag: '<path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"/>',
  tag: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
};
const icon = n => `<svg class="i i-${n}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

const S = { view: 'day', day: today(), entries: [], loaded: false, current: null, editing: null, mine: false, done: new Map() };

// ---------- data ----------
const arg = v => v == null ? { type: 'null' } : Number.isInteger(v) ? { type: 'integer', value: String(v) } : { type: 'text', value: String(v) };
async function q(sql, args = []) {
  const res = await fetch(DB, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + localStorage.token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ requests: [{ type: 'execute', stmt: { sql, args: args.map(arg) } }, { type: 'close' }] }),
  });
  if (res.status === 401 || res.status === 403) { openSettings('That token was rejected. Paste a valid one.'); throw new Error('auth'); }
  if (!res.ok) throw new Error(`Database error (${res.status})`);
  const r = (await res.json()).results[0];
  if (r.type === 'error') throw new Error(r.error.message);
  const { cols, rows } = r.response.result;
  return rows.map(row => Object.fromEntries(row.map((v, i) => [cols[i].name, v.type === 'integer' ? Number(v.value) : v.value ?? null])));
}
const fail = err => err.message === 'auth' || toast(err.message === 'Failed to fetch' ? "Can't reach the database. Check your connection." : err.message, 'err');

// ponytail: loads every entry and expands repeats client-side; filter by date in SQL if this grows past a few thousand rows
async function load() {
  try {
    const [entries, done] = await Promise.all([q('SELECT * FROM entries'), q('SELECT entry_id, day, who FROM done')]);
    S.entries = entries;
    S.done = new Map(done.map(d => [key(d.entry_id, d.day), d.who]));
    S.loaded = true;
    render();
  } catch (e) { fail(e); }
}

// ---------- views ----------
// "Mine" = assigned to me or to everyone
const mine = e => !S.mine || e.assignee === 'All' || e.assignee === localStorage.name;
const on = day => S.entries.filter(e => mine(e) && occursOn(e, day))
  .sort((a, b) => (a.time || '').localeCompare(b.time || '') || b.priority - a.priority || a.title.localeCompare(b.title));

const key = (id, day) => id + '|' + day; // completions are per occurrence
const row = (e, day, i) => {
  const sub = [e.category, e.assignee !== 'All' && e.assignee].filter(Boolean).map(esc).join(' · ');
  const k = key(e.id, day), done = S.done.has(k);
  return `<div class="row p${e.priority} ${done ? 'done' : ''}" style="--i:${i}">
  <button class="tick" data-tick="${k}" aria-pressed="${done}" aria-label="Done: ${esc(e.title)}"><span class="box">${icon('check')}</span></button>
  <button class="open" data-id="${e.id}" data-on="${day}">
  <span class="tm">${e.time ? esc(e.time) + (e.end_time ? `<small>${esc(e.end_time)}</small>` : '') : '<span class="kicker">All day</span>'}</span>
  <span class="ti"><span class="tt">${esc(e.title)}</span>${sub ? `<span class="sub">${sub}</span>` : ''}</span>
  ${e.priority === 2 ? icon('flag') : ''}${e.freq !== 'none' ? icon('repeat') : ''}</button></div>`;
};

// Optimistic: flip it on screen, roll back if the write fails
async function tick(k) {
  const was = S.done.has(k), prev = S.done.get(k), [id, day] = k.split('|');
  const paint = on => document.querySelectorAll(`[data-tick="${k}"]`).forEach(b => {
    b.setAttribute('aria-pressed', on); b.closest('.row').classList.toggle('done', on);
  });
  was ? S.done.delete(k) : S.done.set(k, localStorage.name);
  paint(!was);
  try {
    if (was) await q('DELETE FROM done WHERE entry_id = ? AND day = ?', [+id, day]);
    else await q('INSERT OR REPLACE INTO done (entry_id, day, who) VALUES (?, ?, ?)', [+id, day, localStorage.name]);
  } catch (err) { was ? S.done.set(k, prev) : S.done.delete(k); paint(was); fail(err); }
}

const filterBar = () => `<div class="seg" role="group" aria-label="Show">
  <button data-mine="0" aria-pressed="${!S.mine}">Everyone</button><button data-mine="1" aria-pressed="${S.mine}">Mine</button></div>`;

function relDay(d) {
  const t = today();
  return { [t]: 'Today', [addDays(t, 1)]: 'Tomorrow', [addDays(t, -1)]: 'Yesterday' }[d];
}

function dayView() {
  const t = today(), items = on(S.day);
  const strip = range(weekStart(S.day), 7).map(d => `<button data-day="${d}" aria-pressed="${d === S.day}" class="${d === t ? 'today' : ''}"
    aria-label="${fmtD(d, { weekday: 'long', day: 'numeric', month: 'long' })}">
    <span class="dow">${fmtD(d, { weekday: 'narrow' })}</span><span class="n">${+d.slice(8)}</span>
    <span class="dot ${on(d).length ? '' : 'no'}"></span></button>`).join('');
  return `<div class="strip">${strip}</div>` + (items.length
    ? `<div class="list">${items.map((e, i) => row(e, S.day, i)).join('')}</div>`
    : `<div class="empty">${icon('month')}<p>Nothing on ${relDay(S.day)?.toLowerCase() || fmtD(S.day, { weekday: 'long', day: 'numeric', month: 'long' })}.</p>
       <button class="btn" data-add>${icon('plus')}Add something</button></div>`);
}

function weekView() {
  const t = today();
  return `<div class="weekv">${range(weekStart(S.day), 7).map(d => {
    const items = on(d);
    return `<section class="card ${d === t ? 'today' : ''}">
      <button class="notch" data-day="${d}">${fmtD(d, { weekday: 'short', day: 'numeric' })}</button>
      ${items.length ? items.map((e, i) => row(e, d, i)).join('') : '<p class="none">Nothing planned</p>'}</section>`;
  }).join('')}</div>`;
}

function monthView() {
  const t = today(), first = S.day.slice(0, 8) + '01', start = weekStart(first), m = S.day.slice(5, 7);
  const weeks = Math.ceil((diff(start, first) + daysIn(first)) / 7);
  const head = range(start, 7).map(d => `<span class="kicker">${fmtD(d, { weekday: 'narrow' })}</span>`).join('');
  const cells = range(start, weeks * 7).map((d, i) => {
    const items = on(d);
    return `<button class="cell ${d.slice(5, 7) !== m ? 'out' : ''} ${d === t ? 'today' : ''}" data-day="${d}" aria-pressed="${d === S.day}" style="animation-delay:${i * 6}ms"
      aria-label="${fmtD(d, { weekday: 'long', day: 'numeric', month: 'long' })}, ${items.length} ${items.length === 1 ? 'entry' : 'entries'}">
      <span class="n">${+d.slice(8)}</span>
      <span class="dots">${items.slice(0, 3).map(e => `<b class="p${e.priority}"></b>`).join('')}</span>
      <span class="chips">${items.slice(0, 3).map(e => `<span class="p${e.priority} ${S.done.has(key(e.id, d)) ? 'done' : ''}">${esc(e.title)}</span>`).join('')}${items.length > 3 ? `<span class="more">+${items.length - 3}</span>` : ''}</span>
    </button>`;
  }).join('');
  return `<div class="monthv">${head}${cells}</div>`;
}

// Everyone/Mine + Today, then the date heading (tap to pick a date; arrows only show with a mouse)
function controls() {
  const short = { day: 'numeric', month: 'short' };
  let k = S.day.slice(0, 4), b;
  if (S.view === 'day') { k = relDay(S.day) || k; b = fmtD(S.day, { weekday: 'short', ...short }); }
  else if (S.view === 'week') {
    const ws = weekStart(S.day), we = addDays(ws, 6);
    b = (ws.slice(5, 7) === we.slice(5, 7) ? +ws.slice(8) : fmtD(ws, short)) + ' – ' + fmtD(we, short);
  } else b = fmtD(S.day, { month: 'long' });
  return `<div class="ctl">${filterBar()}<button class="btn sm" data-today>Today</button></div>
    <div class="head">
      <button class="ib step" data-step="-1" aria-label="Previous">${icon('left')}</button>
      <span class="whenw"><button class="when" data-pick aria-label="Pick a date"><span class="kicker">${k}</span><b>${b}</b></button>
        <input type="date" id="jump" tabindex="-1" aria-hidden="true" value="${S.day}"></span>
      <button class="ib step" data-step="1" aria-label="Next">${icon('right')}</button>
    </div>`;
}

function render() {
  for (const b of document.querySelectorAll('.nav button')) b.setAttribute('aria-pressed', b.dataset.view === S.view);
  const main = $('#main');
  main.className = S.view;
  main.innerHTML = controls() + (!S.loaded ? `<div class="list">${'<div class="sk"></div>'.repeat(4)}</div>`
    : (S.view === 'day' ? dayView() : S.view === 'week' ? weekView() : monthView()))
    + `<button class="setlink" data-settings>${icon('settings')}Settings</button>`;
}

function step(dir) {
  S.day = S.view === 'month' ? addMonths(S.day, dir) : addDays(S.day, S.view === 'week' ? 7 * dir : dir);
  render();
}

// ---------- details ----------
function describe(e) {
  if (e.freq === 'none') return 'Does not repeat';
  const u = UNITS[e.freq];
  let s = e.every > 1 ? `Every ${e.every} ${u}s` : `Every ${u}`;
  if (e.freq === 'weekly') s += ' on ' + (e.days ? e.days.split(',') : [weekday(e.date)]).map(d => DOW[d]).join(', ');
  if (e.freq === 'monthly') s += ' on the ' + ordinal(+e.date.slice(8));
  if (e.freq === 'yearly') s += ' on ' + fmtD(e.date, { day: 'numeric', month: 'long' });
  return s + (e.until ? ', until ' + fmtD(e.until, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
}
const ordinal = n => n + (n > 10 && n < 14 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
const stamp = s => s ? new Date(s.replace(' ', 'T') + 'Z').toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';

function openDetails(id, day) {
  const e = S.entries.find(x => x.id === id);
  if (!e) return;
  S.current = e;
  $('#dWhen').textContent = fmtD(day, { weekday: 'short', day: 'numeric', month: 'short' }) + ' · ' +
    (e.time ? e.time + (e.end_time ? '–' + e.end_time : '') : 'All day');
  const k = key(e.id, day);
  $('#dBody').innerHTML = `<h2 id="dTitle">${esc(e.title)}</h2>
    ${S.done.has(k) ? `<p class="meta hi">${icon('check')}<span>Done${S.done.get(k) ? ' by ' + esc(S.done.get(k)) : ''}</span></p>` : ''}
    <p class="meta">${icon('users')}<span>For ${e.assignee === 'All' ? 'everyone' : esc(e.assignee)}</span></p>
    <p class="meta pri p${e.priority}">${icon('flag')}<span>${PRIORITY[e.priority]} priority</span></p>
    ${e.category ? `<p class="meta">${icon('tag')}<span>${esc(e.category)}</span></p>` : ''}
    <p class="meta">${icon('repeat')}<span>${esc(describe(e))}</span></p>
    ${e.notes ? `<p class="notes">${esc(e.notes)}</p>` : ''}
    <p class="meta">${icon('pencil')}<span>${e.who ? 'Edited by ' + esc(e.who) + ' · ' : ''}${esc(stamp(e.updated_at))}</span></p>`;
  $('#detail').showModal();
}

$('#del').onclick = async () => {
  const e = S.current;
  if (!confirm(e.freq === 'none' ? `Delete “${e.title}”?` : `Delete every occurrence of “${e.title}”?`)) return;
  try {
    await q('DELETE FROM entries WHERE id = ?', [e.id]);
    q('DELETE FROM done WHERE entry_id = ?', [e.id]).catch(() => {}); // leftovers are harmless
    $('#detail').close(); toast('Deleted'); load();
  } catch (err) { fail(err); }
};
$('#edit').onclick = () => openForm(S.current);

// ---------- add / edit ----------
const FIELDS = ['title', 'date', 'time', 'end_time', 'freq', 'every', 'until', 'notes', 'category', 'priority', 'assignee'];
function openForm(e) {
  S.editing = e || null;
  const form = $('#entry'), el = form.elements;
  form.reset();
  // categories are free text; suggest the ones already in use
  $('#cats').innerHTML = [...new Set(S.entries.map(x => x.category).filter(Boolean))].sort()
    .map(c => `<option value="${esc(c)}">`).join('');
  const v = e || { date: S.day };
  for (const k of FIELDS) if (v[k] != null) el[k].value = v[k];
  const days = (v.days || '').split(',');
  for (const c of el.days) c.checked = days.includes(c.value);
  $('#fTitle').textContent = e ? 'Edit entry' : 'New entry';
  $('#series').hidden = !e || e.freq === 'none';
  syncRepeat();
  $('#detail').close();
  $('#form').showModal();
  if (!e) el.title.focus();
}

function syncRepeat() {
  const el = $('#entry').elements, f = el.freq.value, n = +el.every.value || 1;
  $('#repeat').hidden = f === 'none';
  $('#days').hidden = f !== 'weekly';
  $('#unit').textContent = f in UNITS ? UNITS[f] + (n === 1 ? '' : 's') : '';
  // weekly with no day ticked repeats on the start date's weekday, so show that
  if (f === 'weekly' && el.date.value && ![...el.days].some(c => c.checked))
    for (const c of el.days) c.checked = +c.value === weekday(el.date.value);
}
$('#entry').addEventListener('input', syncRepeat);

$('#entry').onsubmit = async ev => {
  ev.preventDefault();
  const form = ev.target, el = form.elements, f = el.freq.value, repeats = f !== 'none';
  const d = {
    title: el.title.value.trim(), notes: el.notes.value.trim(), date: el.date.value,
    time: el.time.value || null, end_time: (el.time.value && el.end_time.value) || null,
    freq: f, every: repeats ? Math.min(99, Math.max(1, parseInt(el.every.value) || 1)) : 1,
    days: f === 'weekly' ? new FormData(form).getAll('days').join(',') : '',
    until: (repeats && el.until.value) || null, who: localStorage.name || '',
    category: el.category.value.trim(), priority: +el.priority.value, assignee: el.assignee.value,
  };
  if (!d.title) return toast('Give it a title', 'err'), el.title.focus();
  if (!d.date) return toast('Pick a date', 'err'), el.date.focus();
  if (d.end_time && d.end_time < d.time) return toast('End time is before the start time', 'err');
  if (d.until && d.until < d.date) return toast('“Until” is before the start date', 'err');
  const cols = Object.keys(d), vals = Object.values(d);
  try {
    // ponytail: last write wins if two people edit the same entry at once
    if (S.editing) await q(`UPDATE entries SET ${cols.map(c => c + ' = ?')}, updated_at = datetime('now') WHERE id = ?`, [...vals, S.editing.id]);
    else await q(`INSERT INTO entries (${cols}) VALUES (${cols.map(() => '?')})`, vals);
    $('#form').close();
    toast(S.editing ? 'Saved' : 'Added');
    if (!S.editing) S.day = d.date;
    load();
  } catch (err) { fail(err); }
};

// ---------- settings ----------
const applyMode = () => document.documentElement.dataset.mode =
  localStorage.mode || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
const ready = () => localStorage.token && PEOPLE.includes(localStorage.name);
const opts = list => list.map(p => `<option>${p}</option>`).join('');
$('#sform').elements.name.innerHTML = '<option value="">Choose…</option>' + opts(PEOPLE);
$('#entry').elements.assignee.innerHTML = opts(['All', ...PEOPLE]);

function openSettings(msg) {
  const el = $('#sform').elements;
  el.name.value = localStorage.name || ''; el.token.value = localStorage.token || ''; el.mode.value = localStorage.mode || '';
  $('#sMsg').textContent = msg || "Pick who you are and paste the schedule's access token (ask whoever shared it).";
  $('#sMsg').classList.toggle('err', !!msg);
  $('#sClose').hidden = !ready();
  $('#share').hidden = $('#forget').hidden = !localStorage.token;
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  $('#settings').showModal();
}
$('#settings').addEventListener('cancel', e => ready() || e.preventDefault());
$('#sform').onsubmit = e => {
  e.preventDefault();
  const el = e.target.elements, name = el.name.value.trim(), token = el.token.value.trim();
  if (!name || !token) return toast('Pick who you are and paste the token', 'err');
  localStorage.name = name; localStorage.token = token;
  el.mode.value ? (localStorage.mode = el.mode.value) : localStorage.removeItem('mode');
  applyMode();
  $('#settings').close();
  load();
};
$('#share').onclick = () => navigator.clipboard.writeText(location.href.split('#')[0] + '#token=' + encodeURIComponent(localStorage.token))
  .then(() => toast('Link copied. Anyone with it can edit the schedule.'), () => toast("Couldn't copy. Copy the token field instead.", 'err'));
$('#forget').onclick = () => confirm('Forget the token on this device?') && (localStorage.removeItem('token'), location.reload());

// ---------- toasts ----------
function toast(msg, kind = 'ok') {
  const box = $('#toasts'), t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.innerHTML = icon(kind === 'ok' ? 'check' : 'alert') + '<span></span>';
  t.lastChild.textContent = msg;
  box.append(t);
  if (box.matches(':popover-open')) box.hidePopover();
  box.showPopover(); // re-show so it stacks above any open dialog
  setTimeout(() => { t.remove(); if (!box.children.length) box.hidePopover(); }, 5000);
}

// ---------- wiring ----------
for (const el of document.querySelectorAll('[data-i]')) el.outerHTML = icon(el.dataset.i);
$('#add').onclick = () => openForm();
$('.nav').onclick = e => { const b = e.target.closest('[data-view]'); if (b) { S.view = b.dataset.view; render(); } };
$('#main').onchange = e => { if (e.target.id === 'jump' && e.target.value) { S.day = e.target.value; render(); } };
$('#main').onclick = e => {
  const t = e.target;
  if (t.closest('[data-today]')) { S.day = today(); return render(); }
  if (t.closest('[data-settings]')) return openSettings();
  const s = t.closest('[data-step]');
  if (s) return step(+s.dataset.step);
  if (t.closest('[data-pick]')) { const j = $('#jump'); try { j.showPicker(); } catch { j.focus(); } return; }
  const m = e.target.closest('[data-mine]');
  if (m) { S.mine = m.dataset.mine === '1'; return render(); }
  const tk = e.target.closest('[data-tick]');
  if (tk) return tick(tk.dataset.tick);
  const r = e.target.closest('[data-id]');
  if (r) return openDetails(+r.dataset.id, r.dataset.on);
  const d = e.target.closest('[data-day]');
  if (d) { S.day = d.dataset.day; S.view = 'day'; render(); }
  if (e.target.closest('[data-add]')) openForm();
};
document.addEventListener('click', e => e.target.closest('[data-close]')?.closest('dialog').close());
$('#detail').onclick = e => e.target === e.currentTarget && e.currentTarget.close(); // tap backdrop
// Swipe the content left/right to move a day (a week or month in those views)
{
  const main = $('#main'), still = matchMedia('(prefers-reduced-motion: reduce)');
  let x0 = null, y0 = 0, dx = 0;
  main.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; }, { passive: true });
  main.addEventListener('touchmove', e => {
    if (x0 === null) return;
    dx = e.touches[0].clientX - x0;
    const dy = e.touches[0].clientY - y0;
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { x0 = null; main.style.transform = ''; return; } // it's a scroll
    main.style.transition = 'none';
    main.style.transform = `translateX(${dx / 3}px)`;
  }, { passive: true });
  main.addEventListener('touchend', () => {
    if (x0 === null) return;
    x0 = null;
    main.style.transition = main.style.transform = '';
    if (Math.abs(dx) < 60) return; // snaps back
    step(dx < 0 ? 1 : -1);
    if (!still.matches) main.animate([{ transform: `translateX(${dx < 0 ? 48 : -48}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }],
      { duration: 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
  });
}
document.addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]') || e.target.closest('input, textarea, select')) return;
  if (e.key === 'ArrowLeft') step(-1);
  if (e.key === 'ArrowRight') step(1);
});
// ponytail: refreshes when the tab regains focus, not live; poll or use a push service if people need instant updates
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && ready() && load());

// Share links carry the token in the hash: save it, then strip it from the address bar.
const h = new URLSearchParams(location.hash.slice(1));
for (const k of ['token', 'name']) if (h.get(k)) localStorage[k] = h.get(k);
if (h.has('token')) history.replaceState(null, '', location.pathname + location.search);

render();
ready() ? load() : openSettings();
