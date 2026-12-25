import { BOARD } from './model.js';
import { route, wrapMeasured, bounds, theme } from './layout.js';
import { translate } from './copy.js';
const NS = 'http://www.w3.org/2000/svg';
const W = BOARD.nodeWidth,
  H = BOARD.nodeHeight;
function elem(name, attrs = {}, text = null) {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text !== null) node.textContent = text;
  return node;
}
const font = 'system-ui, -apple-system, Segoe UI, sans-serif';
const mono = 'ui-monospace, SFMono-Regular, Consolas, monospace';
const metrics = document.createElement('canvas').getContext('2d');
const nodeCache = new Map(),
  edgeCache = new Map();
function pixelWidth(value, fontString, cache) {
  if (cache.has(value)) return cache.get(value);
  let width = 0;
  if (metrics) {
    metrics.font = fontString;
    width = metrics.measureText(value).width;
  } else width = Array.from(value).length * 16;
  if (cache.size >= 350) cache.clear();
  cache.set(value, width);
  return width;
}
const measureNode = s => pixelWidth(s, '600 15px ' + font, nodeCache);
export const measureEdge = s => pixelWidth(s, '13px ' + mono, edgeCache);
function text(x, y, value, attrs = {}) {
  return elem('text', {
    x,
    y,
    fill: '#e5edf8',
    'font-family': font,
    ...attrs
  }, value);
}
export function createSurface(svg, {
  interactive = false
} = {}) {
  svg.replaceChildren();
  const defs = elem('defs');
  const clip = elem('clipPath', {
    id: 'ws-node-captions',
    clipPathUnits: 'userSpaceOnUse'
  });
  clip.append(elem('rect', {
    x: 14,
    y: 22,
    width: W - 28,
    height: H - 24
  }));
  defs.append(clip);
  const grid = elem('pattern', {
    id: 'ws-grid',
    width: 24,
    height: 24,
    patternUnits: 'userSpaceOnUse'
  });
  grid.append(elem('circle', {
    cx: 1,
    cy: 1,
    r: 1.05,
    fill: '#364c62'
  }));
  defs.append(grid);
  for (const [id, color] of [['normal', '#859bb4'], ['active', '#c0dcfd']]) {
    const marker = elem('marker', {
      id: 'ws-arrow-' + id,
      viewBox: '0 0 10 10',
      refX: '9',
      refY: '5',
      markerWidth: '6',
      markerHeight: '6',
      orient: 'auto-start-reverse'
    });
    marker.append(elem('path', {
      d: 'M0 0 L10 5 L0 10 L3 5 z',
      fill: color
    }));
    defs.append(marker);
  }
  svg.append(defs);
  const bg = elem('rect', {
    x: -5000,
    y: -5000,
    width: 14000,
    height: 14000,
    fill: '#111e2c'
  });
  const dots = elem('rect', {
    x: -5000,
    y: -5000,
    width: 14000,
    height: 14000,
    fill: 'url(#ws-grid)'
  });
  if (interactive) {
    bg.setAttribute('data-backdrop', '');
    dots.setAttribute('data-backdrop', '');
  }
  const edges = elem('g', {
      'data-layer': 'edges'
    }),
    nodes = elem('g', {
      'data-layer': 'nodes'
    });
  svg.append(bg, dots, edges, nodes);
  return {
    svg,
    edges,
    nodes
  };
}
function nodeShape(n, color, active) {
  const common = {
    fill: active ? '#20374d' : '#1c2d40',
    stroke: active ? '#accffa' : color,
    'stroke-width': active ? 2.8 : 1.5
  };
  if (n.kind === 'decision') return elem('path', {
    d: `M18 0H${W - 18}L${W} 17V${H - 17}L${W - 18} ${H}H18L0 ${H - 17}V17Z`,
    ...common
  });
  const radius = n.kind === 'action' ? 5 : 24;
  return elem('rect', {
    width: W,
    height: H,
    rx: radius,
    ...common
  });
}
export function paint(surface, doc, {
  selected = '',
  source = '',
  lang = 'en',
  interactive = false
} = {}) {
  const byId = new Map(doc.nodes.map(n => [n.id, n])),
    edgeFrag = document.createDocumentFragment(),
    nodeFrag = document.createDocumentFragment();
  for (const edge of doc.edges) {
    const a = byId.get(edge.from),
      b = byId.get(edge.to),
      r = route(a, b),
      active = selected === edge.id,
      group = elem('g', {});
    if (interactive) {
      group.setAttribute('data-edge', edge.id);
      group.setAttribute('role', 'button');
      group.setAttribute('tabindex', '0');
      group.setAttribute('aria-label', translate('Link', lang) + ': ' + a.label + ' → ' + b.label + (edge.label ? ' · ' + edge.label : ''));
    }
    group.append(elem('title', {}, a.label + ' → ' + b.label + (edge.label ? ' · ' + edge.label : '')));
    if (interactive) group.append(elem('path', {
      d: r.d,
      stroke: 'transparent',
      'stroke-width': 16,
      fill: 'none'
    }));
    group.append(elem('path', {
      d: r.d,
      stroke: active ? '#c0dcfd' : '#859bb4',
      'stroke-width': active ? 2.8 : 2,
      fill: 'none',
      'stroke-linejoin': 'round',
      'marker-end': 'url(#ws-arrow-' + (active ? 'active' : 'normal') + ')'
    }));
    if (edge.label) group.append(text(r.label.x, r.label.y, edge.label, {
      'font-family': mono,
      'font-size': 13,
      'text-anchor': r.label.anchor,
      fill: active ? '#deedff' : '#cbdcf1',
      stroke: '#111e2c',
      'stroke-width': 5,
      'stroke-linejoin': 'round',
      'paint-order': 'stroke fill'
    }));
    edgeFrag.append(group);
  }
  for (const n of doc.nodes) {
    const sel = selected === n.id,
      connect = source === n.id,
      active = sel || connect,
      color = theme[n.kind];
    const g = elem('g', {
      transform: 'translate(' + n.x + ' ' + n.y + ')'
    });
    if (interactive) {
      g.setAttribute('data-node', n.id);
      g.setAttribute('tabindex', '0');
      g.setAttribute('role', 'button');
      g.setAttribute('aria-pressed', String(sel));
      g.setAttribute('aria-label', translate('Node', lang) + ': ' + n.label);
    }
    g.append(elem('title', {}, n.label), nodeShape(n, color, active));
    if (n.kind === 'end') g.append(elem('rect', {
      x: 5,
      y: 5,
      width: W - 10,
      height: H - 10,
      rx: 19,
      fill: 'none',
      stroke: '#625f81',
      'stroke-width': 1
    }));
    const tag = translate(n.kind.toUpperCase(), lang);
    g.append(text(17, 18, n.id.toUpperCase() + ' / ' + tag, {
      'font-family': mono,
      'font-size': 9,
      'letter-spacing': 1.3,
      fill: color,
      'font-weight': 600
    }));
    const lines = wrapMeasured(n.label, W - 34, measureNode),
      captions = elem('g', {
        'clip-path': 'url(#ws-node-captions)',
        'data-captions': ''
      });
    lines.forEach((v, i) => captions.append(text(17, lines.length === 1 ? 49 : 41 + 19 * i, v, {
      'font-size': 15,
      'font-weight': 600
    })));
    g.append(captions);
    if (interactive && active) for (const [x, y] of [[0, H / 2], [W, H / 2], [W / 2, 0], [W / 2, H]]) g.append(elem('circle', {
      cx: x,
      cy: y,
      r: 3.6,
      fill: '#c0dcfd',
      stroke: '#172538',
      'stroke-width': '1.4'
    }));
    if (n.note && interactive) g.append(elem('circle', {
      cx: W - 18,
      cy: 15,
      r: 2.4,
      fill: '#a2b9cf'
    }));
    nodeFrag.append(g);
  }
  surface.edges.replaceChildren(edgeFrag);
  surface.nodes.replaceChildren(nodeFrag);
}
export function renderExport(doc, lang = 'en') {
  const box = bounds(doc, measureEdge),
    svg = elem('svg', {
      viewBox: [box.x, box.y, box.w, box.h].join(' '),
      width: Math.ceil(box.w),
      height: Math.ceil(box.h),
      role: 'img',
      'aria-label': doc.title
    });
  const surface = createSurface(svg);
  svg.insertBefore(elem('title', {}, doc.title), svg.firstChild);
  paint(surface, doc, {
    lang
  });
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(svg) + '\n';
}
