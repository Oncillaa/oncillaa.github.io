import {
  TILE_SIZE,
  LIMITS,
  blankMap,
  cloneMap,
  sameMap,
  parseMap,
  serializeMap,
  normalizeName,
  validDimension,
  resizeMap,
  croppedCount,
  cellAt,
  inside,
  paintCell,
  stroke,
  flood,
  filledCount,
  History,
} from "./model.js";
import { TILES, ATLAS_COLUMNS, atlasPixels, tilePixels } from "./tiles.js";
import { demoMap } from "./demo.js";
import { translate } from "./copy.js";

const $ = (id) => document.getElementById(id);
const tr = (key, values) => translate(lang, key, values);
let lang =
  new URLSearchParams(location.search).get("lang") === "ru" ||
  (!new URLSearchParams(location.search).has("lang") &&
    navigator.language.toLowerCase().startsWith("ru"))
    ? "ru"
    : "en";
let map = demoMap(lang),
  checkpoint = cloneMap(map);
const history = new History();
let active = 0,
  tiles = [1, 12],
  tool = "brush",
  cellCursor = { x: 11, y: 8 };
let grid = true,
  fitMode = true,
  cellView = 32,
  drag = null,
  pan = null,
  frameRequest = 0,
  toastTimer = 0,
  importRun = 0;
const board = $("board"),
  viewport = $("viewport"),
  frame = $("board-frame");
const zoomSizes = [4, 8, 12, 16, 24, 32, 48, 64];
const urls = new Set(),
  layerEls = [],
  tileEls = new Map();
const atlas = document.createElement("canvas");
const pixels = atlasPixels();
atlas.width = pixels.width;
atlas.height = pixels.height;
atlas
  .getContext("2d")
  .putImageData(new ImageData(pixels.data, pixels.width, pixels.height), 0, 0);
const tools = {
  brush: "Brush",
  erase: "Eraser",
  fill: "Fill",
  pick: "Sample",
  navigate: "Navigate",
};

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === "text") node.textContent = value;
    else if (key === "className") node.className = value;
    else node.setAttribute(key, value);
  }
  for (const child of children) node.append(child);
  return node;
}
function iconEye(visible) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  for (const [key, value] of Object.entries({
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1.6",
    "aria-hidden": "true",
  }))
    svg.setAttribute(key, value);
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute(
    "d",
    visible
      ? "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"
      : "M3 5l18 14M2 12s4-7 10-7 10 7 10 7a20 20 0 0 1-3 3m-4 3a9 9 0 0 1-3 1c-6 0-10-7-10-7",
  );
  svg.append(path);
  if (visible) {
    const center = document.createElementNS(svg.namespaceURI, "circle");
    center.setAttribute("cx", "12");
    center.setAttribute("cy", "12");
    center.setAttribute("r", "3");
    svg.append(center);
  }
  return svg;
}
function tileLabel(id) {
  return TILES[id][lang];
}
function layerLabel(layer) {
  return tr(layer === 0 ? "Terrain" : "Details");
}
function drawTile(target, id) {
  target
    .getContext("2d")
    .putImageData(new ImageData(tilePixels(id), TILE_SIZE, TILE_SIZE), 0, 0);
}
function initControls() {
  // Visible layer order matches compositing order (Details above Terrain).
  for (const i of [1, 0]) {
    const name = el("b"),
      count = el("small");
    const select = el(
      "button",
      {
        type: "button",
        className: "layer-select",
        id: "select-layer-" + i,
        "aria-pressed": "false",
      },
      [
        el("span", {
          className: "layer-badge",
          text: String(i + 1).padStart(2, "0"),
          "aria-hidden": "true",
        }),
        el("span", { className: "layer-text" }, [name, count]),
      ],
    );
    const eye = el("button", {
      type: "button",
      className: "layer-eye",
      id: "toggle-layer-" + i,
    });
    const row = el("div", { className: "layer-row", id: "layer-" + i }, [
      select,
      eye,
    ]);
    select.addEventListener("click", () => selectLayer(i));
    eye.addEventListener("click", () => toggleLayer(i));
    layerEls[i] = { row, select, name, count, eye };
    $("layers").append(row);
  }
  for (const item of TILES.slice(1)) {
    const canvas = el("canvas", {
      width: TILE_SIZE,
      height: TILE_SIZE,
      "aria-hidden": "true",
    });
    drawTile(canvas, item.id);
    const button = el(
      "button",
      {
        type: "button",
        "data-tile": item.id,
        "aria-pressed": "false",
        className: "tile " + (item.group === "details" ? "detail" : ""),
      },
      [
        canvas,
        el("small", {
          text: String(item.id).padStart(2, "0"),
          "aria-hidden": "true",
        }),
      ],
    );
    button.addEventListener("click", () => chooseTile(item.id));
    tileEls.set(item.id, button);
    $(item.group === "details" ? "detail-palette" : "terrain-palette").append(
      button,
    );
  }
  tileEls.set(0, $("transparent"));
  $("transparent").addEventListener("click", () => chooseTile(0));
}
function updateLabels() {
  document.documentElement.lang = lang;
  document.title =
    lang === "ru" ? "TileForge / Редактор тайлов" : "TileForge / Map workbench";
  for (const node of document.querySelectorAll("[data-i]"))
    node.textContent = tr(node.dataset.i);
  for (const node of document.querySelectorAll("[data-aria]"))
    node.setAttribute("aria-label", tr(node.dataset.aria));
  for (const node of document.querySelectorAll("[data-title]"))
    node.title = tr(node.dataset.title);
  $("language").textContent = lang === "ru" ? "EN" : "RU";
  $("language").setAttribute(
    "aria-label",
    lang === "ru" ? "Switch to English" : "Переключить на русский",
  );
  for (const [id, button] of tileEls) {
    button.title = String(id).padStart(2, "0") + " / " + tileLabel(id);
    button.setAttribute(
      "aria-label",
      tileLabel(id) + " · " + tr("Tile") + " " + id,
    );
  }
  if (drag === null && pan === null) updateChrome();
}
function updateChrome() {
  $("map-name").textContent = map.name;
  $("dimensions").textContent = map.width + " × " + map.height;
  $("ruler-x").textContent = String(map.width - 1);
  $("ruler-y").textContent = String(map.height - 1);
  $("active-display").textContent =
    layerLabel(active) +
    (map.layers[active].visible ? "" : " · " + tr("Hidden layer"));
  for (const i of [1, 0]) {
    const item = layerEls[i],
      layer = map.layers[i];
    item.name.textContent = layerLabel(i);
    item.count.textContent =
      filledCount(map, i) + " / " + map.width * map.height;
    item.row.classList.toggle("active", active === i);
    item.row.classList.toggle("invisible", !layer.visible);
    item.select.setAttribute("aria-pressed", String(active === i));
    item.select.setAttribute(
      "aria-label",
      tr("Select layer") + ": " + layerLabel(i),
    );
    item.eye.setAttribute("aria-pressed", String(layer.visible));
    const label =
      tr(layer.visible ? "Hide layer" : "Show layer") + ": " + layerLabel(i);
    item.eye.title = label;
    item.eye.setAttribute("aria-label", label);
    item.eye.replaceChildren(iconEye(layer.visible));
  }
  drawTile($("swatch"), tiles[active]);
  $("tile-name").textContent = tileLabel(tiles[active]);
  $("tile-code").textContent =
    "ID " + String(tiles[active]).padStart(2, "0") + " / 16 × 16 px";
  for (const [id, button] of tileEls)
    button.setAttribute("aria-pressed", String(id === tiles[active]));
  for (const button of document.querySelectorAll("[data-tool]"))
    button.setAttribute("aria-pressed", String(tool === button.dataset.tool));
  board.classList.toggle("navigate", tool === "navigate");
  $("grid").setAttribute("aria-pressed", String(grid));
  $("grid-overlay").hidden = !grid;
  $("undo").disabled = !history.canUndo;
  $("redo").disabled = !history.canRedo;
  $("save-status").textContent = tr(
    sameMap(map, checkpoint)
      ? "Session only · export JSON to keep your map"
      : "Changed · export JSON before closing",
  );
  updateCursor();
}
function notify(message, error = false) {
  const node = $("toast");
  clearTimeout(toastTimer);
  node.textContent = message;
  node.classList.toggle("error", error);
  node.hidden = false;
  toastTimer = setTimeout(
    () => {
      node.hidden = true;
    },
    error ? 5500 : 3000,
  );
}
function updateCursor() {
  cellCursor.x = Math.min(map.width - 1, Math.max(0, cellCursor.x));
  cellCursor.y = Math.min(map.height - 1, Math.max(0, cellCursor.y));
  $("coords").textContent =
    "X " +
    String(cellCursor.x).padStart(2, "0") +
    " · Y " +
    String(cellCursor.y).padStart(2, "0");
  $("cell-info").textContent = tileLabel(
    cellAt(map, active, cellCursor.x, cellCursor.y),
  );
  $("cursor").style.transform =
    "translate(" +
    cellCursor.x * cellView +
    "px," +
    cellCursor.y * cellView +
    "px)";
  $("cursor").hidden = tool === "navigate";
}
function mapCanvas(target, source) {
  const width = source.width * TILE_SIZE,
    height = source.height * TILE_SIZE;
  if (target.width !== width) target.width = width;
  if (target.height !== height) target.height = height;
  const ctx = target.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, width, height);
  for (const layer of source.layers) {
    if (!layer.visible) continue;
    for (let i = 0; i < layer.cells.length; i++) {
      const id = layer.cells[i];
      if (id === 0) continue;
      ctx.drawImage(
        atlas,
        (id % ATLAS_COLUMNS) * TILE_SIZE,
        Math.floor(id / ATLAS_COLUMNS) * TILE_SIZE,
        TILE_SIZE,
        TILE_SIZE,
        (i % source.width) * TILE_SIZE,
        Math.floor(i / source.width) * TILE_SIZE,
        TILE_SIZE,
        TILE_SIZE,
      );
    }
  }
}
function redraw() {
  mapCanvas(board, map);
}
function scheduleDraw() {
  if (frameRequest) return;
  frameRequest = requestAnimationFrame(() => {
    frameRequest = 0;
    redraw();
  });
}
function layout(center = false) {
  if (fitMode) {
    const maxCell = Math.floor(
      Math.min(
        (viewport.clientWidth - 26) / map.width,
        (viewport.clientHeight - 66) / map.height,
        64,
      ),
    );
    const fits = zoomSizes.filter((size) => size <= maxCell);
    // Keep integer tile boundaries even on very compact screens.
    cellView =
      maxCell < 16 ? Math.max(2, maxCell) : fits.length ? fits.at(-1) : 16;
    // Below 2×, fill the available view rather than wasting usable touch area.
    if (maxCell >= 16 && maxCell < 32) cellView = maxCell;
  }
  frame.style.width = map.width * cellView + "px";
  frame.style.height = map.height * cellView + "px";
  frame.style.setProperty("--cell", cellView + "px");
  $("zoom-level").textContent = Math.round((cellView / TILE_SIZE) * 100) + "%";
  $("zoom-out").disabled = cellView <= 2;
  $("zoom-in").disabled = cellView >= 64;
  if (center) {
    viewport.scrollLeft = Math.max(
      0,
      (viewport.scrollWidth - viewport.clientWidth) / 2,
    );
    viewport.scrollTop = Math.max(
      0,
      (viewport.scrollHeight - viewport.clientHeight) / 2,
    );
  }
  updateCursor();
}
function render(center = false) {
  redraw();
  layout(center);
  updateChrome();
}
function ensureCursorVisible() {
  const r = $("cursor").getBoundingClientRect(),
    v = viewport.getBoundingClientRect(),
    padding = 10;
  if (r.left < v.left + padding)
    viewport.scrollLeft -= v.left + padding - r.left;
  if (r.right > v.right - padding)
    viewport.scrollLeft += r.right - v.right + padding;
  if (r.top < v.top + padding) viewport.scrollTop -= v.top + padding - r.top;
  if (r.bottom > v.bottom - padding)
    viewport.scrollTop += r.bottom - v.bottom + padding;
}
function zoom(direction) {
  finishStroke(false);
  const next =
    direction > 0
      ? zoomSizes.find((n) => n > cellView)
      : zoomSizes.filter((n) => n < cellView).at(-1);
  if (next === undefined && direction > 0) return;
  fitMode = false;
  cellView = next ?? 2;
  layout(true);
}
function setTool(next) {
  finishStroke(false);
  if (!Object.hasOwn(tools, next)) return;
  tool = next;
  updateChrome();
}
function selectLayer(next) {
  finishStroke(false);
  active = next;
  updateChrome();
}
function toggleLayer(i) {
  finishStroke(false);
  const before = cloneMap(map);
  map.layers[i].visible = !map.layers[i].visible;
  history.commit(before, map);
  render();
}
function chooseTile(id) {
  finishStroke(false);
  tiles[active] = id;
  if (tool === "erase" || tool === "pick" || tool === "navigate")
    tool = "brush";
  updateChrome();
}
function finishStroke(cancel = false) {
  if (!drag) return;
  const current = drag;
  drag = null;
  if (cancel) map = current.before;
  else if (history.commit(current.before, map)) updateChrome();
  if (board.hasPointerCapture?.(current.pointer))
    board.releasePointerCapture(current.pointer);
  if (cancel) render();
  else redraw();
}
function endPan() {
  if (!pan) return;
  const current = pan;
  pan = null;
  if (board.hasPointerCapture?.(current.pointer))
    board.releasePointerCapture(current.pointer);
}
function actionAt(x, y) {
  if (!map.layers[active].visible) {
    notify(tr("Show this layer before painting."), true);
    return;
  }
  if (tool === "navigate") return;
  if (tool === "pick") {
    tiles[active] = cellAt(map, active, x, y);
    updateChrome();
    notify(tr("Sampled") + " · " + tileLabel(tiles[active]));
    return;
  }
  const before = cloneMap(map),
    id = tool === "erase" ? 0 : tiles[active];
  if (tool === "fill") flood(map, active, x, y, id);
  else paintCell(map, active, x, y, id);
  if (history.commit(before, map)) render();
}
function pointerCell(event) {
  const rect = board.getBoundingClientRect(),
    x = Math.floor(((event.clientX - rect.left) * map.width) / rect.width),
    y = Math.floor(((event.clientY - rect.top) * map.height) / rect.height);
  return inside(map, x, y) ? { x, y } : null;
}
board.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || event.isPrimary === false || drag || pan) return;
  if (tool === "navigate") {
    if (event.pointerType === "touch") return;
    event.preventDefault();
    pan = {
      pointer: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: viewport.scrollLeft,
      top: viewport.scrollTop,
    };
    board.setPointerCapture(event.pointerId);
    return;
  }
  const at = pointerCell(event);
  if (!at) return;
  event.preventDefault();
  board.focus({ preventScroll: true });
  cellCursor = at;
  updateCursor();
  if (!map.layers[active].visible) {
    notify(tr("Show this layer before painting."), true);
    return;
  }
  if (tool === "fill" || tool === "pick") {
    actionAt(at.x, at.y);
    return;
  }
  drag = {
    pointer: event.pointerId,
    before: cloneMap(map),
    last: at,
    layer: active,
    tile: tool === "erase" ? 0 : tiles[active],
  };
  board.setPointerCapture(event.pointerId);
  paintCell(map, drag.layer, at.x, at.y, drag.tile);
  scheduleDraw();
  updateCursor();
});
board.addEventListener("pointermove", (event) => {
  if (pan && event.pointerId === pan.pointer) {
    viewport.scrollLeft = pan.left + pan.x - event.clientX;
    viewport.scrollTop = pan.top + pan.y - event.clientY;
    return;
  }
  const at = pointerCell(event);
  if (!at) {
    if (drag && event.pointerId === drag.pointer) drag.last = null;
    return;
  }
  if (drag && event.pointerId === drag.pointer) {
    if (drag.last)
      stroke(map, drag.layer, drag.last.x, drag.last.y, at.x, at.y, drag.tile);
    else paintCell(map, drag.layer, at.x, at.y, drag.tile);
    drag.last = at;
    scheduleDraw();
  }
  if (event.isPrimary !== false) {
    cellCursor = at;
    updateCursor();
  }
});
board.addEventListener("pointerup", (event) => {
  if (drag && event.pointerId === drag.pointer) finishStroke(false);
  if (pan && event.pointerId === pan.pointer) endPan();
});
board.addEventListener("pointercancel", (event) => {
  if (drag && event.pointerId === drag.pointer) finishStroke(true);
  if (pan && event.pointerId === pan.pointer) endPan();
});
board.addEventListener("lostpointercapture", (event) => {
  if (drag && event.pointerId === drag.pointer) finishStroke(true);
  if (pan && event.pointerId === pan.pointer) endPan();
});
board.addEventListener("keydown", (event) => {
  const delta = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  }[event.key];
  if (delta && !event.altKey && !event.ctrlKey && !event.metaKey) {
    event.preventDefault();
    finishStroke(false);
    if (tool === "navigate") {
      viewport.scrollLeft += delta[0] * cellView;
      viewport.scrollTop += delta[1] * cellView;
    } else {
      cellCursor.x += delta[0];
      cellCursor.y += delta[1];
      updateCursor();
      ensureCursorVisible();
    }
  } else if (
    event.code === "Space" &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey
  ) {
    event.preventDefault();
    if (!event.repeat) {
      finishStroke(false);
      actionAt(cellCursor.x, cellCursor.y);
    }
  }
});
function undo() {
  finishStroke(false);
  if (!history.canUndo) return;
  map = history.undo(map);
  render();
  notify(tr("Undo complete."));
}
function redo() {
  finishStroke(false);
  if (!history.canRedo) return;
  map = history.redo(map);
  render();
  notify(tr("Redo complete."));
}
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && (drag || pan)) {
    event.preventDefault();
    finishStroke(true);
    endPan();
    return;
  }
  if (
    $("dialog").open ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName) ||
    event.target.isContentEditable
  )
    return;
  const key = event.key.toLowerCase();
  if ((event.ctrlKey || event.metaKey) && !event.altKey) {
    if (key === "z") {
      event.preventDefault();
      event.shiftKey ? redo() : undo();
    }
    if (key === "y") {
      event.preventDefault();
      redo();
    }
    return;
  }
  if (event.altKey) return;
  const shortcuts = {
    b: "brush",
    e: "erase",
    f: "fill",
    i: "pick",
    h: "navigate",
  };
  if (Object.hasOwn(shortcuts, key)) {
    event.preventDefault();
    setTool(shortcuts[key]);
  }
});
function canReplace() {
  finishStroke(false);
  return (
    sameMap(map, checkpoint) ||
    window.confirm(
      tr("Replace the unsaved map? Export JSON first if you need to keep it."),
    )
  );
}
function replaceMap(next) {
  importRun++;
  map = next;
  checkpoint = cloneMap(next);
  history.clear();
  active = 0;
  tiles = [1, 12];
  tool = "brush";
  cellCursor = {
    x: Math.floor(next.width / 2),
    y: Math.floor(next.height / 2),
  };
  fitMode = true;
  render(true);
}
function modal(title, content) {
  $("modal-title").textContent = tr(title);
  $("modal-inner").replaceChildren(content);
  $("dialog").showModal();
}
function closeModal() {
  if ($("dialog").open) $("dialog").close();
}
function field(title, id, value, numeric = false) {
  const input = el("input", {
    id,
    type: numeric ? "number" : "text",
    value,
    required: "",
    ...(numeric
      ? { min: LIMITS.min, max: LIMITS.max, step: 1 }
      : { maxlength: 128 }),
  });
  return [
    el("label", { for: id }, [document.createTextNode(tr(title)), input]),
    input,
  ];
}
function sizeFields(w, h) {
  const [wl, wi] = field("Width (tiles)", "width", w, true),
    [hl, hi] = field("Height (tiles)", "height", h, true);
  return [el("div", { className: "twocol" }, [wl, hl]), wi, hi];
}
function formDialog(title, children, buttonText, onSubmit) {
  const error = el("div", { className: "form-error", role: "alert" });
  const cancel = el("button", { type: "button", text: tr("Cancel") });
  cancel.addEventListener("click", closeModal);
  const submit = el("button", {
    className: "primary",
    type: "submit",
    text: tr(buttonText),
  });
  const form = el("form", { className: "form", novalidate: "" }, [
    ...children,
    error,
    el("div", { className: "actions" }, [cancel, submit]),
  ]);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    error.textContent = "";
    onSubmit(error);
  });
  modal(title, form);
}
function newMap() {
  const [label, name] = field("Name", "project-name", tr("New field"));
  const [sizes, w, h] = sizeFields(24, 18);
  const terrain = el("select", { id: "terrain-start" }, [
    el("option", { value: 0, text: tr("Transparent") }),
    el("option", { value: 1, text: tr("Meadow"), selected: "" }),
    el("option", { value: 6, text: tr("Deep water") }),
  ]);
  const start = el("label", { for: "terrain-start" }, [
    document.createTextNode(tr("Starting terrain")),
    terrain,
  ]);
  formDialog("New map", [label, sizes, start], "Create map", (error) => {
    let next;
    try {
      next = blankMap(
        w.valueAsNumber,
        h.valueAsNumber,
        name.value,
        Number(terrain.value),
      );
    } catch {
      error.textContent = tr(
        "Enter a name of 1–64 characters and dimensions from 4 to 64 tiles.",
      );
      return;
    }
    if (!canReplace()) return;
    replaceMap(next);
    closeModal();
    notify(tr("Map created."));
  });
}
function rename() {
  const [label, input] = field("Name", "project-name", map.name);
  formDialog("Rename", [label], "Save name", (error) => {
    let name;
    try {
      name = normalizeName(input.value);
    } catch {
      error.textContent = tr("Enter a name of 1–64 characters.");
      return;
    }
    const before = cloneMap(map);
    map.name = name;
    history.commit(before, map);
    render();
    closeModal();
    notify(tr("Name updated."));
  });
}
function resize() {
  const [sizes, w, h] = sizeFields(map.width, map.height);
  formDialog(
    "Resize map",
    [
      el("p", {
        text: tr(
          "Existing tiles stay anchored at the top-left. Empty cells fill expanded areas.",
        ),
      }),
      sizes,
    ],
    "Resize",
    (error) => {
      const width = w.valueAsNumber,
        height = h.valueAsNumber;
      if (!validDimension(width) || !validDimension(height)) {
        error.textContent = tr("Dimensions must be integers from 4 to 64.");
        return;
      }
      const removed = croppedCount(map, width, height);
      if (
        removed &&
        !window.confirm(
          tr("This resize will remove {n} nonempty layer cells. Continue?", {
            n: removed,
          }),
        )
      )
        return;
      const before = map;
      map = resizeMap(map, width, height);
      history.commit(before, map);
      fitMode = true;
      render(true);
      closeModal();
      notify(tr("Map resized."));
    },
  );
}
async function openFile(file) {
  if (!file) return;
  const run = ++importRun;
  if (file.size > LIMITS.bytes) {
    notify(
      tr(
        "Invalid map or unsupported format. Expected TileForge JSON v1, up to 256 KiB.",
      ),
      true,
    );
    return;
  }
  let text;
  try {
    text = await file.text();
  } catch {
    notify(tr("Could not read the file."), true);
    return;
  }
  if (run !== importRun) return;
  let next;
  try {
    next = parseMap(text);
  } catch {
    notify(
      tr(
        "Invalid map or unsupported format. Expected TileForge JSON v1, up to 256 KiB.",
      ),
      true,
    );
    return;
  }
  if (!canReplace()) return;
  replaceMap(next);
  notify(tr("JSON opened."));
}
function fileName(ext, name = map.name) {
  const safe = [
    ...name
      .toLowerCase()
      .replace(/[^\p{L}\p{N}_-]+/gu, "-")
      .replace(/^-+|-+$/g, ""),
  ]
    .slice(0, 48)
    .join("");
  return "tileforge-" + (safe || "map") + "." + ext;
}
function download(blob, name) {
  const url = URL.createObjectURL(blob);
  urls.add(url);
  const link = el("a", { href: url, download: name });
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    urls.delete(url);
  }, 30000);
}
function exportJson() {
  finishStroke(false);
  download(
    new Blob([serializeMap(map)], { type: "application/json" }),
    fileName("json"),
  );
  checkpoint = cloneMap(map);
  updateChrome();
  closeModal();
  notify(tr("JSON download requested."));
}
function exportPng(useAtlas = false) {
  finishStroke(false);
  const target = useAtlas ? atlas : document.createElement("canvas"),
    name = useAtlas ? "tileforge-field-v1-atlas.png" : fileName("png");
  if (!useAtlas) mapCanvas(target, map);
  target.toBlob((blob) => {
    if (!blob) {
      notify(tr("Image export failed."), true);
      return;
    }
    download(blob, name);
    closeModal();
    notify(
      tr(useAtlas ? "Atlas download requested." : "PNG download requested."),
    );
  }, "image/png");
}
function exportDialog() {
  const list = el("div");
  function row(title, desc, label, handler) {
    const button = el("button", {
      type: "button",
      text: tr(label),
      className: "secondary",
    });
    button.addEventListener("click", handler);
    list.append(
      el("div", { className: "export-row" }, [
        el("div", {}, [
          el("b", { text: tr(title) }),
          el("p", { text: tr(desc) }),
        ]),
        button,
      ]),
    );
  }
  row(
    "Editable JSON",
    "Keep the full map, both layers, and visibility. Reopen in TileForge.",
    "Download JSON",
    exportJson,
  );
  row(
    "Flattened PNG",
    "Image of visible layers at 16 px/tile. No grid or cursor.",
    "Download PNG",
    () => exportPng(),
  );
  if (!map.layers.some((layer) => layer.visible))
    list.append(
      el("p", {
        text: tr("Map image is transparent when no layers are visible."),
      }),
    );
  row(
    "Tileset atlas",
    "All 20 original tiles, row-major IDs, 5 columns × 4 rows.",
    "Download atlas",
    () => exportPng(true),
  );
  modal("Export map", list);
}
function help() {
  const body = el("div");
  for (const [title, desc] of [
    [
      "Paint and erase",
      "Choose Terrain or Details, select a tile, then drag or tap on the board. The eraser affects only the active layer.",
    ],
    [
      "Fill and sample",
      "Fill replaces the contiguous four-neighbor region on the active layer. Sample picks a tile on that layer.",
    ],
    [
      "Move around",
      "Navigate lets you pan with a mouse or scroll with touch. Fit shows the full map. Arrow keys move the cursor; Space applies the selected tool.",
    ],
    [
      "Keep your work",
      "Nothing is uploaded or autosaved. JSON is the editable format. The flattened PNG shows only visible layers; atlas PNG includes all original tiles. Up to 64 × 64 tiles.",
    ],
  ])
    body.append(el("h3", { text: tr(title) }), el("p", { text: tr(desc) }));
  body.append(el("p", { text: tr("Undo restores up to 60 actions.") }));
  modal("Map guide", body);
}

initControls();
updateLabels();
render(true);
for (const button of document.querySelectorAll("[data-tool]"))
  button.addEventListener("click", () => setTool(button.dataset.tool));
$("undo").addEventListener("click", undo);
$("redo").addEventListener("click", redo);
$("grid").addEventListener("click", () => {
  grid = !grid;
  updateChrome();
});
$("zoom-in").addEventListener("click", () => zoom(1));
$("zoom-out").addEventListener("click", () => zoom(-1));
$("fit").addEventListener("click", () => {
  fitMode = true;
  layout(true);
});
$("new").addEventListener("click", newMap);
$("resize").addEventListener("click", resize);
$("rename").addEventListener("click", rename);
$("demo").addEventListener("click", () => {
  if (canReplace()) {
    replaceMap(demoMap(lang));
    notify(tr("Example loaded."));
  }
});
$("open").addEventListener("click", () => $("file").click());
$("file").addEventListener("change", () => {
  const file = $("file").files[0];
  $("file").value = "";
  void openFile(file);
});
$("export").addEventListener("click", exportDialog);
$("atlas").addEventListener("click", () => exportPng(true));
$("help").addEventListener("click", help);
$("palette-jump").addEventListener("click", () => {
  const button = tileEls.get(tiles[active]);
  button.scrollIntoView({ block: "center" });
  button.focus({ preventScroll: true });
});
$("map-jump").addEventListener("click", () => {
  board.scrollIntoView({ block: "center" });
  board.focus({ preventScroll: true });
});
$("close").addEventListener("click", closeModal);
$("language").addEventListener("click", () => {
  lang = lang === "en" ? "ru" : "en";
  updateLabels();
});
window.addEventListener("beforeunload", (event) => {
  if (!sameMap(map, checkpoint)) {
    event.preventDefault();
    event.returnValue = "";
  }
});
window.addEventListener("pagehide", () => {
  for (const url of urls) URL.revokeObjectURL(url);
  urls.clear();
});
const observer = new ResizeObserver(() => {
  if (fitMode) layout();
});
observer.observe(viewport);
