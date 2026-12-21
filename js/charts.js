// Single-series line chart as inline SVG, with a tap/hover crosshair and a data table.
// Colors come from CSS custom properties (see app.css), so light and dark both work.

const NS = 'http://www.w3.org/2000/svg';

function svg(tag, attrs = {}) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

function niceStep(range, count) {
  const raw = range / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / mag;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * mag;
}

function fmtDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function fmtNum(n) {
  return (Math.round(n * 10) / 10).toString();
}

// points: [{ date: 'YYYY-MM-DD', value: number, detail?: string }]
export function lineChart({ points, unit, label }) {
  const wrap = document.createElement('div');
  wrap.className = 'chart';

  if (points.length < 2) {
    const p = document.createElement('p');
    p.className = 'muted';
    p.textContent = points.length === 1
      ? `One entry so far: ${fmtNum(points[0].value)} ${unit} on ${fmtDate(points[0].date)}.`
      : 'No data yet.';
    wrap.append(p);
    return wrap;
  }

  const W = 340, H = 170, L = 40, R = 14, T = 12, B = 24;
  const times = points.map((p) => Date.parse(p.date));
  const values = points.map((p) => p.value);
  let t0 = Math.min(...times), t1 = Math.max(...times);
  if (t1 === t0) { t0 -= 86400000; t1 += 86400000; }
  let v0 = Math.min(...values), v1 = Math.max(...values);
  if (v1 - v0 < 1) { v0 -= 1; v1 += 1; }
  const step = niceStep(v1 - v0, 3);
  v0 = Math.floor(v0 / step) * step;
  v1 = Math.ceil(v1 / step) * step;

  const x = (t) => L + ((t - t0) / (t1 - t0)) * (W - L - R);
  const y = (v) => T + (1 - (v - v0) / (v1 - v0)) * (H - T - B);

  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${label}, ${points.length} points` });

  for (let v = v0; v <= v1 + 1e-9; v += step) {
    root.append(svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'grid' }));
    const t = svg('text', { x: L - 6, y: y(v) + 4, class: 'axis', 'text-anchor': 'end' });
    t.textContent = fmtNum(v);
    root.append(t);
  }
  const first = svg('text', { x: L, y: H - 6, class: 'axis', 'text-anchor': 'start' });
  first.textContent = fmtDate(points[0].date);
  const last = svg('text', { x: W - R, y: H - 6, class: 'axis', 'text-anchor': 'end' });
  last.textContent = fmtDate(points[points.length - 1].date);
  root.append(first, last);

  const coords = points.map((p, i) => [x(times[i]), y(p.value)]);
  const line = coords.map(([cx, cy], i) => `${i ? 'L' : 'M'}${cx.toFixed(1)},${cy.toFixed(1)}`).join('');
  const area = `${line}L${coords[coords.length - 1][0].toFixed(1)},${y(v0)}L${coords[0][0].toFixed(1)},${y(v0)}Z`;
  root.append(svg('path', { d: area, class: 'area' }));
  root.append(svg('path', { d: line, class: 'line' }));
  const [ex, ey] = coords[coords.length - 1];
  root.append(svg('circle', { cx: ex, cy: ey, r: 4, class: 'dot' }));

  // Crosshair + readout, shown on hover or tap.
  const cross = svg('line', { y1: T, y2: H - B, class: 'cross', visibility: 'hidden' });
  const hoverDot = svg('circle', { r: 5, class: 'dot', visibility: 'hidden' });
  root.append(cross, hoverDot);
  const readout = document.createElement('div');
  readout.className = 'readout';
  readout.textContent = `Latest: ${fmtNum(values[values.length - 1])} ${unit} · ${fmtDate(points[points.length - 1].date)}`;

  const hit = svg('rect', { x: L, y: 0, width: W - L - R, height: H, fill: 'transparent' });
  root.append(hit);
  const show = (evt) => {
    const box = root.getBoundingClientRect();
    const px = ((evt.clientX - box.left) / box.width) * W;
    let best = 0;
    for (let i = 1; i < coords.length; i++) {
      if (Math.abs(coords[i][0] - px) < Math.abs(coords[best][0] - px)) best = i;
    }
    const [cx, cy] = coords[best];
    cross.setAttribute('x1', cx); cross.setAttribute('x2', cx);
    hoverDot.setAttribute('cx', cx); hoverDot.setAttribute('cy', cy);
    cross.setAttribute('visibility', 'visible');
    hoverDot.setAttribute('visibility', 'visible');
    const p = points[best];
    readout.textContent = `${fmtDate(p.date)}: ${fmtNum(p.value)} ${unit}${p.detail ? ' · ' + p.detail : ''}`;
  };
  hit.addEventListener('pointermove', show);
  hit.addEventListener('pointerdown', show);

  wrap.append(root, readout);

  const details = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = 'Show as table';
  const table = document.createElement('table');
  const head = table.insertRow();
  for (const h of ['Date', `${label} (${unit})`, '']) {
    const th = document.createElement('th');
    th.textContent = h;
    head.append(th);
  }
  for (const p of [...points].reverse()) {
    const row = table.insertRow();
    row.insertCell().textContent = fmtDate(p.date);
    row.insertCell().textContent = fmtNum(p.value);
    row.insertCell().textContent = p.detail || '';
  }
  details.append(summary, table);
  wrap.append(details);
  return wrap;
}
