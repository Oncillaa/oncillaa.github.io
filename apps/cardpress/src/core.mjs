/** All page and card dimensions are millimetres. Portrait sheets only. */
export const PAPERS = Object.freeze({ A4: [210, 297], Letter: [215.9, 279.4] });
export const STOCKS = Object.freeze({
  pocket: [85, 55],
  classic: [89, 64],
  index: [127, 76.2],
  square: [78, 78],
});
export const LIMITS = Object.freeze({
  cards: 180,
  bytes: 524288,
  title: 72,
  front: 150,
  back: 500,
  tag: 32,
});
export const DEFAULT = Object.freeze({
  paper: "A4",
  stock: "pocket",
  margin: 10,
  gutter: 3,
  flip: "long",
  marks: true,
  numbers: true,
});
const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
const ALLOWED = new Set(["version", "title", "cards", "layout"]);
const SETTING_KEYS = new Set(Object.keys(DEFAULT));
const CARD_KEYS = new Set(["id", "front", "back", "tag"]);
const descriptor = (value) =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
function shape(object, allowed) {
  return descriptor(object) && Object.keys(object).every((k) => allowed.has(k));
}
export function checkedText(value, key, required = false) {
  if (typeof value !== "string") throw Error("fields");
  const text = value.replace(/\r\n?/g, "\n").trim().normalize("NFC");
  if (text.length > LIMITS[key]) throw Error("length-" + key);
  // Print simple plain text only. Keep tabs/newlines on editable card sides.
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text))
    throw Error("control");
  if (/^(title|tag)$/.test(key) && /[\t\n]/.test(text)) throw Error("fields");
  if (required && !text) throw Error("required");
  return text;
}
export function checkLayout(value) {
  if (!shape(value, SETTING_KEYS)) throw Error("layout");
  const s = { ...DEFAULT, ...value };
  if (
    typeof s.paper !== "string" ||
    typeof s.stock !== "string" ||
    !has(PAPERS, s.paper) ||
    !has(STOCKS, s.stock) ||
    !["long", "short"].includes(s.flip)
  )
    throw Error("layout");
  if (
    !Number.isInteger(s.margin) ||
    s.margin < 5 ||
    s.margin > 22 ||
    !Number.isInteger(s.gutter) ||
    s.gutter < 0 ||
    s.gutter > 8 ||
    typeof s.marks !== "boolean" ||
    typeof s.numbers !== "boolean"
  )
    throw Error("layout");
  return s;
}
export function geometry(layout) {
  const s = checkLayout(layout),
    [width, height] = PAPERS[s.paper],
    [cw, ch] = STOCKS[s.stock];
  const cols = Math.floor(
    (width - 2 * s.margin + s.gutter + 1e-8) / (cw + s.gutter),
  );
  const rows = Math.floor(
    (height - 2 * s.margin + s.gutter + 1e-8) / (ch + s.gutter),
  );
  if (cols < 1 || rows < 1) throw Error("layout");
  const gridWidth = cols * cw + (cols - 1) * s.gutter,
    gridHeight = rows * ch + (rows - 1) * s.gutter;
  return {
    width,
    height,
    cw,
    ch,
    cols,
    rows,
    per: cols * rows,
    gutter: s.gutter,
    x0: (width - gridWidth) / 2,
    y0: (height - gridHeight) / 2,
  };
}
export function position(g, slot, side, flip) {
  if (
    !Number.isInteger(slot) ||
    slot < 0 ||
    slot >= g.per ||
    !["front", "back"].includes(side) ||
    !["long", "short"].includes(flip)
  )
    throw Error("slot");
  let row = Math.floor(slot / g.cols),
    col = slot % g.cols;
  if (side === "back" && flip === "long") col = g.cols - 1 - col;
  if (side === "back" && flip === "short") row = g.rows - 1 - row;
  return {
    row,
    col,
    x: g.x0 + col * (g.cw + g.gutter),
    y: g.y0 + row * (g.ch + g.gutter),
  };
}
export function cardId(cards) {
  const used = new Set(cards.map((c) => c.id));
  let n = 1;
  while (used.has("c" + n)) n++;
  return "c" + n;
}
export function safeCard(card) {
  if (
    !shape(card, CARD_KEYS) ||
    typeof card.id !== "string" ||
    !/^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(card.id)
  )
    throw Error("id");
  return {
    id: card.id,
    front: checkedText(card.front, "front", true),
    back: checkedText(card.back, "back", true),
    tag: checkedText(card.tag ?? "", "tag"),
  };
}
export function checkDeck(input) {
  if (
    !shape(input, ALLOWED) ||
    input.version !== 1 ||
    !Array.isArray(input.cards)
  )
    throw Error("schema");
  if (!input.cards.length || input.cards.length > LIMITS.cards)
    throw Error("count");
  const deck = {
    version: 1,
    title: checkedText(input.title, "title", true),
    layout: checkLayout(input.layout),
    cards: input.cards.map(safeCard),
  };
  if (new Set(deck.cards.map((c) => c.id)).size !== deck.cards.length)
    throw Error("duplicate");
  return deck;
}
export function parseJSON(text) {
  checkSize(text);
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    throw Error("json");
  }
  return checkDeck(value);
}
function checkSize(text) {
  if (
    typeof text !== "string" ||
    text.length > LIMITS.bytes ||
    new TextEncoder().encode(text).length > LIMITS.bytes
  )
    throw Error("size");
}
function quoteCell(s) {
  return /[\t"\r\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
}
export function exportTSV(input, { spreadsheetSafe = false } = {}) {
  const deck = checkDeck(input);
  const protect = (cell) =>
    spreadsheetSafe && /^[=+@-]/.test(cell.trimStart()) ? "'" + cell : cell;
  return (
    [
      "front\tback\ttag",
      ...deck.cards.map((c) =>
        [c.front, c.back, c.tag].map(protect).map(quoteCell).join("\t"),
      ),
    ].join("\r\n") + "\r\n"
  );
}
/** Bounded, strict tabular parser; can round-trip tabs, line breaks and quotes. */
export function parseTSV(text) {
  checkSize(text);
  text = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const rows = [];
  let row = [],
    cell = "",
    quoted = false,
    after = false;
  const pushCell = () => {
    row.push(cell);
    cell = "";
    after = false;
    if (row.length > 3) throw Error("columns");
  };
  const pushRow = () => {
    pushCell();
    if (row.some((s) => s.trim())) rows.push(row);
    row = [];
    if (rows.length > LIMITS.cards + 1) throw Error("count");
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
        after = true;
      } else cell += c;
    } else if (c === "\t") pushCell();
    else if (c === "\n") pushRow();
    else if (c === '"' && !cell && !after) quoted = true;
    else if (after || c === '"') throw Error("quote");
    else cell += c;
    if (cell.length > LIMITS.back + 4) throw Error("length-back");
  }
  if (quoted) throw Error("quote");
  if (row.length || cell || after) pushRow();
  if (rows.length) {
    const header = rows[0].map((s) => s.trim().toLowerCase());
    if (
      (header.length === 2 || header.length === 3) &&
      header[0] === "front" &&
      header[1] === "back" &&
      (header.length === 2 || header[2] === "tag")
    )
      rows.shift();
  }
  if (!rows.length || rows.length > LIMITS.cards) throw Error("count");
  return rows.map((r, i) => {
    if (r.length < 2 || r.length > 3) throw Error("columns");
    return safeCard({
      id: "c" + (i + 1),
      front: r[0],
      back: r[1],
      tag: r[2] || "",
    });
  });
}
export function pageCount(deck) {
  const g = geometry(deck.layout);
  return Math.ceil(deck.cards.length / g.per);
}
export function slots(deck, sheet, side) {
  const g = geometry(deck.layout);
  if (
    !Number.isInteger(sheet) ||
    sheet < 0 ||
    sheet >= Math.ceil(deck.cards.length / g.per)
  )
    throw Error("sheet");
  return deck.cards
    .slice(sheet * g.per, (sheet + 1) * g.per)
    .map((card, i) => ({
      card,
      index: sheet * g.per + i,
      ...position(g, i, side, deck.layout.flip),
    }));
}
export function reorder(cards, index, shift) {
  if (
    !Number.isInteger(index) ||
    index < 0 ||
    index >= cards.length ||
    ![-1, 1].includes(shift)
  )
    throw Error("index");
  const copy = [...cards],
    to = index + shift;
  if (to < 0 || to >= cards.length) return copy;
  [copy[to], copy[index]] = [copy[index], copy[to]];
  return copy;
}
