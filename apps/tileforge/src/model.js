export const TILE_SIZE = 16;
export const TILE_COUNT = 20;
export const TILESET = "tileforge-field-v1";
export const LIMITS = Object.freeze({
  min: 4,
  max: 64,
  bytes: 256 * 1024,
  name: 64,
  history: 60,
});

function reject() {
  throw new Error("INVALID_PROJECT");
}
const object = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const keys = (value, names) =>
  object(value) &&
  Object.keys(value).length === names.length &&
  names.every((key) => Object.hasOwn(value, key));
export function validDimension(value) {
  return Number.isInteger(value) && value >= LIMITS.min && value <= LIMITS.max;
}
export function validTile(value) {
  return Number.isInteger(value) && value >= 0 && value < TILE_COUNT;
}
export function validLayer(value) {
  return value === 0 || value === 1;
}
export function normalizeName(value) {
  if (
    typeof value !== "string" ||
    /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value)
  )
    reject();
  const normalized = value.trim();
  if (!normalized || [...normalized].length > LIMITS.name) reject();
  return normalized;
}
export function blankMap(
  width = 24,
  height = 18,
  name = "Untitled field",
  terrain = 0,
) {
  if (!validDimension(width) || !validDimension(height) || !validTile(terrain))
    reject();
  return {
    format: "tileforge",
    version: 1,
    name: normalizeName(name),
    tileset: TILESET,
    tileSize: TILE_SIZE,
    width,
    height,
    layers: [
      {
        id: "terrain",
        visible: true,
        cells: Array(width * height).fill(terrain),
      },
      { id: "details", visible: true, cells: Array(width * height).fill(0) },
    ],
  };
}
export function validateMap(value) {
  if (
    !keys(value, [
      "format",
      "version",
      "name",
      "tileset",
      "tileSize",
      "width",
      "height",
      "layers",
    ]) ||
    value.format !== "tileforge" ||
    value.version !== 1 ||
    value.tileset !== TILESET ||
    value.tileSize !== TILE_SIZE ||
    !validDimension(value.width) ||
    !validDimension(value.height) ||
    !Array.isArray(value.layers) ||
    value.layers.length !== 2
  )
    reject();
  const next = blankMap(value.width, value.height, value.name);
  for (let i = 0; i < 2; i++) {
    const layer = value.layers[i];
    if (
      !keys(layer, ["id", "visible", "cells"]) ||
      layer.id !== next.layers[i].id ||
      typeof layer.visible !== "boolean" ||
      !Array.isArray(layer.cells) ||
      layer.cells.length !== value.width * value.height
    )
      reject();
    for (let c = 0; c < layer.cells.length; c++)
      if (!validTile(layer.cells[c])) reject();
    next.layers[i] = {
      id: layer.id,
      visible: layer.visible,
      cells: layer.cells.slice(),
    };
  }
  return next;
}
export function parseMap(text) {
  if (
    typeof text !== "string" ||
    text.length > LIMITS.bytes ||
    new TextEncoder().encode(text).length > LIMITS.bytes
  )
    reject();
  let raw;
  try {
    raw = JSON.parse(text.replace(/^\ufeff/, ""));
  } catch {
    reject();
  }
  return validateMap(raw);
}
export function cloneMap(value) {
  return {
    ...value,
    layers: value.layers.map((layer) => ({
      ...layer,
      cells: layer.cells.slice(),
    })),
  };
}
export function serializeMap(value) {
  return JSON.stringify(validateMap(value), null, 2) + "\n";
}
export function inside(map, x, y) {
  return (
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x >= 0 &&
    y >= 0 &&
    x < map.width &&
    y < map.height
  );
}
export function cellAt(map, layer, x, y) {
  if (!validLayer(layer) || !inside(map, x, y)) return 0;
  return map.layers[layer].cells[y * map.width + x];
}
export function paintCell(map, layer, x, y, tile) {
  if (!validLayer(layer) || !inside(map, x, y) || !validTile(tile))
    return false;
  const cells = map.layers[layer].cells,
    index = y * map.width + x;
  if (cells[index] === tile) return false;
  cells[index] = tile;
  return true;
}
export function stroke(map, layer, x0, y0, x1, y1, tile) {
  // Both endpoints must be valid; callers clip/ignore positions outside the board.
  if (
    !inside(map, x0, y0) ||
    !inside(map, x1, y1) ||
    !validTile(tile) ||
    !validLayer(layer)
  )
    return 0;
  let changed = 0;
  const dx = Math.abs(x1 - x0),
    dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1,
    sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    if (paintCell(map, layer, x0, y0, tile)) changed++;
    if (x0 === x1 && y0 === y1) return changed;
    const doubled = 2 * err;
    if (doubled >= dy) {
      err += dy;
      x0 += sx;
    }
    if (doubled <= dx) {
      err += dx;
      y0 += sy;
    }
  }
}
export function flood(map, layer, x, y, tile) {
  if (!validLayer(layer) || !inside(map, x, y) || !validTile(tile)) return 0;
  const cells = map.layers[layer].cells,
    start = y * map.width + x,
    old = cells[start];
  if (old === tile) return 0;
  // Mark on enqueue; a cell can enter the queue only once.
  const queue = [start];
  cells[start] = tile;
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head],
      cx = i % map.width,
      cy = Math.floor(i / map.width);
    for (const [nx, ny] of [
      [cx - 1, cy],
      [cx + 1, cy],
      [cx, cy - 1],
      [cx, cy + 1],
    ]) {
      if (!inside(map, nx, ny)) continue;
      const n = ny * map.width + nx;
      if (cells[n] === old) {
        cells[n] = tile;
        queue.push(n);
      }
    }
  }
  return queue.length;
}
export function resizeMap(map, width, height) {
  if (!validDimension(width) || !validDimension(height)) reject();
  const next = blankMap(width, height, map.name);
  for (let i = 0; i < 2; i++) {
    next.layers[i].visible = map.layers[i].visible;
    for (let y = 0; y < Math.min(map.height, height); y++) {
      for (let x = 0; x < Math.min(map.width, width); x++)
        next.layers[i].cells[y * width + x] = cellAt(map, i, x, y);
    }
  }
  return next;
}
export function croppedCount(map, width, height) {
  if (!validDimension(width) || !validDimension(height)) reject();
  let count = 0;
  for (let layer = 0; layer < 2; layer++)
    for (let y = 0; y < map.height; y++)
      for (let x = 0; x < map.width; x++) {
        if ((x >= width || y >= height) && cellAt(map, layer, x, y)) count++;
      }
  return count;
}
export function sameMap(a, b) {
  return (
    a.name === b.name &&
    a.width === b.width &&
    a.height === b.height &&
    a.layers.every(
      (layer, i) =>
        layer.visible === b.layers[i].visible &&
        layer.cells.every((cell, j) => cell === b.layers[i].cells[j]),
    )
  );
}
export function filledCount(map, layer) {
  return map.layers[layer].cells.reduce(
    (count, tile) => count + (tile === 0 ? 0 : 1),
    0,
  );
}
export class History {
  #past = [];
  #future = [];
  get canUndo() {
    return this.#past.length > 0;
  }
  get canRedo() {
    return this.#future.length > 0;
  }
  get size() {
    return this.#past.length;
  }
  clear() {
    this.#past = [];
    this.#future = [];
  }
  commit(before, after) {
    if (sameMap(before, after)) return false;
    this.#past.push(cloneMap(before));
    if (this.#past.length > LIMITS.history) this.#past.shift();
    this.#future = [];
    return true;
  }
  undo(current) {
    if (!this.canUndo) return current;
    this.#future.push(cloneMap(current));
    return this.#past.pop();
  }
  redo(current) {
    if (!this.canRedo) return current;
    this.#past.push(cloneMap(current));
    return this.#future.pop();
  }
}
