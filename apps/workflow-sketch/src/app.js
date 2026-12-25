import { BOARD, LIMIT, KINDS, History, bounded, addNode, changeNode, removeNode, addEdge, changeEdge, removeEdge, rename, blank, fromJSON, toJSON } from './model.js';
import { arrange } from './arrange.js';
import { example } from './demo.js';
import { translate, errorMessage } from './copy.js';
import { createSurface, paint, renderExport, measureEdge } from './drawing.js';
import { bounds, zoomBox } from './layout.js';
const $ = id => document.getElementById(id);
const queryLang = new URLSearchParams(location.search).get('lang');
let lang = ['en', 'ru'].includes(queryLang) ? queryLang : navigator.language.toLowerCase().startsWith('ru') ? 'ru' : 'en';
const t = s => translate(s, lang);
function itemCount(n, en, forms) {
  if (lang !== 'ru') return n + ' ' + (n === 1 ? en : en + 's');
  const k = n % 10 === 1 && n % 100 !== 11 ? 0 : n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14) ? 1 : 2;
  return n + ' ' + forms[k];
}
const store = new History(example(lang));
let savedSnapshot = JSON.stringify(store.doc),
  selected = 'n3',
  mode = 'select',
  source = '',
  drag = null,
  editor = null,
  toastTimer;
let box = bounds(store.doc, measureEdge);
const board = $('board'),
  surface = createSurface(board, {
    interactive: true
  });
const modal = $('dialog'),
  inner = $('modal-inner');
const kindLabel = kind => t(kind[0].toUpperCase() + kind.slice(1));
const $el = (tag, cls = '', value = '') => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  n.textContent = value;
  return n;
};
const button = (txt, fn, cls = '') => {
  const b = $el('button', cls, txt);
  b.type = 'button';
  b.addEventListener('click', fn);
  return b;
};
const option = (text, value) => {
  const o = $el('option', '', text);
  o.value = value;
  return o;
};
const getNode = id => store.doc.nodes.find(n => n.id === id);
const getEdge = id => store.doc.edges.find(e => e.id === id);
const selectedLabel = id => getNode(id)?.label || '';
function message(s) {
  const el = $('toast');
  el.textContent = s;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 3200);
}
function displayBox(next = box) {
  box = next;
  board.setAttribute('viewBox', [box.x, box.y, box.w, box.h].join(' '));
}
function focusNode(node, scale = 1) {
  if (!node) return;
  const w = (matchMedia('(max-width:730px)').matches ? 410 : 720) * scale,
    h = w * .55;
  displayBox({
    x: node.x + BOARD.nodeWidth / 2 - w / 2,
    y: node.y + BOARD.nodeHeight / 2 - h / 2,
    w,
    h
  });
}
function fit() {
  displayBox(bounds(store.doc, measureEdge));
}
function draw(doc = store.doc) {
  paint(surface, doc, {
    selected,
    source,
    lang,
    interactive: true
  });
}
function language() {
  document.documentElement.lang = lang;
  document.title = 'Workflow Sketch · ' + t('Diagram board');
  for (const n of document.querySelectorAll('[data-msg]')) n.textContent = t(n.dataset.msg);
  for (const n of document.querySelectorAll('[data-aria]')) {
    n.setAttribute('aria-label', t(n.dataset.aria));
    if (n.hasAttribute('title')) n.title = t(n.dataset.aria);
  }
  $('lang').textContent = lang === 'ru' ? 'EN' : 'RU';
  $('lang').setAttribute('aria-label', lang === 'ru' ? 'Switch to English' : 'Переключить на русский');
}
function recount() {
  const doc = store.doc;
  $('doc-title').textContent = doc.title;
  $('counts').textContent = itemCount(doc.nodes.length, 'node', ['узел', 'узла', 'узлов']) + ' · ' + itemCount(doc.edges.length, 'link', ['связь', 'связи', 'связей']);
  $('undo').disabled = !store.canUndo;
  $('redo').disabled = !store.canRedo;
  $('connect').setAttribute('aria-pressed', String(mode === 'connect'));
  board.classList.toggle('connecting', mode === 'connect');
  $('mode-status').textContent = mode === 'connect' ? source ? t('Choose a target for') + ' ' + selectedLabel(source) : t('Choose the first node.') : t('Select an item or drag a node.');
}
function options() {
  const sel = $('objects');
  sel.replaceChildren();
  if (!store.doc.nodes.length) {
    sel.append(option(t('No objects yet'), ''));
    sel.disabled = true;
    return;
  }
  sel.disabled = false;
  const nodes = $el('optgroup');
  nodes.label = t('Nodes');
  for (const n of store.doc.nodes) nodes.append(option(n.id.toUpperCase() + ' · ' + n.label, n.id));
  sel.append(nodes);
  if (store.doc.edges.length) {
    const edgeGroup = $el('optgroup');
    edgeGroup.label = t('Links');
    for (const edge of store.doc.edges) edgeGroup.append(option(edge.id.toUpperCase() + ' · ' + selectedLabel(edge.from) + ' → ' + selectedLabel(edge.to), edge.id));
    sel.append(edgeGroup);
  }
  sel.value = selected;
}
function render() {
  if (!getNode(selected) && !getEdge(selected)) selected = store.doc.nodes[0]?.id || '';
  if (!getNode(source)) source = '';
  language();
  recount();
  draw();
  options();
  renderInspector();
}
function flush() {
  if (!editor?.dirty) return true;
  try {
    const next = editor.read();
    store.commit(next);
    editor.dirty = false;
    editor.error.textContent = '';
    recount();
    draw();
    options();
    return true;
  } catch (err) {
    editor.error.textContent = errorMessage(err, lang);
    editor.error.focus();
    return false;
  }
}
function selectObject(id, focus = false) {
  if (!flush()) return;
  if (mode === 'connect' && getNode(id)) {
    connectNode(id);
    return;
  }
  selected = id;
  render();
  if (focus && getNode(id)) focusNode(getNode(id));
}
function field(label, key, input) {
  const w = $el('label', 'field');
  input.id = key;
  w.htmlFor = key;
  w.append($el('span', '', label), input);
  return w;
}
function textInput(value, max, placeholder = '') {
  const item = $el('input');
  item.type = 'text';
  item.value = value;
  item.maxLength = max;
  item.placeholder = placeholder;
  return item;
}
function nodeOptions(sel, empty = '') {
  const items = store.doc.nodes.map(n => option(n.id.toUpperCase() + ' · ' + n.label, n.id));
  if (empty) items.unshift(option(empty, ''));
  sel.replaceChildren(...items);
  return sel;
}
function buildEditor(form, read, error) {
  editor = {
    dirty: false,
    read,
    error
  };
  form.addEventListener('input', () => {
    editor.dirty = true;
  });
  form.addEventListener('change', () => {
    editor.dirty = true;
  });
}
function renderInspector() {
  const body = $('inspect-body');
  body.replaceChildren();
  editor = null;
  const n = getNode(selected),
    edge = getEdge(selected);
  if (mode === 'connect') {
    connectionForm(body);
    return;
  }
  if (!n && !edge) {
    body.append($el('p', 'inspect-hint', t('Add the first node to start drawing.')), button(t('Add node'), openAdd, 'primary-action'));
    return;
  }
  const form = $el('form');
  form.noValidate = true;
  const error = $el('p', 'modal-error');
  error.setAttribute('role', 'alert');
  error.tabIndex = -1;
  body.append($el('div', 'objecttag', (n ? t('Node') : t('Link')).toUpperCase() + ' / ' + selected.toUpperCase()), form);
  if (n) {
    const kind = $el('select');
    kind.append(...KINDS.map(k => option(kindLabel(k), k)));
    kind.value = n.kind;
    const label = textInput(n.label, LIMIT.label, t('Step name'));
    const note = textInput(n.note, LIMIT.note, t('Optional note for this step'));
    form.append(field(t('Node type'), 'node-kind', kind), field(t('Label'), 'node-label', label), field(t('Notes'), 'node-note', note));
    const fs = $el('fieldset');
    fs.append($el('legend', '', t('Position')));
    const coords = $el('div', 'coordinates');
    const inputs = ['x', 'y'].map(axis => {
      const w = $el('label'),
        i = $el('input');
      i.type = 'number';
      i.min = '0';
      i.max = String(axis === 'x' ? BOARD.width - BOARD.nodeWidth : BOARD.height - BOARD.nodeHeight);
      i.step = '1';
      i.value = n[axis];
      i.id = 'node-' + axis;
      i.setAttribute('aria-label', t(axis === 'x' ? 'Horizontal position' : 'Vertical position'));
      w.append($el('span', 'axis', axis.toUpperCase()), i);
      coords.append(w);
      return i;
    });
    fs.append(coords);
    form.append(fs, error);
    buildEditor(form, () => {
      if (inputs.some(i => i.value === '' || !i.checkValidity())) throw {
        code: 'invalidPosition'
      };
      return changeNode(store.doc, n.id, {
        kind: kind.value,
        label: label.value,
        note: note.value,
        x: Number(inputs[0].value),
        y: Number(inputs[1].value)
      });
    }, error);
  } else {
    const from = nodeOptions($el('select')),
      to = nodeOptions($el('select'));
    from.value = edge.from;
    to.value = edge.to;
    const label = textInput(edge.label, LIMIT.edgeLabel, t('Optional, e.g. Approved'));
    form.append(field(t('Source'), 'edge-from', from), field(t('Target'), 'edge-to', to), field(t('Link label'), 'edge-label', label), error);
    buildEditor(form, () => changeEdge(store.doc, edge.id, {
      from: from.value,
      to: to.value,
      label: label.value
    }), error);
  }
  const actions = $el('div', 'inspector-actions'),
    save = $el('button', 'primary-action', t(n ? 'Save node' : 'Save link'));
  save.type = 'submit';
  actions.append(save);
  if (n) actions.append(button(t('Focus node'), () => {
    if (flush()) {
      focusNode(getNode(n.id));
      board.focus({
        preventScroll: true
      });
    }
  }));
  form.append(actions);
  form.addEventListener('submit', ev => {
    ev.preventDefault();
    if (flush()) {
      render();
      message(t(n ? 'Node updated.' : 'Link updated.'));
    }
  });
  body.append($el('div', 'spacer'), button(t(n ? 'Remove node' : 'Remove link'), () => askDelete(n || edge, !!n), 'danger'));
}
function connectionForm(body) {
  body.append($el('div', 'objecttag', t('Connection editor').toUpperCase()), $el('p', 'inspect-hint', t(store.doc.nodes.length < 2 ? 'Add at least two nodes to make a connection.' : 'Connect two existing nodes.')));
  const from = nodeOptions($el('select'), t('Choose source')),
    to = nodeOptions($el('select'), t('Choose target')),
    label = textInput('', LIMIT.edgeLabel, t('Optional, e.g. Approved'));
  from.value = source;
  const err = $el('p', 'modal-error');
  err.setAttribute('role', 'alert');
  const complete = () => {
    try {
      const r = addEdge(store.doc, from.value, to.value, label.value);
      store.commit(r.doc);
      selected = r.id;
      mode = 'select';
      source = '';
      render();
      message(t('Link added.'));
    } catch (ex) {
      err.textContent = errorMessage(ex, lang);
    }
  };
  from.onchange = () => {
    source = from.value;
    draw();
    recount();
  };
  body.append(field(t('Source'), 'new-from', from), field(t('Target'), 'new-to', to), field(t('Link label'), 'new-edge-label', label), err, button(t('Create link'), complete, 'primary-action'));
}
function connectNode(id) {
  if (!source) {
    source = id;
    selected = id;
    render();
    return;
  }
  try {
    const label = $('new-edge-label')?.value ?? '',
      result = addEdge(store.doc, source, id, label);
    store.commit(result.doc);
    selected = result.id;
    mode = 'select';
    source = '';
    render();
    message(t('Link added.'));
  } catch (err) {
    message(errorMessage(err, lang));
  }
}
function show(title) {
  if (!flush()) return false;
  inner.replaceChildren();
  $('modal-title').textContent = t(title);
  modal.showModal();
  return true;
}
function row(...children) {
  const r = $el('div', 'modalrow');
  r.append(...children);
  return r;
}
function replaceDoc(doc, imported = false) {
  store.commit(doc);
  selected = doc.nodes[0]?.id || '';
  mode = 'select';
  source = '';
  drag = null;
  fit();
  if (imported) savedSnapshot = JSON.stringify(store.doc);
  render();
}
function openNew() {
  if (!show('Create a diagram')) return;
  inner.append($el('p', 'note', t('Start with a blank board or the editorial example. This replaces the current document; Undo will restore it.')), row(button(t('Blank board'), () => {
    replaceDoc(blank(t('Untitled workflow')));
    modal.close();
  }, 'primary'), button(t('Load example'), () => {
    replaceDoc(example(lang));
    modal.close();
  })));
}
function openAdd() {
  if (!show('Add node')) return;
  const kind = $el('select');
  kind.append(...KINDS.map(k => option(kindLabel(k), k)));
  kind.value = 'action';
  const label = textInput(t('New action'), LIMIT.label, t('Step name'));
  let lastDefault = label.value;
  kind.onchange = () => {
    const v = t('New ' + kind.value);
    if (label.value === lastDefault) label.value = v;
    lastDefault = v;
  };
  const err = $el('p', 'modal-error');
  err.setAttribute('role', 'alert');
  const make = () => {
    try {
      const positions = [[0, 0], [0, 116], [0, -116], [235, 0], [-235, 0], [235, 116], [-235, -116], [235, -116], [-235, 116]];
      const cx = box.x + box.w / 2 - BOARD.nodeWidth / 2,
        cy = box.y + box.h / 2 - BOARD.nodeHeight / 2;
      const candidates = positions.map(([dx, dy]) => ({
        x: Math.round((cx + dx) / 8) * 8,
        y: Math.round((cy + dy) / 8) * 8
      })).filter(p => p.x >= 0 && p.x <= BOARD.width - BOARD.nodeWidth && p.y >= 0 && p.y <= BOARD.height - BOARD.nodeHeight);
      const pos = candidates.find(p => store.doc.nodes.every(n => Math.abs(p.x - n.x) > BOARD.nodeWidth + 8 || Math.abs(p.y - n.y) > BOARD.nodeHeight + 8)) || candidates[0] || {
        x: 48,
        y: 48
      };
      const r = addNode(store.doc, kind.value, label.value, pos);
      store.commit(r.doc);
      selected = r.id;
      mode = 'select';
      source = '';
      render();
      modal.close();
      message(t('Node added.'));
    } catch (ex) {
      err.textContent = errorMessage(ex, lang);
    }
  };
  inner.append($el('p', 'note', t('Place near the center of the current view.')), field(t('Node type'), 'add-kind', kind), field(t('Label'), 'add-label', label), err, row(button(t('Add node'), make, 'primary')));
  label.focus();
  label.select();
  label.onkeydown = e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      make();
    }
  };
}
function askDelete(item, isNode) {
  if (!show(isNode ? 'Delete node?' : 'Delete link?')) return;
  const extra = isNode ? store.doc.edges.filter(e => e.from === item.id || e.to === item.id).length : 0;
  inner.append($el('p', 'note', (isNode ? t('Attached links will also be removed:') + ' ' + extra + '. ' : '') + t('You can undo this edit.')), row(button(t('Cancel'), () => modal.close()), button(t('Delete'), () => {
    store.commit(isNode ? removeNode(store.doc, item.id) : removeEdge(store.doc, item.id));
    selected = '';
    render();
    modal.close();
    message(t('Object removed.'));
  }, 'danger')));
}
function openImport() {
  if (!show('Import diagram')) return;
  const input = $el('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.setAttribute('aria-label', t('Choose diagram file'));
  input.id = 'json-file';
  const error = $el('p', 'modal-error');
  error.setAttribute('role', 'alert');
  const go = button(t('Import'), async () => {
    error.textContent = '';
    const f = input.files[0];
    if (!f) {
      error.textContent = t('Choose a JSON file first.');
      return;
    }
    go.disabled = true;
    try {
      if (f.size > LIMIT.bytes) throw {
        code: 'fileSize'
      };
      let raw;
      try {
        raw = new TextDecoder('utf-8', {
          fatal: true
        }).decode(await f.arrayBuffer());
      } catch {
        throw new Error('This tool reads only UTF-8 JSON.');
      }
      const doc = fromJSON(raw);
      if (!modal.open || !inner.contains(input)) return;
      replaceDoc(doc, true);
      modal.close();
      message(t('Diagram loaded.'));
    } catch (ex) {
      error.textContent = errorMessage(ex, lang);
    } finally {
      go.disabled = false;
    }
  }, 'primary');
  inner.append($el('p', 'note', t('Choose a Workflow Sketch JSON file (max 256 KiB). Nodes and links are checked before replacing your diagram.')), field(t('Choose diagram file'), 'json-file', input), error, row(go));
}
function saveFile(name, text, mime) {
  const u = URL.createObjectURL(new Blob([text], {
      type: mime
    })),
    a = $el('a');
  a.href = u;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 2000);
  message(t('Saved to a download.'));
}
function openExport() {
  if (!show('Export diagram')) return;
  inner.append($el('p', 'note', t('SVG is a standalone image. JSON preserves the editable diagram, including private notes. Check labels and notes before sharing.')), row(button(t('Download SVG'), () => saveFile('workflow-sketch.svg', renderExport(store.doc, lang), 'image/svg+xml;charset=utf-8'), 'primary'), button(t('Download JSON'), () => {
    saveFile('workflow-sketch.json', toJSON(store.doc), 'application/json');
    savedSnapshot = JSON.stringify(store.doc);
  })));
}
function openRename() {
  if (!show('Document title')) return;
  const input = textInput(store.doc.title, LIMIT.title),
    err = $el('p', 'modal-error');
  err.setAttribute('role', 'alert');
  const save = () => {
    try {
      store.commit(rename(store.doc, input.value));
      render();
      modal.close();
    } catch (ex) {
      err.textContent = errorMessage(ex, lang);
    }
  };
  inner.append(field(t('Document title'), 'doc-name', input), err, row(button(t('Save title'), save, 'primary')));
  input.focus();
  input.select();
  input.onkeydown = e => {
    if (e.key === 'Enter') save();
  };
}
function openHelp() {
  if (!show('Local by design')) return;
  inner.append($el('p', 'note', t('Only files you explicitly choose are read. Diagram content is never executed, uploaded, or saved to browser storage. Export JSON before closing the tab.')), $el('h3', '', t('How to draw')), $el('p', 'note', t('Drag nodes in Select mode. Tab to a node and press the arrow keys to move it by 8 units (Shift: 32). Use the inspector for exact coordinates. Press Escape to cancel a connection or a drag.')), $el('h3', '', t('Connections')), $el('p', 'note', t('Choose Connect, then select a source and target on the board or in the inspector. Reverse links and loops through several nodes are allowed. A node cannot link to itself.')));
}
function undo(redo = false) {
  if (!flush()) return;
  if (redo ? store.redo() : store.undo()) {
    mode = 'select';
    source = '';
    drag = null;
    fit();
    render();
    message(t(redo ? 'Changes restored.' : 'Changes undone.'));
  }
}
$('new').onclick = openNew;
$('open').onclick = openImport;
$('export').onclick = openExport;
$('help').onclick = openHelp;
$('close').onclick = () => modal.close();
$('add-node').onclick = openAdd;
$('rename').onclick = openRename;
$('lang').onclick = () => {
  if (!flush()) return;
  lang = lang === 'ru' ? 'en' : 'ru';
  render();
};
$('undo').onclick = () => undo();
$('redo').onclick = () => undo(true);
$('objects').onchange = e => {
  const id = e.target.value;
  if (!flush()) {
    e.target.value = selected;
    return;
  }
  if (mode === 'connect') {
    mode = 'select';
    source = '';
  }
  selectObject(id, true);
};
$('connect').onclick = () => {
  if (!flush()) return;
  mode = mode === 'connect' ? 'select' : 'connect';
  source = '';
  render();
};
$('arrange').onclick = () => {
  if (!flush()) return;
  if (store.commit(arrange(store.doc))) {
    mode = 'select';
    source = '';
    fit();
    render();
    message(t('Layout arranged. Undo restores the previous positions.'));
  } else fit();
};
$('fit').onclick = fit;
$('zoom-in').onclick = () => displayBox(zoomBox(box, .8));
$('zoom-out').onclick = () => displayBox(zoomBox(box, 1.25));
const toPoint = (ev, matrix) => new DOMPoint(ev.clientX, ev.clientY).matrixTransform(matrix);
function cancelDrag() {
  if (!drag) return;
  const d = drag;
  drag = null;
  if (d.kind === 'pan') displayBox(d.box);
  if (board.hasPointerCapture(d.pointer)) board.releasePointerCapture(d.pointer);
  render();
}
board.addEventListener('pointerdown', ev => {
  if (ev.button !== 0 || drag || !ev.isPrimary || !flush()) return;
  const n = ev.target.closest('[data-node]')?.dataset.node,
    e = ev.target.closest('[data-edge]')?.dataset.edge;
  if (mode === 'connect' && n) {
    ev.preventDefault();
    connectNode(n);
    return;
  }
  if (e) {
    ev.preventDefault();
    selected = e;
    mode = 'select';
    source = '';
    render();
    board.querySelector('[data-edge="' + e + '"]')?.focus({
      preventScroll: true
    });
    return;
  }
  const matrix = board.getScreenCTM()?.inverse();
  if (!matrix) return;
  ev.preventDefault();
  board.setPointerCapture(ev.pointerId);
  const point = toPoint(ev, matrix),
    common = {
      pointer: ev.pointerId,
      matrix,
      point,
      px: ev.clientX,
      py: ev.clientY,
      moved: false
    };
  if (n) {
    selected = n;
    drag = {
      ...common,
      kind: 'node',
      id: n,
      origin: getNode(n),
      last: null
    };
    draw();
  } else drag = {
    ...common,
    kind: 'pan',
    box: {
      ...box
    }
  };
});
board.addEventListener('pointermove', ev => {
  if (!drag || drag.pointer !== ev.pointerId) return;
  if (!drag.moved && Math.hypot(ev.clientX - drag.px, ev.clientY - drag.py) < 4) return;
  drag.moved = true;
  const point = toPoint(ev, drag.matrix),
    dx = point.x - drag.point.x,
    dy = point.y - drag.point.y;
  if (drag.kind === 'pan') {
    displayBox({
      ...drag.box,
      x: drag.box.x - dx,
      y: drag.box.y - dy
    });
    return;
  }
  const x = Math.round((drag.origin.x + dx) / 4) * 4,
    y = Math.round((drag.origin.y + dy) / 4) * 4;
  const position = bounded({
    x,
    y
  });
  drag.last = {
    ...store.doc,
    nodes: store.doc.nodes.map(n => n.id === drag.id ? {
      ...n,
      ...position
    } : n)
  };
  if (!drag.frame) {
    const current = drag;
    drag.frame = requestAnimationFrame(() => {
      if (drag === current) {
        drag.frame = 0;
        draw(drag.last);
      }
    });
  }
});
board.addEventListener('pointerup', ev => {
  if (!drag || drag.pointer !== ev.pointerId) return;
  const d = drag;
  drag = null;
  if (board.hasPointerCapture(d.pointer)) board.releasePointerCapture(d.pointer);
  if (d.kind === 'node') {
    if (d.last) store.commit(d.last);
    render();
    board.querySelector('[data-node="' + d.id + '"]')?.focus({
      preventScroll: true
    });
  }
});
board.addEventListener('pointercancel', cancelDrag);
board.addEventListener('keydown', ev => {
  const id = ev.target.closest('[data-node]')?.dataset.node,
    edge = ev.target.closest('[data-edge]')?.dataset.edge;
  if ((id || edge) && ['Enter', ' '].includes(ev.key)) {
    ev.preventDefault();
    selectObject(id || edge);
    const focusId = mode === 'connect' ? id || edge : selected;
    board.querySelector('[data-' + (getNode(focusId) ? 'node' : 'edge') + '="' + focusId + '"]')?.focus({
      preventScroll: true
    });
    return;
  }
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(ev.key)) return;
  ev.preventDefault();
  if (!flush()) return;
  const d = ev.shiftKey ? 32 : 8,
    delta = {
      ArrowLeft: [-d, 0],
      ArrowRight: [d, 0],
      ArrowUp: [0, -d],
      ArrowDown: [0, d]
    }[ev.key];
  if (id && mode === 'select') {
    const n = getNode(id);
    selected = id;
    store.commit(changeNode(store.doc, id, {
      x: n.x + delta[0],
      y: n.y + delta[1]
    }));
    render();
    board.querySelector('[data-node="' + id + '"]')?.focus({
      preventScroll: true
    });
  } else displayBox({
    ...box,
    x: box.x + delta[0] * 3,
    y: box.y + delta[1] * 3
  });
});
document.addEventListener('keydown', ev => {
  if (modal.open) return;
  if (ev.key === 'Escape') {
    if (drag) cancelDrag();else if (mode === 'connect') {
      mode = 'select';
      source = '';
      render();
    }
    return;
  }
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(ev.target.tagName) || ev.isComposing) return;
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
    ev.preventDefault();
    undo(ev.shiftKey);
  } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'y') {
    ev.preventDefault();
    undo(true);
  }
});
window.addEventListener('beforeunload', event => {
  if (editor?.dirty || JSON.stringify(store.doc) !== savedSnapshot) {
    event.preventDefault();
    event.returnValue = '';
  }
});
render();
if (matchMedia('(max-width:730px)').matches) focusNode(getNode(selected));else fit();
