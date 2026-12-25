import { BOARD } from './model.js';
const W = BOARD.nodeWidth,
  H = BOARD.nodeHeight;
export const theme = Object.freeze({
  start: '#85d7c6',
  action: '#91b7ee',
  decision: '#efc88b',
  end: '#a79ddd'
});
// Prefer right-angle segments. Routes avoid endpoint boxes, but do not solve global obstacle avoidance.
export function route(a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    cx = n => n.x + W / 2,
    cy = n => n.y + H / 2;
  let points;
  if (Math.abs(dy) < H * .75 && dx >= W) {
    const mid = (a.x + W + b.x) / 2;
    points = [[a.x + W, cy(a)], [mid, cy(a)], [mid, cy(b)], [b.x, cy(b)]];
  } else if (Math.abs(dx) < W * .65 && dy >= H) {
    const mid = (a.y + H + b.y) / 2;
    points = [[cx(a), a.y + H], [cx(a), mid], [cx(b), mid], [cx(b), b.y]];
  } else if (Math.abs(dx) < W * .65 && dy <= -H) {
    const mid = (a.y + b.y + H) / 2;
    points = [[cx(a), a.y], [cx(a), mid], [cx(b), mid], [cx(b), b.y + H]];
  } else if (dx < 0 && dy < 0) {
    points = [[a.x, cy(a)], [cx(b), cy(a)], [cx(b), b.y + H]];
  } else if (dx < 0) {
    const low = Math.max(a.y + H, b.y + H) + 38;
    points = [[cx(a), a.y + H], [cx(a), low], [cx(b), low], [cx(b), b.y + H]];
  } else {
    const mid = (a.x + W + b.x) / 2;
    points = [[a.x + W, cy(a)], [mid, cy(a)], [mid, cy(b)], [b.x, cy(b)]];
  }
  points = points.filter((p, i) => !i || p[0] !== points[i - 1][0] || p[1] !== points[i - 1][1]);
  if (points.length < 2) {
    const high = Math.min(a.y, b.y) - 26;
    points = [[cx(a), a.y], [cx(a), high], [cx(b), high], [cx(b), b.y]];
  }
  let best = 0;
  for (let i = 1; i < points.length - 1; i++) if (length(points[i], points[i + 1]) > length(points[best], points[best + 1])) best = i;
  const [x, y] = points[best],
    [x2, y2] = points[best + 1],
    horizontal = y === y2;
  return {
    points,
    d: points.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join(' '),
    label: {
      x: (x + x2) / 2 + (horizontal ? 0 : 12),
      y: (y + y2) / 2 + (horizontal ? -10 : 0),
      anchor: horizontal ? 'middle' : 'start'
    }
  };
}
const length = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, {
  granularity: 'grapheme'
}) : null;
const clusters = s => segmenter ? Array.from(segmenter.segment(s), item => item.segment) : Array.from(s);

/** Two lines. Width is supplied by the renderer so Cyrillic and emoji cannot overflow. */
export function wrapMeasured(text, maxWidth, measure) {
  const clean = text.trim();
  if (measure(clean) <= maxWidth) return [clean];
  const chars = clusters(clean);
  function fitting(parts, suffix = '') {
    let count = 0;
    while (count < parts.length && measure(parts.slice(0, count + 1).join('') + suffix) <= maxWidth) count++;
    return count;
  }
  let cut = Math.max(1, fitting(chars));
  const split = chars.lastIndexOf(' ', cut);
  if (split >= Math.floor(cut / 2) && split > 0) cut = split;
  const first = chars.slice(0, cut).join('').trimEnd(),
    rest = chars.slice(cut).join('').trimStart();
  if (!rest) return [first];
  const tail = clusters(rest);
  const second = measure(rest) <= maxWidth ? rest : tail.slice(0, fitting(tail, '…')).join('').trimEnd() + '…';
  return [first, second];
}
export function bounds(doc, measureEdge = s => Array.from(s).length * 16) {
  if (!doc.nodes.length) return {
    x: 0,
    y: 0,
    w: 1100,
    h: 470
  };
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  function account(x, y) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  const byId = new Map(doc.nodes.map(n => [n.id, n]));
  for (const n of doc.nodes) {
    account(n.x, n.y);
    account(n.x + W, n.y + H);
  }
  for (const e of doc.edges) {
    const r = route(byId.get(e.from), byId.get(e.to));
    for (const p of r.points) account(...p);
    if (e.label) {
      const width = measureEdge(e.label) + 4;
      account(r.label.x - (r.label.anchor === 'middle' ? width / 2 : 0), r.label.y - 15);
      account(r.label.x + (r.label.anchor === 'middle' ? width / 2 : width), r.label.y + 4);
    }
  }
  const pad = 52;
  return {
    x: minX - pad,
    y: minY - pad,
    w: Math.max(300, maxX - minX + pad * 2),
    h: Math.max(250, maxY - minY + pad * 2)
  };
}
export function zoomBox(box, factor, point = null) {
  const cx = point?.x ?? box.x + box.w / 2,
    cy = point?.y ?? box.y + box.h / 2;
  const scale = Math.max(270 / box.w, Math.min(2700 / box.w, factor));
  return {
    x: cx - (cx - box.x) * scale,
    y: cy - (cy - box.y) * scale,
    w: box.w * scale,
    h: box.h * scale
  };
}
