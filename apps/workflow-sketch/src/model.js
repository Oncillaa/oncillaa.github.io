/** A deliberately small diagram format. IDs, coordinates and strings are the only inputs. */
export const FORMAT = 'workflow-sketch.v1';
export const BOARD = Object.freeze({
  width: 1800,
  height: 1100,
  nodeWidth: 188,
  nodeHeight: 76
});
export const LIMIT = Object.freeze({
  nodes: 100,
  edges: 240,
  title: 80,
  label: 64,
  edgeLabel: 32,
  note: 360,
  bytes: 256 * 1024,
  history: 35
});
export const KINDS = Object.freeze(['start', 'action', 'decision', 'end']);
const isObject = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
// Printable, well-formed Unicode that can safely round-trip through XML 1.0 labels.
const plainText = (v, max, required = false) => typeof v === 'string' && Array.from(v).length <= max && !/[\uD800-\uDFFF\uFFFE\uFFFF\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(v) && (!required || v.trim().length > 0);
const routeKey = (source, target) => source + '>' + target;
export class DiagramError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}
const demand = (yes, error) => {
  if (!yes) throw new DiagramError(error);
};
export function validate(data) {
  demand(isObject(data) && data.format === FORMAT, 'invalidFormat');
  demand(plainText(data.title, LIMIT.title, true), 'invalidTitle');
  demand(Array.isArray(data.nodes) && data.nodes.length <= LIMIT.nodes, 'nodeLimit');
  demand(Array.isArray(data.edges) && data.edges.length <= LIMIT.edges, 'edgeLimit');
  const ids = new Set(),
    edges = new Set(),
    pairs = new Set();
  const nodes = data.nodes.map(n => {
    demand(isObject(n) && typeof n.id === 'string' && /^n[1-9]\d{0,6}$/.test(n.id) && !ids.has(n.id), 'invalidNodeId');
    ids.add(n.id);
    demand(KINDS.includes(n.kind), 'invalidKind');
    demand(plainText(n.label, LIMIT.label, true) && plainText(n.note === undefined ? '' : n.note, LIMIT.note), 'invalidNodeText');
    demand(Number.isInteger(n.x) && Number.isInteger(n.y) && n.x >= 0 && n.x <= BOARD.width - BOARD.nodeWidth && n.y >= 0 && n.y <= BOARD.height - BOARD.nodeHeight, 'invalidPosition');
    // Reconstruct from allowlisted fields so extra imported keys never become UI attributes.
    return {
      id: n.id,
      kind: n.kind,
      label: n.label,
      note: n.note ?? '',
      x: n.x,
      y: n.y
    };
  });
  const resultEdges = data.edges.map(edge => {
    demand(isObject(edge) && typeof edge.id === 'string' && /^e[1-9]\d{0,6}$/.test(edge.id) && !edges.has(edge.id), 'invalidEdgeId');
    edges.add(edge.id);
    demand(ids.has(edge.from) && ids.has(edge.to), 'danglingEdge');
    demand(edge.from !== edge.to, 'selfEdge');
    const key = routeKey(edge.from, edge.to);
    demand(!pairs.has(key), 'duplicateEdge');
    pairs.add(key);
    demand(plainText(edge.label === undefined ? '' : edge.label, LIMIT.edgeLabel), 'invalidEdgeText');
    return {
      id: edge.id,
      from: edge.from,
      to: edge.to,
      label: edge.label ?? ''
    };
  });
  return {
    format: FORMAT,
    title: data.title,
    nodes,
    edges: resultEdges
  };
}
export function fromJSON(raw) {
  demand(typeof raw === 'string' && raw.length <= LIMIT.bytes && new TextEncoder().encode(raw).length <= LIMIT.bytes, 'fileSize');
  let data;
  try {
    data = JSON.parse(raw.replace(/^\uFEFF/, ''));
  } catch {
    throw new DiagramError('invalidJson');
  }
  return validate(data);
}
export function toJSON(doc) {
  return JSON.stringify(validate(doc), null, 2) + '\n';
}
export const blank = (title = 'Untitled workflow') => validate({
  format: FORMAT,
  title,
  nodes: [],
  edges: []
});
function fresh(list, prefix) {
  const used = new Set(list.map(x => x.id));
  for (let n = 1; n < 9999999; n++) if (!used.has(prefix + n)) return prefix + n;
  throw new DiagramError('nodeLimit');
}
export function bounded(point) {
  return {
    x: Math.max(0, Math.min(BOARD.width - BOARD.nodeWidth, Math.round(point.x))),
    y: Math.max(0, Math.min(BOARD.height - BOARD.nodeHeight, Math.round(point.y)))
  };
}
export function addNode(doc, kind, label, position) {
  demand(doc.nodes.length < LIMIT.nodes, 'nodeLimit');
  const node = {
    id: fresh(doc.nodes, 'n'),
    kind,
    label,
    note: '',
    ...bounded(position)
  };
  return {
    doc: validate({
      ...doc,
      nodes: [...doc.nodes, node]
    }),
    id: node.id
  };
}
export function changeNode(doc, id, fields) {
  demand(doc.nodes.some(n => n.id === id), 'missingNode');
  return validate({
    ...doc,
    nodes: doc.nodes.map(n => n.id !== id ? n : {
      id: n.id,
      kind: fields.kind ?? n.kind,
      label: fields.label ?? n.label,
      note: fields.note ?? n.note,
      ...bounded({
        x: fields.x ?? n.x,
        y: fields.y ?? n.y
      })
    })
  });
}
export function removeNode(doc, id) {
  return validate({
    ...doc,
    nodes: doc.nodes.filter(n => n.id !== id),
    edges: doc.edges.filter(e => e.from !== id && e.to !== id)
  });
}
export function addEdge(doc, from, to, label = '') {
  demand(doc.edges.length < LIMIT.edges, 'edgeLimit');
  const edge = {
    id: fresh(doc.edges, 'e'),
    from,
    to,
    label
  };
  return {
    doc: validate({
      ...doc,
      edges: [...doc.edges, edge]
    }),
    id: edge.id
  };
}
export function changeEdge(doc, id, fields) {
  demand(doc.edges.some(e => e.id === id), 'missingEdge');
  return validate({
    ...doc,
    edges: doc.edges.map(e => e.id === id ? {
      id: e.id,
      from: fields.from ?? e.from,
      to: fields.to ?? e.to,
      label: fields.label ?? e.label
    } : e)
  });
}
export function removeEdge(doc, id) {
  return validate({
    ...doc,
    edges: doc.edges.filter(e => e.id !== id)
  });
}
export function rename(doc, title) {
  return validate({
    ...doc,
    title
  });
}
export class History {
  #past = [];
  #future = [];
  #doc;
  constructor(initial) {
    this.#doc = validate(initial);
  }
  get doc() {
    return this.#doc;
  }
  get canUndo() {
    return this.#past.length > 0;
  }
  get canRedo() {
    return this.#future.length > 0;
  }
  commit(next) {
    const cleaned = validate(next);
    if (JSON.stringify(cleaned) === JSON.stringify(this.#doc)) return false;
    this.#past.push(this.#doc);
    if (this.#past.length > LIMIT.history) this.#past.shift();
    this.#future = [];
    this.#doc = cleaned;
    return true;
  }
  undo() {
    if (!this.canUndo) return false;
    this.#future.push(this.#doc);
    this.#doc = this.#past.pop();
    return true;
  }
  redo() {
    if (!this.canRedo) return false;
    this.#past.push(this.#doc);
    this.#doc = this.#future.pop();
    return true;
  }
}
