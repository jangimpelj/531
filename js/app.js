import {
  LIFTS, LIFT_NAMES, OPTIONS, SCHEDULES, TEMPLATES, WEEK_LABELS,
  amrapResults, buildSession, defaultSettings, defaultSetsReps, e1rm, exerciseLibrary, platesPerSide,
  proposeNextTms, repsToBeat, scheduleSessions, templateAssistance, trainingMax,
} from './program.js';
import * as db from './db.js';
import { lineChart } from './charts.js';

const state = {
  settings: null,
  draft: null,
  sessions: [],
  bodyweight: [],
  tab: 'today',
  persisted: null,
};

const main = document.getElementById('main');
const nav = document.getElementById('nav');

// ---------- helpers ----------

function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : String(c));
  }
  return el;
}

const num = (v) => {
  const n = parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const fmt = (n) => (n == null ? '' : String(Math.round(n * 100) / 100));
const unit = () => state.settings?.unit || 'kg';
const W = (n) => `${fmt(n)} ${unit()}`;

function todayISO() {
  const d = new Date();
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function fmtDate(iso, opts = {}) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: opts.weekday ? 'short' : undefined, day: 'numeric', month: 'short', year: opts.year ? 'numeric' : undefined });
}

function daysSince(isoDateTime) {
  return Math.floor((Date.now() - Date.parse(isoDateTime)) / 86400000);
}

function decimalInput(props) {
  return h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', ...props });
}

function toast(text) {
  const t = h('div', { class: 'toast', role: 'status' }, text);
  document.body.append(t);
  setTimeout(() => t.remove(), 2500);
}

// A button that needs a second tap within 4 s, instead of a confirm dialog.
function confirmButton(label, confirmLabel, onConfirm, cls = 'danger') {
  const b = h('button', { class: `btn ${cls}`, type: 'button' }, label);
  let armed = false;
  let timer;
  b.addEventListener('click', () => {
    if (!armed) {
      armed = true;
      b.textContent = confirmLabel;
      b.classList.add('armed');
      timer = setTimeout(() => { armed = false; b.textContent = label; b.classList.remove('armed'); }, 4000);
    } else {
      clearTimeout(timer);
      onConfirm();
    }
  });
  return b;
}

function platesText(weight) {
  const s = state.settings;
  if (weight <= s.bar) return 'empty bar';
  const { plates, leftover } = platesPerSide(weight, s.bar, s.plates);
  let t = `${plates.map(fmt).join(' + ')} per side`;
  if (leftover > 0) t += ` (${fmt(leftover)} short)`;
  return t;
}

function sortedSessions() {
  return [...state.sessions].sort((a, b) => (a.date === b.date ? a.id - b.id : a.date < b.date ? -1 : 1));
}

function bestE1rms() {
  const res = amrapResults(state.sessions);
  const out = {};
  for (const lift of LIFTS) out[lift] = res[lift].length ? Math.max(...res[lift].map((r) => r.e1rm)) : null;
  return out;
}

const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

// Most recent finished session where this assistance exercise had at least one set done.
function lastAssist(name) {
  for (const s of sortedSessions().reverse()) {
    for (const l of s.lifts) {
      for (const a of l.assistance || []) {
        const done = a.done.filter(Boolean).length;
        if (sameName(a.name, name) && done > 0) {
          return { date: s.date, weight: a.weight, sets: a.sets, reps: a.reps, done };
        }
      }
    }
  }
  return null;
}

function lastAssistWeight(name) {
  const last = lastAssist(name);
  return last && last.weight != null ? last.weight : null;
}

// Most recent finished session of a main lift, with its heaviest completed set.
function lastLift(lift) {
  for (const s of sortedSessions().reverse()) {
    const l = s.lifts.find((x) => x.lift === lift);
    if (!l) continue;
    const done = l.sets.filter((x) => x.type === 'main' && (x.amrap ? x.actual != null : x.done));
    if (!done.length) continue;
    const top = done[done.length - 1];
    return { date: s.date, week: l.week, weight: top.weight, reps: top.amrap ? top.actual : top.reps };
  }
  return null;
}

// Assistance exercises from history, most recently used first.
function recentExercises() {
  const names = [];
  for (const s of sortedSessions().reverse()) {
    for (const l of s.lifts) {
      for (const a of l.assistance || []) {
        if (!a.mainLift && !names.some((n) => sameName(n, a.name))) names.push(a.name);
      }
    }
  }
  return names;
}

// Screen-only state for the Today view (not saved).
const ui = { adding: null, editing: new Set() };

function sessionTitle(plan) {
  return plan.map(([lift, week]) => `${LIFT_NAMES[lift]} · ${WEEK_LABELS[week]}`).join(' + ');
}

async function saveSettings({ resetDraft = false } = {}) {
  await db.kvSet('settings', state.settings);
  if (resetDraft) {
    state.draft = null;
    await db.kvDelete('draft');
  }
}

function saveDraft() {
  db.kvSet('draft', state.draft);
}

// ---------- render ----------

function render() {
  const scrollY = window.scrollY;
  main.replaceChildren();
  nav.hidden = !state.settings;
  if (!state.settings) {
    main.append(renderSetup());
    return;
  }
  for (const b of nav.querySelectorAll('button')) {
    b.setAttribute('aria-current', b.dataset.tab === state.tab ? 'page' : 'false');
  }
  const view = { today: renderToday, history: renderHistory, body: renderBody, settings: renderSettings }[state.tab];
  main.append(view());
  window.scrollTo(0, scrollY);
}

const TABS = ['today', 'history', 'body', 'settings'];

function go(tab) {
  state.tab = tab;
  history.replaceState(null, '', tab === 'today' ? location.pathname : `#${tab}`);
  render();
  window.scrollTo(0, 0);
}

nav.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tab]');
  if (b) go(b.dataset.tab);
});

// ---------- setup ----------

function renderSetup() {
  const s = defaultSettings();
  const form = { unit: 'kg', template: 'bbb', lifts: {} };
  for (const lift of LIFTS) form.lifts[lift] = { weight: '', reps: '1' };

  const preview = {};
  const update = () => {
    for (const lift of LIFTS) {
      const w = num(form.lifts[lift].weight);
      const r = Math.round(num(form.lifts[lift].reps) || 0);
      const inc = form.unit === 'kg' ? 2.5 : 5;
      preview[lift].textContent = w && r ? `Est. max ${fmt(Math.round(e1rm(w, r) * 10) / 10)} → training max ${fmt(trainingMax(e1rm(w, r), inc))} ${form.unit}` : '';
    }
  };

  const rows = LIFTS.map((lift) => {
    preview[lift] = h('p', { class: 'muted small' });
    return h('div', { class: 'field-group' },
      h('label', { class: 'label' }, LIFT_NAMES[lift]),
      h('div', { class: 'inline' },
        decimalInput({ placeholder: 'weight', 'aria-label': `${LIFT_NAMES[lift]} weight`, oninput: (e) => { form.lifts[lift].weight = e.target.value; update(); } }),
        h('span', {}, '×'),
        h('input', { type: 'text', inputmode: 'numeric', value: '1', 'aria-label': `${LIFT_NAMES[lift]} reps`, class: 'reps-input', oninput: (e) => { form.lifts[lift].reps = e.target.value; update(); } }),
        h('span', { class: 'muted' }, 'reps')),
      preview[lift]);
  });

  const error = h('p', { class: 'error', role: 'alert' });

  const start = async () => {
    const settings = { ...s };
    if (form.unit === 'lb') Object.assign(settings, { unit: 'lb', bar: 45, rounding: 5, plates: [45, 35, 25, 10, 5, 2.5], incUpper: 5, incLower: 10 });
    settings.template = form.template;
    settings.assistance = templateAssistance(form.template);
    for (const lift of LIFTS) {
      const w = num(form.lifts[lift].weight);
      const r = Math.round(num(form.lifts[lift].reps) || 0);
      if (!w || !r) { error.textContent = `Enter a weight and reps for ${LIFT_NAMES[lift]}.`; return; }
      settings.tm[lift] = trainingMax(e1rm(w, r), settings.rounding);
    }
    state.settings = settings;
    await saveSettings();
    if (navigator.storage?.persist) state.persisted = await navigator.storage.persist();
    state.tab = 'today';
    render();
  };

  return h('div', { class: 'view' },
    h('h1', {}, 'Set up 5/3/1'),
    h('p', {}, 'For each lift, enter a weight and the reps you can do with it right now. One rep means a true max. The training max is 90% of the estimated max.'),
    h('div', { class: 'card' },
      h('label', { class: 'label' }, 'Units'),
      h('select', { onchange: (e) => { form.unit = e.target.value; update(); } },
        h('option', { value: 'kg' }, 'kg (20 kg bar, 2.5 kg steps)'),
        h('option', { value: 'lb' }, 'lb (45 lb bar, 5 lb steps)'))),
    h('div', { class: 'card' }, rows),
    h('div', { class: 'card' },
      h('label', { class: 'label' }, 'Assistance template'),
      h('select', { onchange: (e) => { form.template = e.target.value; } },
        Object.entries(TEMPLATES).map(([k, t]) => h('option', { value: k }, t.label))),
      h('p', { class: 'muted small' }, 'You can change it, and edit the exercises, in Settings.')),
    error,
    h('button', { class: 'btn primary wide', type: 'button', onclick: start }, 'Start cycle 1'));
}

// ---------- today ----------

function ensureDraft() {
  const s = state.settings;
  const queue = scheduleSessions(s);
  if (s.position >= queue.length) return false;
  const d = state.draft;
  if (!d || d.cycle !== s.cycle || d.slot !== s.position || d.schedule !== s.schedule) {
    state.draft = buildSession(s, s.position);
    ui.adding = null;
    ui.editing.clear();
    state.draft.date = todayISO();
    for (const l of state.draft.lifts) {
      for (const a of l.assistance) if (!a.mainLift) a.weight = lastAssistWeight(a.name);
    }
    saveDraft();
  }
  return true;
}

function renderToday() {
  const s = state.settings;
  const queue = scheduleSessions(s);
  if (!ensureDraft()) return renderCycleReview();
  const d = state.draft;
  const best = bestE1rms();

  const view = h('div', { class: 'view' });

  if (state.sessions.length && (!s.lastExport || daysSince(s.lastExport) > 21)) {
    view.append(h('button', { class: 'banner', type: 'button', onclick: () => go('settings') },
      s.lastExport ? `Last backup ${daysSince(s.lastExport)} days ago. Tap to export.` : 'No backup yet. Tap to export your data.'));
  }

  view.append(h('header', { class: 'today-head' },
    h('p', { class: 'eyebrow' }, `Cycle ${s.cycle} · session ${s.position + 1} of ${queue.length}`),
    h('h1', {}, sessionTitle(queue[s.position]))));

  d.lifts.forEach((l, li) => view.append(renderLiftCard(l, best[l.lift], li)));

  const bwInput = decimalInput({ placeholder: unit(), 'aria-label': 'Bodyweight', value: d.bodyweight ?? '', onchange: (e) => { d.bodyweight = num(e.target.value); saveDraft(); } });
  const dateInput = h('input', { type: 'date', value: d.date, 'aria-label': 'Date', onchange: (e) => { d.date = e.target.value || todayISO(); saveDraft(); } });

  view.append(h('section', { class: 'card' },
    h('div', { class: 'grid2' },
      h('label', { class: 'field-group' }, h('span', { class: 'label' }, 'Date'), dateInput),
      h('label', { class: 'field-group' }, h('span', { class: 'label' }, 'Bodyweight (optional)'), bwInput)),
    h('button', { class: 'btn primary wide', type: 'button', onclick: finish }, 'Finish session'),
    h('div', { class: 'row-end' }, confirmButton('Skip this session', 'Tap again to skip', skip, 'ghost'))));

  const next = queue[s.position + 1];
  view.append(h('p', { class: 'muted small center' }, next ? `Next: ${sessionTitle(next)}` : 'Last session of the cycle. Next comes the cycle review.'));
  return view;
}

function renderLiftCard(l, best, li) {
  const last = lastLift(l.lift);
  const card = h('section', { class: 'card' },
    h('div', { class: 'card-head' },
      h('h2', {}, LIFT_NAMES[l.lift]),
      h('span', { class: 'muted' }, `${WEEK_LABELS[l.week]} · TM ${W(l.tm)}`)),
    last ? h('p', { class: 'last small' }, `Last time (${fmtDate(last.date)}, ${WEEK_LABELS[last.week]}): top set ${W(last.weight)} × ${last.reps}`) : null);

  const sets = h('div', { class: 'sets' });
  for (const set of l.sets) sets.append(set.amrap ? amrapRow(set, best) : setRow(set));
  card.append(sets);

  card.append(h('h3', {}, 'Assistance'));
  l.assistance.forEach((a, ai) => card.append(assistRow(a, l, li, ai)));
  if (ui.adding === li) card.append(addPicker(l));
  else {
    card.append(h('button', { type: 'button', class: 'btn ghost small add-btn', onclick: () => { ui.adding = li; render(); } }, '+ Add exercise'));
  }
  return card;
}

function addPicker(l) {
  const form = { name: '', keep: false };
  const taken = l.assistance.map((a) => a.name);
  const options = [...recentExercises(), ...exerciseLibrary()]
    .filter((n, i, all) => all.findIndex((m) => sameName(m, n)) === i)
    .filter((n) => !taken.some((t) => sameName(t, n)));

  const add = async (raw) => {
    const name = raw.trim();
    if (!name) return;
    const last = lastAssist(name);
    const { sets, reps } = last ? { sets: last.sets, reps: last.reps } : defaultSetsReps(name);
    l.assistance.push({ name, sets, reps, weight: last?.weight ?? null, mainLift: false, done: Array(sets).fill(false) });
    ui.adding = null;
    saveDraft();
    if (form.keep) {
      (state.settings.assistance[l.lift] ||= []).push({ name, sets, reps });
      await saveSettings();
    }
    render();
  };

  const nameInput = h('input', { type: 'text', placeholder: 'Other exercise', 'aria-label': 'Exercise name', autocapitalize: 'sentences', oninput: (e) => { form.name = e.target.value; } });
  return h('div', { class: 'picker' },
    h('p', { class: 'label' }, 'Add for this session. Recently used come first.'),
    h('div', { class: 'chips' }, options.map((n) => h('button', { type: 'button', class: 'chip', onclick: () => add(n) }, n))),
    h('div', { class: 'inline' }, nameInput, h('button', { type: 'button', class: 'btn', onclick: () => add(form.name) }, 'Add')),
    h('label', { class: 'check-label' },
      h('input', { type: 'checkbox', onchange: (e) => { form.keep = e.target.checked; } }),
      `Also add to future ${LIFT_NAMES[l.lift]} sessions`),
    h('button', { type: 'button', class: 'btn ghost small', onclick: () => { ui.adding = null; render(); } }, 'Cancel'));
}

function setRow(set) {
  const pct = `${Math.round(set.pct * 100)}%`;
  return h('button', {
    class: `set ${set.type}${set.done ? ' done' : ''}`,
    type: 'button',
    'aria-pressed': String(set.done),
    onclick: () => { set.done = !set.done; set.actual = set.done ? set.reps : null; saveDraft(); render(); },
  },
  h('span', { class: 'check', 'aria-hidden': 'true' }, set.done ? '✓' : ''),
  h('span', { class: 'set-text' },
    h('span', { class: 'set-main' }, `${W(set.weight)} × ${set.reps}`),
    h('span', { class: 'set-sub' }, `${set.type === 'warmup' ? 'Warm-up · ' : ''}${pct} · ${platesText(set.weight)}`)));
}

function amrapRow(set, best) {
  const need = repsToBeat(set.weight, best);
  const change = (delta) => {
    if (set.actual == null) set.actual = set.reps;
    else set.actual = set.actual + delta;
    if (set.actual < 0) set.actual = null;
    set.done = set.actual != null;
    saveDraft();
    render();
  };
  let hint;
  if (set.actual != null) {
    const est = e1rm(set.weight, set.actual);
    hint = `Est. max ${fmt(Math.round(est * 10) / 10)}`;
    if (set.actual < set.reps) hint += ` · below the ${set.reps} prescribed`;
    else if (best && est > best) hint += ' · new record!';
  } else {
    hint = best ? `${need} reps beats your best (est. max ${fmt(Math.round(best * 10) / 10)})` : 'First time: this sets your benchmark';
  }
  return h('div', { class: `set amrap${set.done ? ' done' : ''}` },
    h('span', { class: 'check', 'aria-hidden': 'true' }, set.done ? '✓' : ''),
    h('span', { class: 'set-text' },
      h('span', { class: 'set-main' }, `${W(set.weight)} × ${set.reps}+`),
      h('span', { class: 'set-sub' }, `${Math.round(set.pct * 100)}% · ${platesText(set.weight)}`),
      h('span', { class: 'set-hint' }, hint)),
    h('span', { class: 'stepper' },
      h('button', { type: 'button', class: 'step', 'aria-label': 'One rep fewer', onclick: () => change(-1) }, '−'),
      h('span', { class: `step-val${set.actual == null ? ' empty' : ''}`, 'aria-live': 'polite' }, set.actual == null ? 'reps' : String(set.actual)),
      h('button', { type: 'button', class: 'step', 'aria-label': 'One rep more', onclick: () => change(1) }, '+')));
}

function assistRow(a, l, li, ai) {
  const pct = a.mainLift ? ` · ${Math.round((state.settings.bbbPercent || 0.5) * 100)}% of TM` : '';
  const key = `${li}:${ai}`;
  const editing = ui.editing.has(key);
  const last = lastAssist(a.name);
  let lastText = null;
  if (last) {
    const load = last.weight != null ? `${W(last.weight)} × ${last.reps}` : `${last.reps} reps`;
    lastText = `Last: ${load} · ${last.done}/${last.sets} sets · ${fmtDate(last.date)}`;
  }
  const setCount = (raw) => {
    const n = Math.min(20, Math.max(1, Math.round(num(raw) || a.sets)));
    a.done = Array.from({ length: n }, (_, i) => a.done[i] || false);
    a.sets = n;
    saveDraft();
    render();
  };
  return h('div', { class: 'assist' },
    h('div', { class: 'assist-head' },
      h('span', { class: 'assist-name' }, a.name),
      h('span', { class: 'assist-meta' },
        h('span', { class: 'muted small' }, `${a.sets} × ${a.reps}${pct}`),
        h('button', {
          type: 'button',
          class: 'link-btn',
          'aria-expanded': String(editing),
          onclick: () => { if (editing) ui.editing.delete(key); else ui.editing.add(key); render(); },
        }, editing ? 'Done' : 'Edit'))),
    lastText ? h('p', { class: 'last small' }, lastText) : null,
    editing ? h('div', { class: 'assist-edit' },
      h('input', { type: 'text', inputmode: 'numeric', class: 'reps-input', value: a.sets, 'aria-label': `${a.name} sets`, onchange: (e) => setCount(e.target.value) }),
      h('span', {}, 'sets ×'),
      h('input', { type: 'text', inputmode: 'numeric', class: 'reps-input', value: a.reps, 'aria-label': `${a.name} reps`, onchange: (e) => { a.reps = Math.max(1, Math.round(num(e.target.value) || a.reps)); saveDraft(); render(); } }),
      h('span', { class: 'grow' }, 'reps'),
      confirmButton('Remove', 'Tap again', () => { l.assistance.splice(ai, 1); ui.editing.clear(); saveDraft(); render(); }, 'danger small')) : null,
    h('div', { class: 'assist-row' },
      decimalInput({ class: 'weight-input', placeholder: unit(), 'aria-label': `${a.name} weight`, value: a.weight ?? '', onchange: (e) => { a.weight = num(e.target.value); saveDraft(); } }),
      h('div', { class: 'dots' }, a.done.map((done, i) => h('button', {
        type: 'button',
        class: `dot-btn${done ? ' done' : ''}`,
        'aria-pressed': String(done),
        'aria-label': `${a.name} set ${i + 1}`,
        onclick: () => { a.done[i] = !a.done[i]; saveDraft(); render(); },
      }, String(i + 1))))));
}

async function finish() {
  const s = state.settings;
  const session = { ...state.draft, finishedAt: new Date().toISOString() };
  delete session.bodyweight;
  const bw = state.draft.bodyweight ? { date: session.date, weight: state.draft.bodyweight } : null;
  const nextSettings = { ...s, position: s.position + 1 };
  await db.finishSession(session, nextSettings, bw);
  state.settings = nextSettings;
  state.draft = null;
  await reloadData();
  render();
  window.scrollTo(0, 0);
  toast('Session saved');
}

async function skip() {
  state.settings.position += 1;
  await saveSettings({ resetDraft: true });
  render();
  window.scrollTo(0, 0);
}

function renderCycleReview() {
  const s = state.settings;
  const cycleSessions = state.sessions.filter((x) => x.cycle === s.cycle);
  const proposals = proposeNextTms(s, cycleSessions);
  const next = {};
  let template = s.template;

  const view = h('div', { class: 'view' },
    h('p', { class: 'eyebrow' }, `End of cycle ${s.cycle}`),
    h('h1', {}, 'New training maxes'),
    h('p', {}, 'Hit the prescribed reps on every last set: the TM goes up. Missed any: the TM resets to 90% of your best estimated max this cycle. Check the numbers and change them if you want.'));

  for (const lift of LIFTS) {
    const p = proposals[lift];
    next[lift] = p.next;
    const status = { progress: `+${fmt(p.next - p.current)} ${unit()}`, stalled: 'Stalled: reset', nodata: 'No last sets logged: unchanged' }[p.status];
    view.append(h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', {}, LIFT_NAMES[lift]), h('span', { class: `badge ${p.status}` }, status)),
      h('ul', { class: 'plain' }, p.results.map((r) => h('li', {},
        `${WEEK_LABELS[r.week]}: ${W(r.weight)} × ${r.reps} (needed ${r.target}) · est. max ${fmt(Math.round(r.e1rm * 10) / 10)}`))),
      h('label', { class: 'field-group' },
        h('span', { class: 'label' }, `Next TM (now ${W(p.current)})`),
        decimalInput({ value: fmt(p.next), oninput: (e) => { next[lift] = num(e.target.value); } }))));
  }

  view.append(h('section', { class: 'card' },
    h('label', { class: 'field-group' },
      h('span', { class: 'label' }, 'Assistance for the next cycle'),
      h('select', { onchange: (e) => { template = e.target.value; } },
        Object.entries(TEMPLATES).map(([k, t]) => h('option', { value: k, selected: k === s.template }, t.label)))),
    h('p', { class: 'muted small' }, 'Keeping the same template keeps your own exercise edits.')));

  const error = h('p', { class: 'error', role: 'alert' });
  view.append(error, h('button', {
    class: 'btn primary wide',
    type: 'button',
    onclick: async () => {
      for (const lift of LIFTS) if (!next[lift] || next[lift] <= 0) { error.textContent = `Enter a training max for ${LIFT_NAMES[lift]}.`; return; }
      s.tm = { ...next };
      if (template !== s.template) { s.template = template; s.assistance = templateAssistance(template); }
      s.cycle += 1;
      s.position = 0;
      await saveSettings({ resetDraft: true });
      render();
      window.scrollTo(0, 0);
      toast(`Cycle ${s.cycle} started`);
    },
  }, `Start cycle ${s.cycle + 1}`));
  return view;
}

// ---------- history ----------

function renderHistory() {
  const view = h('div', { class: 'view' }, h('h1', {}, 'History'));
  const sessions = sortedSessions();
  if (!sessions.length) {
    view.append(h('p', { class: 'muted' }, 'Finished sessions show up here.'));
    return view;
  }
  const results = amrapResults(sessions);

  view.append(h('h2', {}, 'Estimated max per lift'));
  view.append(h('p', { class: 'muted small' }, 'From the last set of each week 1–3 session. Tap a chart to read a point.'));
  for (const lift of LIFTS) {
    // Best estimate per day; a 0-rep set has no estimate, so it isn't plotted.
    const byDate = new Map();
    for (const r of results[lift]) {
      if (r.reps < 1) continue;
      const prev = byDate.get(r.date);
      if (!prev || r.e1rm > prev.e1rm) byDate.set(r.date, r);
    }
    const points = [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1)).map((r) => ({ date: r.date, value: Math.round(r.e1rm * 10) / 10, detail: `${fmt(r.weight)} × ${r.reps}` }));
    view.append(h('section', { class: 'card' }, h('h3', {}, LIFT_NAMES[lift]), lineChart({ points, unit: unit(), label: 'Est. max' })));
  }

  view.append(h('h2', {}, 'Rep records'));
  for (const lift of LIFTS) {
    const byWeight = new Map();
    for (const r of results[lift]) {
      if (r.reps < 1) continue;
      const prev = byWeight.get(r.weight);
      if (!prev || r.reps > prev.reps) byWeight.set(r.weight, r);
    }
    const rows = [...byWeight.values()].sort((a, b) => b.weight - a.weight);
    view.append(h('details', { class: 'card' },
      h('summary', {}, `${LIFT_NAMES[lift]} (${rows.length})`),
      rows.length ? h('table', {},
        h('tr', {}, h('th', {}, 'Weight'), h('th', {}, 'Best reps'), h('th', {}, 'Date')),
        rows.map((r) => h('tr', {}, h('td', {}, W(r.weight)), h('td', {}, String(r.reps)), h('td', {}, fmtDate(r.date, { year: true }))))) : h('p', { class: 'muted' }, 'None yet.')));
  }

  view.append(h('h2', {}, 'Sessions'));
  for (const sess of [...sessions].reverse()) view.append(sessionEntry(sess));
  return view;
}

function sessionEntry(sess) {
  const title = sess.lifts.map((l) => `${LIFT_NAMES[l.lift]} (${WEEK_LABELS[l.week]})`).join(' + ');
  const amraps = sess.lifts.flatMap((l) => l.sets.filter((x) => x.amrap && x.actual != null).map((x) => `${fmt(x.weight)} × ${x.actual}`));
  const edit = { date: sess.date, actual: new Map() };

  const body = h('div', {},
    h('label', { class: 'field-group' }, h('span', { class: 'label' }, 'Date'),
      h('input', { type: 'date', value: sess.date, onchange: (e) => { edit.date = e.target.value; } })));

  for (const l of sess.lifts) {
    body.append(h('h3', {}, `${LIFT_NAMES[l.lift]} · TM ${W(l.tm)}`));
    const list = h('ul', { class: 'plain' });
    for (const set of l.sets) {
      if (set.amrap) {
        list.append(h('li', { class: 'inline' },
          `${W(set.weight)} × `,
          h('input', { type: 'text', inputmode: 'numeric', class: 'reps-input', value: set.actual ?? '', 'aria-label': 'Reps on last set', oninput: (e) => { edit.actual.set(set, e.target.value); } }),
          ' reps'));
      } else {
        list.append(h('li', { class: set.done ? '' : 'muted' }, `${set.type === 'warmup' ? 'Warm-up ' : ''}${W(set.weight)} × ${set.reps}${set.done ? '' : ' (not done)'}`));
      }
    }
    for (const a of l.assistance || []) {
      const n = a.done.filter(Boolean).length;
      list.append(h('li', {}, `${a.name}: ${n}/${a.sets} sets × ${a.reps}${a.weight != null ? ` @ ${W(a.weight)}` : ''}`));
    }
    body.append(list);
  }

  body.append(h('div', { class: 'row-between' },
    confirmButton('Delete', 'Tap again to delete', async () => {
      await db.deleteSession(sess.id);
      await reloadData();
      render();
      toast('Session deleted');
    }),
    h('button', {
      class: 'btn',
      type: 'button',
      onclick: async () => {
        sess.date = edit.date || sess.date;
        for (const [set, v] of edit.actual) {
          const r = String(v).trim() === '' ? null : Math.round(num(v));
          set.actual = Number.isFinite(r) ? r : null;
          set.done = set.actual != null;
        }
        await db.putSession(sess);
        await reloadData();
        render();
        toast('Changes saved');
      },
    }, 'Save changes')));

  return h('details', { class: 'card session' },
    h('summary', {},
      h('span', { class: 'session-date' }, fmtDate(sess.date, { weekday: true, year: true })),
      h('span', {}, title),
      amraps.length ? h('span', { class: 'muted small' }, `Last set: ${amraps.join(', ')}`) : null),
    body);
}

// ---------- bodyweight ----------

function renderBody() {
  const entries = [...state.bodyweight].sort((a, b) => (a.date < b.date ? -1 : 1));
  const form = { date: todayISO(), weight: '' };
  const error = h('p', { class: 'error', role: 'alert' });

  const view = h('div', { class: 'view' },
    h('h1', {}, 'Bodyweight'),
    h('section', { class: 'card' },
      h('div', { class: 'grid2' },
        h('label', { class: 'field-group' }, h('span', { class: 'label' }, 'Date'),
          h('input', { type: 'date', value: form.date, onchange: (e) => { form.date = e.target.value; } })),
        h('label', { class: 'field-group' }, h('span', { class: 'label' }, `Weight (${unit()})`),
          decimalInput({ oninput: (e) => { form.weight = e.target.value; } }))),
      error,
      h('button', {
        class: 'btn primary wide',
        type: 'button',
        onclick: async () => {
          const w = num(form.weight);
          if (!w || !form.date) { error.textContent = 'Enter a date and a weight.'; return; }
          await db.putBodyweight({ date: form.date, weight: w });
          await reloadData();
          render();
          toast('Saved');
        },
      }, 'Save'),
      h('p', { class: 'muted small' }, 'One entry per day: saving again on the same date replaces it.')),
    h('section', { class: 'card' }, h('h3', {}, 'Trend'),
      lineChart({ points: entries.map((e) => ({ date: e.date, value: e.weight })), unit: unit(), label: 'Bodyweight' })));

  if (entries.length) {
    view.append(h('section', { class: 'card' }, h('h3', {}, 'Entries'),
      h('ul', { class: 'plain' }, [...entries].reverse().map((e) => h('li', { class: 'row-between' },
        h('span', {}, `${fmtDate(e.date, { year: true })}: ${W(e.weight)}`),
        confirmButton('Delete', 'Tap again', async () => {
          await db.deleteBodyweight(e.date);
          await reloadData();
          render();
        }, 'ghost small'))))));
  }
  return view;
}

// ---------- settings ----------

function renderSettings() {
  const s = state.settings;
  const view = h('div', { class: 'view' }, h('h1', {}, 'Settings'));
  const queue = scheduleSessions(s);

  // Training maxes
  const tmCard = h('section', { class: 'card' },
    h('h2', {}, 'Training maxes'),
    h('p', { class: 'muted small' }, 'Changing a TM rebuilds the session you are on, and clears its ticks.'));
  for (const lift of LIFTS) {
    tmCard.append(h('label', { class: 'field-row' },
      h('span', {}, LIFT_NAMES[lift]),
      decimalInput({
        value: fmt(s.tm[lift]),
        onchange: async (e) => {
          const v = num(e.target.value);
          if (v && v > 0) { s.tm[lift] = v; await saveSettings({ resetDraft: true }); toast('Saved'); } else e.target.value = fmt(s.tm[lift]);
        },
      })));
  }
  const calc = { lift: 'press', weight: null, reps: null };
  const calcOut = h('p', { class: 'muted small' });
  const calcUpdate = () => {
    calcOut.textContent = calc.weight && calc.reps ? `Est. max ${fmt(Math.round(e1rm(calc.weight, calc.reps) * 10) / 10)} → TM ${W(trainingMax(e1rm(calc.weight, calc.reps), s.rounding))}` : '';
  };
  tmCard.append(h('h3', {}, 'Calculate a TM from a set'),
    h('div', { class: 'inline wrap' },
      h('select', { 'aria-label': 'Lift', onchange: (e) => { calc.lift = e.target.value; } }, LIFTS.map((l) => h('option', { value: l }, LIFT_NAMES[l]))),
      decimalInput({ placeholder: 'weight', 'aria-label': 'Weight', oninput: (e) => { calc.weight = num(e.target.value); calcUpdate(); } }),
      h('span', {}, '×'),
      h('input', { type: 'text', inputmode: 'numeric', class: 'reps-input', placeholder: 'reps', 'aria-label': 'Reps', oninput: (e) => { calc.reps = Math.round(num(e.target.value) || 0); calcUpdate(); } })),
    calcOut,
    h('button', {
      class: 'btn',
      type: 'button',
      onclick: async () => {
        if (!calc.weight || !calc.reps) return;
        s.tm[calc.lift] = trainingMax(e1rm(calc.weight, calc.reps), s.rounding);
        await saveSettings({ resetDraft: true });
        render();
        toast(`${LIFT_NAMES[calc.lift]} TM set`);
      },
    }, 'Use as training max'));
  view.append(tmCard);

  // Program
  const sel = (label, value, options, onchange) => h('label', { class: 'field-group' },
    h('span', { class: 'label' }, label),
    h('select', { onchange: (e) => onchange(e.target.value) },
      options.map(([v, t]) => h('option', { value: v, selected: String(v) === String(value) }, t))));

  view.append(h('section', { class: 'card' },
    h('h2', {}, 'Program'),
    sel('Where you are', s.position, queue.map((plan, i) => [i, `Cycle ${s.cycle}, session ${i + 1}: ${sessionTitle(plan)}`]).concat([[queue.length, `Cycle ${s.cycle}: cycle review`]]),
      async (v) => { s.position = Number(v); await saveSettings({ resetDraft: true }); toast('Saved'); }),
    sel('Percentages', s.option, Object.entries(OPTIONS).map(([k, o]) => [k, o.label]),
      async (v) => { s.option = Number(v); await saveSettings({ resetDraft: true }); toast('Saved'); }),
    sel('Schedule', s.schedule, Object.entries(SCHEDULES).map(([k, o]) => [k, o.label]),
      async (v) => { s.schedule = v; s.position = 0; await saveSettings({ resetDraft: true }); render(); toast('Schedule changed: back to session 1'); }),
    sel('Assistance template', s.template, Object.entries(TEMPLATES).map(([k, t]) => [k, t.label]),
      async (v) => { s.template = v; s.assistance = templateAssistance(v); await saveSettings({ resetDraft: true }); render(); toast('Template changed'); }),
    h('p', { class: 'muted small' }, TEMPLATES[s.template]?.note || ''),
    s.template === 'bbb' ? sel('Boring But Big sets at', s.bbbPercent, [0.3, 0.4, 0.5, 0.6, 0.7].map((p) => [p, `${Math.round(p * 100)}% of TM`]),
      async (v) => { s.bbbPercent = Number(v); await saveSettings({ resetDraft: true }); toast('Saved'); }) : null));

  // Assistance editor
  const asCard = h('section', { class: 'card' }, h('h2', {}, 'Assistance exercises'),
    h('p', { class: 'muted small' }, 'Edit the exercises for each main lift. Switching template replaces these.'));
  for (const lift of LIFTS) {
    const list = s.assistance[lift] || (s.assistance[lift] = []);
    asCard.append(h('h3', {}, LIFT_NAMES[lift]));
    list.forEach((a, i) => {
      asCard.append(h('div', { class: 'assist-edit' },
        h('input', { type: 'text', value: a.name, 'aria-label': 'Exercise', onchange: async (e) => { a.name = e.target.value.trim() || a.name; await saveSettings({ resetDraft: true }); } }),
        h('input', { type: 'text', inputmode: 'numeric', class: 'reps-input', value: a.sets, 'aria-label': 'Sets', onchange: async (e) => { a.sets = Math.max(1, Math.round(num(e.target.value) || a.sets)); e.target.value = a.sets; await saveSettings({ resetDraft: true }); } }),
        h('span', {}, '×'),
        h('input', { type: 'text', inputmode: 'numeric', class: 'reps-input', value: a.reps, 'aria-label': 'Reps', onchange: async (e) => { a.reps = Math.max(1, Math.round(num(e.target.value) || a.reps)); e.target.value = a.reps; await saveSettings({ resetDraft: true }); } }),
        h('button', { type: 'button', class: 'btn ghost small', 'aria-label': `Remove ${a.name}`, onclick: async () => { list.splice(i, 1); await saveSettings({ resetDraft: true }); render(); } }, '✕')));
    });
    asCard.append(h('button', { type: 'button', class: 'btn ghost small', onclick: async () => { list.push({ name: 'New exercise', sets: 3, reps: 10 }); await saveSettings({ resetDraft: true }); render(); } }, '+ Add exercise'));
  }
  view.append(asCard);

  // Equipment
  const numField = (label, key, { list = false } = {}) => h('label', { class: 'field-row' },
    h('span', {}, label),
    decimalInput({
      value: list ? s[key].join(', ') : fmt(s[key]),
      onchange: async (e) => {
        if (list) {
          const v = e.target.value.split(/[,;\s]+/).map(num).filter((x) => x && x > 0);
          if (v.length) s[key] = v;
          e.target.value = s[key].join(', ');
        } else {
          const v = num(e.target.value);
          if (v != null && v >= 0) s[key] = v; else e.target.value = fmt(s[key]);
        }
        await saveSettings({ resetDraft: true });
        toast('Saved');
      },
    }));
  view.append(h('section', { class: 'card' },
    h('h2', {}, 'Equipment and increments'),
    sel('Units', s.unit, [['kg', 'kg'], ['lb', 'lb']], async (v) => { s.unit = v; await saveSettings(); render(); }),
    numField('Bar weight', 'bar'),
    numField('Round weights to', 'rounding'),
    numField('Plates you have (use a dot for decimals)', 'plates', { list: true }),
    numField('Cycle increase: press, bench', 'incUpper'),
    numField('Cycle increase: squat, deadlift', 'incLower'),
    h('p', { class: 'muted small' }, 'Changing units only changes the label. Weights are not converted.')));

  // Data
  const persistText = state.persisted == null ? 'Checking…' : state.persisted ? 'Persistent: the browser won\'t clear it on its own.' : 'Not persistent yet. On iPhone, install the app to the home screen.';
  view.append(h('section', { class: 'card' },
    h('h2', {}, 'Your data'),
    h('p', { class: 'small' }, `Stored only on this device. ${state.sessions.length} sessions, ${state.bodyweight.length} bodyweight entries.`),
    h('p', { class: 'small muted' }, `Storage: ${persistText}`),
    h('p', { class: 'small muted' }, s.lastExport ? `Last backup: ${fmtDate(s.lastExport.slice(0, 10), { year: true })}` : 'Last backup: never'),
    h('button', { class: 'btn primary wide', type: 'button', onclick: exportData }, 'Export backup'),
    h('label', { class: 'btn wide file-btn' }, 'Import backup…',
      h('input', { type: 'file', accept: 'application/json,.json', class: 'visually-hidden', onchange: importData })),
    h('p', { class: 'muted small' }, 'Importing replaces everything on this device with the backup.'),
    h('div', { class: 'row-end' }, confirmButton('Erase all data', 'Tap again to erase everything', async () => {
      await db.eraseAll();
      state.settings = null;
      state.draft = null;
      await reloadData();
      render();
    }))));

  view.append(h('p', { class: 'muted small center' }, 'Based on the 5/3/1 method by Jim Wendler. Not affiliated.'));
  return view;
}

async function exportData() {
  const data = await db.exportAll();
  const json = JSON.stringify(data, null, 2);
  const name = `531-backup-${todayISO()}.json`;
  const file = new File([json], name, { type: 'application/json' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
    } else {
      const url = URL.createObjectURL(file);
      const a = h('a', { href: url, download: name });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }
  } catch (err) {
    if (err?.name === 'AbortError') return;
    toast(`Export failed: ${err.message}`);
    return;
  }
  state.settings.lastExport = new Date().toISOString();
  await saveSettings();
  render();
  toast('Backup exported');
}

async function importData(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    await db.importAll(data);
    state.draft = null;
    await reloadData();
    render();
    toast(`Imported ${data.sessions.length} sessions`);
  } catch (err) {
    toast(`Import failed: ${err.message}`);
  }
}

// ---------- startup ----------

async function reloadData() {
  const [settings, draft, sessions, bodyweight] = await Promise.all([db.kvGet('settings'), db.kvGet('draft'), db.getSessions(), db.getBodyweights()]);
  state.settings = settings || null;
  state.draft = draft || null;
  state.sessions = sessions;
  state.bodyweight = bodyweight;
}

async function init() {
  const fromHash = location.hash.slice(1);
  if (TABS.includes(fromHash)) state.tab = fromHash;
  await reloadData();
  render();
  if (navigator.storage?.persisted) {
    state.persisted = await navigator.storage.persisted();
    if (state.tab === 'settings') render();
  }
}

if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;
    const b = h('button', { class: 'banner update', type: 'button', onclick: () => location.reload() }, 'A new version is ready. Tap to reload.');
    document.body.prepend(b);
  });
}

init().catch((err) => {
  main.replaceChildren(h('div', { class: 'view' }, h('h1', {}, 'Could not open storage'), h('p', {}, String(err?.message || err))));
});
