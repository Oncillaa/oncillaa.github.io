import { BOARD, validate } from './model.js';

/** Stable breadth-first lanes; dense or very long graphs fall back to a serpentine grid. */
export function arrange(doc) {
  const clean = validate(doc);
  if (!clean.nodes.length) return clean;
  const ids = clean.nodes.map(n => n.id),
    byId = new Map(clean.nodes.map(n => [n.id, n]));
  const outgoing = new Map(ids.map(id => [id, []])),
    incoming = new Map(ids.map(id => [id, 0]));
  for (const edge of clean.edges) {
    outgoing.get(edge.from).push(edge.to);
    incoming.set(edge.to, incoming.get(edge.to) + 1);
  }
  const rank = new Map(),
    layers = [];
  function walk(seeds) {
    const queue = [];
    for (const id of seeds) if (!rank.has(id)) {
      rank.set(id, 0);
      queue.push(id);
    }
    for (let i = 0; i < queue.length; i++) {
      const current = queue[i],
        level = rank.get(current);
      (layers[level] ??= []).push(current);
      for (const to of outgoing.get(current)) if (!rank.has(to)) {
        rank.set(to, level + 1);
        queue.push(to);
      }
    }
  }
  walk(ids.filter(id => !incoming.get(id)));
  // A component made only of cycles has no root; use its first unplaced node.
  for (const id of ids) if (!rank.has(id)) walk([id]);
  const maxRows = Math.max(...layers.map(layer => layer.length));
  const pad = 24,
    maxColumns = 9,
    maxGridRows = 13;
  let cells, nCols, nRows;
  if (layers.length <= maxColumns && maxRows <= maxGridRows) {
    nCols = layers.length;
    nRows = maxRows;
    cells = layers.flatMap((layer, c) => layer.map((id, r) => ({
      id,
      c,
      r: r + (maxRows - layer.length) / 2
    })));
  } else {
    const order = layers.flat();
    nCols = Math.min(maxColumns, Math.max(3, Math.ceil(Math.sqrt(order.length * 1.35))));
    nRows = Math.ceil(order.length / nCols);
    cells = order.map((id, i) => {
      const r = Math.floor(i / nCols),
        pos = i % nCols;
      return {
        id,
        r,
        c: r % 2 ? nCols - 1 - pos : pos
      };
    });
  }
  const stepX = nCols <= 1 ? 0 : Math.min(266, (BOARD.width - 2 * pad - BOARD.nodeWidth) / (nCols - 1));
  const stepY = nRows <= 1 ? 0 : Math.min(142, (BOARD.height - 2 * pad - BOARD.nodeHeight) / (nRows - 1));
  for (const {
    id,
    c,
    r
  } of cells) {
    const node = byId.get(id);
    node.x = Math.round(pad + c * stepX);
    node.y = Math.round(pad + r * stepY);
  }
  return clean;
}
