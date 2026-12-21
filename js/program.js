// 5/3/1 program logic. Pure functions only: no DOM, no storage.
// Rules follow Jim Wendler's "5/3/1" (2012 edition).

export const LIFTS = ['press', 'deadlift', 'bench', 'squat'];

export const LIFT_NAMES = {
  press: 'Military press',
  deadlift: 'Deadlift',
  bench: 'Bench press',
  squat: 'Squat',
};

const LOWER_BODY = new Set(['deadlift', 'squat']);

// [fraction of training max, reps, isAmrap]
const WEEK3 = [[0.75, 5], [0.85, 3], [0.95, 1, true]];
const DELOAD = [[0.40, 5], [0.50, 5], [0.60, 5]];

export const OPTIONS = {
  1: {
    label: 'Option 1 (book recommends)',
    weeks: {
      1: [[0.65, 5], [0.75, 5], [0.85, 5, true]],
      2: [[0.70, 3], [0.80, 3], [0.90, 3, true]],
      3: WEEK3,
      4: DELOAD,
    },
  },
  2: {
    label: 'Option 2 (heavier first sets)',
    weeks: {
      1: [[0.75, 5], [0.80, 5], [0.85, 5, true]],
      2: [[0.80, 3], [0.85, 3], [0.90, 3, true]],
      3: WEEK3,
      4: DELOAD,
    },
  },
};

export const WARMUP = [[0.40, 5], [0.50, 5], [0.60, 3]];

export const WEEK_LABELS = {
  1: '5s week',
  2: '3s week',
  3: '5/3/1 week',
  4: 'Deload',
};

// A schedule is an ordered queue of sessions; each session is a list of [lift, week].
// Sessions are done in order whenever you train, so no weekdays are involved.
const threeDay = [
  ['press', 1], ['deadlift', 1], ['bench', 1], ['squat', 1],
  ['press', 2], ['deadlift', 2], ['bench', 2], ['squat', 2],
  ['press', 3], ['deadlift', 3], ['bench', 3], ['squat', 3],
].map((pair) => [pair]).concat([
  [['press', 4], ['deadlift', 4]],
  [['bench', 4]],
  [['squat', 4]],
]);

const fourDay = [1, 2, 3, 4].flatMap((week) =>
  ['press', 'deadlift', 'bench', 'squat'].map((lift) => [[lift, week]]));

export const SCHEDULES = {
  '3day': { label: '3 days a week (15-session rotation)', sessions: threeDay },
  '4day': { label: '4 days a week (16 sessions)', sessions: fourDay },
};

// ---------- Assistance templates ----------
// pctOfTm marks a set done with the main lift at a percentage of its training max.

export const TEMPLATES = {
  bbb: {
    label: 'Boring But Big',
    note: 'Main lift 5×10 at a light % of TM, plus one accessory.',
    lifts: {
      press: [{ name: 'Military press (BBB)', sets: 5, reps: 10, mainLift: true }, { name: 'Chin-ups', sets: 5, reps: 10 }],
      deadlift: [{ name: 'Deadlift (BBB)', sets: 5, reps: 10, mainLift: true }, { name: 'Hanging leg raise', sets: 5, reps: 15 }],
      bench: [{ name: 'Bench press (BBB)', sets: 5, reps: 10, mainLift: true }, { name: 'Dumbbell row', sets: 5, reps: 10 }],
      squat: [{ name: 'Squat (BBB)', sets: 5, reps: 10, mainLift: true }, { name: 'Leg curl', sets: 5, reps: 10 }],
    },
  },
  triumvirate: {
    label: 'The Triumvirate',
    note: 'Three exercises per day, the main lift included.',
    lifts: {
      press: [{ name: 'Dips', sets: 5, reps: 15 }, { name: 'Chin-ups', sets: 5, reps: 10 }],
      deadlift: [{ name: 'Good morning', sets: 5, reps: 12 }, { name: 'Hanging leg raise', sets: 5, reps: 15 }],
      bench: [{ name: 'Dumbbell bench press', sets: 5, reps: 15 }, { name: 'Dumbbell row', sets: 5, reps: 10 }],
      squat: [{ name: 'Leg press', sets: 5, reps: 15 }, { name: 'Leg curl', sets: 5, reps: 10 }],
    },
  },
  jackshit: {
    label: "I'm Not Doing Jack Shit",
    note: 'Main lift only, then leave.',
    lifts: { press: [], deadlift: [], bench: [], squat: [] },
  },
  pbible: {
    label: 'Periodization Bible',
    note: '5 sets of 10–20 per body part. Swap exercises freely.',
    lifts: {
      press: [{ name: 'Dumbbell incline press', sets: 5, reps: 15 }, { name: 'Dumbbell row', sets: 5, reps: 15 }, { name: 'Triceps pushdown', sets: 5, reps: 15 }],
      deadlift: [{ name: 'Leg curl', sets: 5, reps: 15 }, { name: 'Leg press', sets: 5, reps: 15 }, { name: 'Hanging leg raise', sets: 5, reps: 15 }],
      bench: [{ name: 'Dumbbell bench press', sets: 5, reps: 15 }, { name: 'Chin-ups', sets: 5, reps: 10 }, { name: 'Triceps extension', sets: 5, reps: 15 }],
      squat: [{ name: 'Back raise', sets: 5, reps: 15 }, { name: 'Lunges', sets: 5, reps: 10 }, { name: 'Ab wheel', sets: 5, reps: 15 }],
    },
  },
  bodyweight: {
    label: 'Bodyweight',
    note: 'At least 75 reps per exercise, in as many sets as you need.',
    lifts: {
      press: [{ name: 'Chin-ups', sets: 5, reps: 15 }, { name: 'Dips', sets: 5, reps: 15 }],
      deadlift: [{ name: 'Glute-ham raise', sets: 5, reps: 15 }, { name: 'Hanging leg raise', sets: 5, reps: 15 }],
      bench: [{ name: 'Chin-ups', sets: 5, reps: 15 }, { name: 'Push-ups', sets: 5, reps: 15 }],
      squat: [{ name: 'One-leg squat (or lunges)', sets: 5, reps: 15 }, { name: 'Sit-ups', sets: 5, reps: 15 }],
    },
  },
};

// Exercises offered when adding assistance during a session: everything the
// book's templates use, plus a few common staples.
const EXTRA_EXERCISES = [
  'Pull-ups', 'Barbell row', 'Lat pulldown', 'Face pulls', 'Rear lateral raise', 'Shrugs',
  'Incline bench press', 'Dumbbell military press', 'Barbell curl', 'Front squat',
  'Romanian deadlift', 'Back raise', 'Ab wheel', 'Weighted sit-ups', 'Side bend', 'Kroc rows',
];

export function exerciseLibrary() {
  const names = [];
  for (const t of Object.values(TEMPLATES)) {
    for (const list of Object.values(t.lifts)) {
      for (const a of list) if (!a.mainLift) names.push(a.name);
    }
  }
  return [...new Set([...names, ...EXTRA_EXERCISES])];
}

// Default sets × reps for an exercise: as a template prescribes it, else 5 × 10.
export function defaultSetsReps(name) {
  for (const t of Object.values(TEMPLATES)) {
    for (const list of Object.values(t.lifts)) {
      const hit = list.find((a) => a.name === name);
      if (hit) return { sets: hit.sets, reps: hit.reps };
    }
  }
  return { sets: 5, reps: 10 };
}

export function templateAssistance(templateKey) {
  const t = TEMPLATES[templateKey] || TEMPLATES.bbb;
  return JSON.parse(JSON.stringify(t.lifts));
}

// ---------- Numbers ----------

function clean(n) {
  return Math.round(n * 1000) / 1000;
}

export function roundTo(weight, increment) {
  if (!increment || increment <= 0) return clean(weight);
  return clean(Math.round(weight / increment) * increment);
}

// Estimated 1RM, the book's formula: weight × reps × 0.0333 + weight.
// One rep is a true max, so it is returned unchanged.
export function e1rm(weight, reps) {
  if (!weight || !reps || reps < 1) return 0;
  if (reps === 1) return weight;
  return weight * reps * 0.0333 + weight;
}

// Training max: 90% of a max (true or estimated), rounded to the loading increment.
export function trainingMax(max, increment) {
  return roundTo(max * 0.9, increment);
}

// Fewest reps at `weight` whose estimated 1RM beats `best`.
export function repsToBeat(weight, best) {
  if (!weight || !best) return null;
  for (let r = 1; r <= 50; r++) {
    if (e1rm(weight, r) > best) return r;
  }
  return null;
}

// Plates per side, largest first. Returns { plates, leftover } where leftover is
// what could not be loaded with the given plates (per side).
export function platesPerSide(weight, bar, plates) {
  let rem = clean((weight - bar) / 2);
  const used = [];
  if (rem <= 0) return { plates: used, leftover: 0 };
  const sorted = [...plates].filter((p) => p > 0).sort((a, b) => b - a);
  for (const p of sorted) {
    while (rem >= p - 1e-9) {
      used.push(p);
      rem = clean(rem - p);
    }
  }
  return { plates: used, leftover: rem };
}

// ---------- Sessions ----------

export function scheduleSessions(settings) {
  return (SCHEDULES[settings.schedule] || SCHEDULES['3day']).sessions;
}

function loadWeight(fraction, tm, settings) {
  return Math.max(settings.bar || 0, roundTo(tm * fraction, settings.rounding));
}

// Builds the session at queue position `slot` for the current settings.
export function buildSession(settings, slot) {
  const queue = scheduleSessions(settings);
  const plan = queue[slot];
  if (!plan) return null;
  const option = OPTIONS[settings.option] || OPTIONS[1];
  const lifts = plan.map(([lift, week]) => {
    const tm = settings.tm[lift];
    const sets = [];
    if (week !== 4) {
      for (const [f, reps] of WARMUP) {
        sets.push({ type: 'warmup', pct: f, weight: loadWeight(f, tm, settings), reps, amrap: false, done: false, actual: null });
      }
    }
    for (const [f, reps, amrap] of option.weeks[week]) {
      sets.push({ type: 'main', pct: f, weight: loadWeight(f, tm, settings), reps, amrap: !!amrap, done: false, actual: null });
    }
    const assistance = (settings.assistance?.[lift] || []).map((a) => ({
      name: a.name,
      sets: a.sets,
      reps: a.reps,
      weight: a.mainLift ? loadWeight(settings.bbbPercent || 0.5, tm, settings) : null,
      mainLift: !!a.mainLift,
      done: Array(a.sets).fill(false),
    }));
    return { lift, week, tm, sets, assistance };
  });
  return {
    slot,
    cycle: settings.cycle,
    schedule: settings.schedule,
    option: settings.option,
    date: null,
    lifts,
  };
}

// All AMRAP results logged in a list of sessions, per lift.
export function amrapResults(sessions) {
  const out = {};
  for (const lift of LIFTS) out[lift] = [];
  for (const s of sessions) {
    for (const l of s.lifts) {
      for (const set of l.sets) {
        if (set.type === 'main' && set.amrap && set.actual != null) {
          out[l.lift].push({
            date: s.date,
            week: l.week,
            weight: set.weight,
            target: set.reps,
            reps: set.actual,
            e1rm: e1rm(set.weight, set.actual),
            sessionId: s.id,
          });
        }
      }
    }
  }
  return out;
}

export function liftIncrement(lift, settings) {
  return LOWER_BODY.has(lift) ? settings.incLower : settings.incUpper;
}

// Proposed training maxes for the next cycle.
// Prescribed reps hit on every AMRAP set: TM goes up by the lift's increment.
// Any AMRAP set missed: stalled, new TM = 90% of the best estimated 1RM this cycle
// (never above the current TM). No AMRAP logged: TM stays the same.
export function proposeNextTms(settings, cycleSessions) {
  const results = amrapResults(cycleSessions);
  const out = {};
  for (const lift of LIFTS) {
    const tm = settings.tm[lift];
    const rs = results[lift];
    if (rs.length === 0) {
      out[lift] = { status: 'nodata', current: tm, next: tm, results: rs };
      continue;
    }
    const missed = rs.some((r) => r.reps < r.target);
    if (missed) {
      const best = Math.max(...rs.map((r) => r.e1rm));
      const reset = Math.min(tm, trainingMax(best, settings.rounding));
      out[lift] = { status: 'stalled', current: tm, next: reset, bestE1rm: best, results: rs };
    } else {
      out[lift] = { status: 'progress', current: tm, next: clean(tm + liftIncrement(lift, settings)), results: rs };
    }
  }
  return out;
}

export function defaultSettings() {
  return {
    unit: 'kg',
    bar: 20,
    rounding: 2.5,
    plates: [25, 20, 15, 10, 5, 2.5, 1.25],
    incUpper: 2.5,
    incLower: 5,
    option: 1,
    schedule: '3day',
    template: 'bbb',
    bbbPercent: 0.5,
    assistance: templateAssistance('bbb'),
    tm: { press: 0, deadlift: 0, bench: 0, squat: 0 },
    cycle: 1,
    position: 0,
    lastExport: null,
  };
}
