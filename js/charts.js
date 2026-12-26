// Draws the learning curves (one line for study pictures, one for check pictures).
import { h, percent } from './ui.js';

const svg = (tag, attrs, text) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (text != null) el.textContent = text;
  return el;
};

export function curves(box, history) {
  box.replaceChildren(
    chart('Accuracy (higher is better)', history, 'acc', 'checkAcc', 1, percent),
    chart('Loss (lower is better)', history, 'loss', 'checkLoss',
      Math.max(0.1, ...history.flatMap((e) => [e.loss, e.checkLoss]).filter(Number.isFinite)) * 1.05, (v) => v.toFixed(2)));
}

const LINES = [['Study', 'var(--c0)'], ['Check', 'var(--c1)']];

function chart(title, history, a, b, max, format) {
  const W = 400, H = 190, L = 44, R = 12, T = 12, B = 26;
  const n = history.length;
  const x = (i) => (n === 1 ? (L + W - R) / 2 : L + (i / (n - 1)) * (W - L - R));
  const y = (v) => H - B - (v / max) * (H - T - B);
  const key = h('div.key');
  const readout = (i) => key.replaceChildren(
    ...LINES.map(([name, k], s) => h('span', { style: { '--k': k } }, h('i'), h('b', {}, format(history[i][s ? b : a])), ` ${name}`)),
    h('span', {}, `epoch ${i + 1}`));

  const plot = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': title });
  for (const t of [0, 0.5, 1]) {
    plot.append(svg('line', { x1: L, x2: W - R, y1: y(t * max), y2: y(t * max), stroke: 'var(--line)' }),
      svg('text', { x: L - 6, y: y(t * max) + 4, 'text-anchor': 'end' }, format(t * max)));
  }
  plot.append(svg('text', { x: x(0), y: H - 6, 'text-anchor': 'middle' }, 1));
  if (n > 1) plot.append(svg('text', { x: x(n - 1), y: H - 6, 'text-anchor': 'end' }, `epoch ${n}`));

  const cross = svg('line', { y1: T, y2: H - B, stroke: 'var(--soft)', visibility: 'hidden' });
  plot.append(cross);
  [a, b].forEach((field, s) => {
    const points = history.map((e, i) => [e[field], i]).filter(([v]) => Number.isFinite(v)).map(([v, i]) => [x(i), y(v)]);
    if (!points.length) return;
    plot.append(svg('polyline', { points: points.join(' '), fill: 'none', stroke: LINES[s][1], 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    const [cx, cy] = points.at(-1);
    plot.append(svg('circle', { cx, cy, r: 4, fill: LINES[s][1], stroke: 'var(--bg)', 'stroke-width': 2 }));
  });
  plot.onpointermove = (e) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(plot.getScreenCTM().inverse());
    const i = n === 1 ? 0 : Math.min(n - 1, Math.max(0, Math.round(((p.x - L) / (W - L - R)) * (n - 1))));
    cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i));
    cross.setAttribute('visibility', 'visible');
    readout(i);
  };
  plot.onpointerleave = () => { cross.setAttribute('visibility', 'hidden'); readout(n - 1); };
  readout(n - 1);
  return h('figure', {}, h('figcaption', {}, title), key, plot);
}
