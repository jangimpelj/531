// Checks program.js against the worked examples in the book and the app's own rules.
// Open tests.html through the local server to run them.
import {
  buildSession, defaultSettings, e1rm, platesPerSide, proposeNextTms,
  repsToBeat, roundTo, SCHEDULES, trainingMax,
} from './program.js';

const results = [];
function test(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (err) {
    results.push({ name, ok: false, msg: err.message });
  }
}
function eq(actual, expected, what = '') {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${what} expected ${e}, got ${a}`);
}
function near(actual, expected, tol = 0.1) {
  if (Math.abs(actual - expected) > tol) throw new Error(`expected ≈${expected}, got ${actual}`);
}

const lbSettings = (tm) => ({ ...defaultSettings(), unit: 'lb', bar: 45, rounding: 5, plates: [45, 35, 25, 10, 5, 2.5], incUpper: 5, incLower: 10, tm });

// ----- Book: "Beginning the Program" -----
test('Book: TM is 90% of max, rounded (400, 385, 190, 295 → 360, 345, 170, 265)', () => {
  eq([400, 385, 190, 295].map((m) => trainingMax(m, 5)), [360, 345, 170, 265]);
});

// ----- Book: "Stalling" and "Comparing Rep Maxes" -----
test('Book: 205×4 estimates ≈232, 185×10 ≈247, new TM from 247 is 220', () => {
  near(e1rm(205, 4), 232.3);
  near(e1rm(185, 10), 246.6);
  eq(trainingMax(e1rm(185, 10), 5), 220);
});
test('Book: 550×9 (≈715) beats 580×5 (≈677)', () => {
  near(e1rm(550, 9), 714.9);
  near(e1rm(580, 5), 676.6);
});
test('Book: to beat 255×8 with 270 you need 6 reps', () => {
  eq(repsToBeat(270, e1rm(255, 8)), 6);
});
test('One rep is a true max, not an estimate', () => {
  eq(e1rm(100, 1), 100);
});

// ----- Percentages and rounding -----
test('Book sample: press TM 155, 5s week → 100, 115, 130 (last set AMRAP)', () => {
  const s = lbSettings({ press: 155, deadlift: 315, bench: 225, squat: 285 });
  const sess = buildSession(s, 0);
  const main = sess.lifts[0].sets.filter((x) => x.type === 'main');
  eq(main.map((x) => x.weight), [100, 115, 130]);
  eq(main.map((x) => x.reps), [5, 5, 5]);
  eq(main.map((x) => x.amrap), [false, false, true]);
});
test('Option 1 weeks in kg (TM 100): 3s week 70/80/90, 5/3/1 week 75×5, 85×3, 95×1', () => {
  const s = { ...defaultSettings(), tm: { press: 100, deadlift: 100, bench: 100, squat: 100 } };
  const w2 = buildSession(s, 4).lifts[0].sets.filter((x) => x.type === 'main');
  eq(w2.map((x) => [x.weight, x.reps]), [[70, 3], [80, 3], [90, 3]]);
  const w3 = buildSession(s, 8).lifts[0].sets.filter((x) => x.type === 'main');
  eq(w3.map((x) => [x.weight, x.reps]), [[75, 5], [85, 3], [95, 1]]);
});
test('Option 2, 5s week: 75/80/85%', () => {
  const s = { ...defaultSettings(), option: 2, tm: { press: 100, deadlift: 100, bench: 100, squat: 100 } };
  eq(buildSession(s, 0).lifts[0].sets.filter((x) => x.type === 'main').map((x) => x.weight), [75, 80, 85]);
});
test('Warm-up 40/50/60% ×5/5/3 before work sets', () => {
  const s = { ...defaultSettings(), tm: { press: 100, deadlift: 100, bench: 100, squat: 100 } };
  const warm = buildSession(s, 0).lifts[0].sets.filter((x) => x.type === 'warmup');
  eq(warm.map((x) => [x.weight, x.reps]), [[40, 5], [50, 5], [60, 3]]);
});
test('Deload: 40/50/60% ×5, no AMRAP, no separate warm-up', () => {
  const s = { ...defaultSettings(), tm: { press: 100, deadlift: 200, bench: 100, squat: 100 } };
  const d = buildSession(s, 12);
  eq(d.lifts.map((l) => [l.lift, l.week]), [['press', 4], ['deadlift', 4]]);
  eq(d.lifts[1].sets.map((x) => [x.type, x.weight, x.reps, x.amrap]), [['main', 80, 5, false], ['main', 100, 5, false], ['main', 120, 5, false]]);
});
test('Light sets never go below the empty bar', () => {
  const s = { ...defaultSettings(), tm: { press: 40, deadlift: 100, bench: 100, squat: 100 } };
  eq(buildSession(s, 0).lifts[0].sets[0].weight, 20);
});
test('Rounding gives clean numbers (62.5 × 65% → 40)', () => {
  eq(roundTo(62.5 * 0.65, 2.5), 40);
  eq(roundTo(57.5 * 0.85, 2.5), 50);
});
test('Boring But Big sets at 50% of TM', () => {
  const s = { ...defaultSettings(), tm: { press: 60, deadlift: 100, bench: 100, squat: 100 } };
  const a = buildSession(s, 0).lifts[0].assistance;
  eq(a[0], { name: 'Military press (BBB)', sets: 5, reps: 10, weight: 30, mainLift: true, done: [false, false, false, false, false] });
});

// ----- Schedules -----
test('3-day schedule follows the book: 15 sessions, lifts rotate, deloads at the end', () => {
  const q = SCHEDULES['3day'].sessions;
  eq(q.length, 15);
  eq(q.slice(0, 12).map((x) => x[0].join(':')), [
    'press:1', 'deadlift:1', 'bench:1', 'squat:1', 'press:2', 'deadlift:2',
    'bench:2', 'squat:2', 'press:3', 'deadlift:3', 'bench:3', 'squat:3']);
  eq(q.slice(12).map((x) => x.map((p) => p.join(':'))), [['press:4', 'deadlift:4'], ['bench:4'], ['squat:4']]);
});
test('4-day schedule: 16 sessions, 4 weeks × 4 lifts', () => {
  eq(SCHEDULES['4day'].sessions.length, 16);
});

// ----- Plates -----
test('Plates per side: 100 kg = 25 + 15; 102.5 kg adds 1.25', () => {
  const plates = [25, 20, 15, 10, 5, 2.5, 1.25];
  eq(platesPerSide(100, 20, plates), { plates: [25, 15], leftover: 0 });
  eq(platesPerSide(102.5, 20, plates), { plates: [25, 15, 1.25], leftover: 0 });
  eq(platesPerSide(101, 20, [20, 10]), { plates: [20, 20], leftover: 0.5 });
});

// ----- Progression -----
function amrapSession(lift, week, weight, target, reps) {
  return { date: '2026-12-01', cycle: 1, lifts: [{ lift, week, sets: [{ type: 'main', amrap: true, weight, reps: target, actual: reps }] }] };
}
test('Cycle end: all reps hit → +2.5 kg press/bench, +5 kg squat/deadlift', () => {
  const s = { ...defaultSettings(), tm: { press: 50, deadlift: 140, bench: 80, squat: 120 } };
  const sessions = [
    amrapSession('press', 1, 42.5, 5, 8), amrapSession('deadlift', 1, 120, 5, 7),
    amrapSession('bench', 1, 67.5, 5, 9), amrapSession('squat', 1, 102.5, 5, 6),
  ];
  const p = proposeNextTms(s, sessions);
  eq([p.press.next, p.deadlift.next, p.bench.next, p.squat.next], [52.5, 145, 82.5, 125]);
  eq(p.press.status, 'progress');
});
test('Cycle end: a missed last set → stalled, TM = 90% of best estimate', () => {
  const s = { ...defaultSettings(), tm: { press: 60, deadlift: 140, bench: 80, squat: 120 } };
  const sessions = [amrapSession('press', 1, 50, 5, 6), amrapSession('press', 3, 57.5, 1, 0)];
  const p = proposeNextTms(s, sessions);
  eq(p.press.status, 'stalled');
  eq(p.press.next, trainingMax(e1rm(50, 6), 2.5)); // 0.9 × 60 = 54 → 55
  eq(p.press.next, 55);
});
test('Cycle end: a stall never raises the TM', () => {
  const s = { ...defaultSettings(), tm: { press: 40, deadlift: 140, bench: 80, squat: 120 } };
  const p = proposeNextTms(s, [amrapSession('press', 1, 50, 5, 12), amrapSession('press', 3, 38, 1, 0)]);
  eq(p.press.next, 40);
});
test('Cycle end: no logged last sets → TM unchanged', () => {
  const s = { ...defaultSettings(), tm: { press: 50, deadlift: 140, bench: 80, squat: 120 } };
  const p = proposeNextTms(s, []);
  eq([p.press.status, p.press.next], ['nodata', 50]);
});

// ----- Report -----
const list = document.getElementById('results');
for (const r of results) {
  const li = document.createElement('li');
  li.className = r.ok ? 'pass' : 'fail';
  li.textContent = r.ok ? `✓ ${r.name}` : `✗ ${r.name}: ${r.msg}`;
  list.append(li);
}
const failed = results.filter((r) => !r.ok).length;
const summary = document.getElementById('summary');
summary.textContent = failed ? `${failed} of ${results.length} failed` : `All ${results.length} passed`;
summary.className = failed ? 'fail' : 'pass';
console.log(`TESTS: ${summary.textContent}`);
