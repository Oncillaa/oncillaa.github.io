import { checkDeck, geometry, pageCount, slots } from "./core.mjs";
import { WORDS } from "./locale.mjs";
export const START_SIZES = Object.freeze({
  front: [17, 15.5, 14, 12.5],
  back: [13, 12, 11, 10.5],
});
export const escapeHTML = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const mm = (value) => Number(value.toFixed(5)) + "mm";
const pad = (n) => String(n).padStart(2, "0");
export const PAPER_CSS = `
.press-page,.press-page *,.press-card,.press-card *{box-sizing:border-box}
.press-page{position:relative;display:block;margin:0;padding:0;overflow:hidden;background:#fff;color:#172222;font-family:Arial,Helvetica,sans-serif}
.press-card{position:absolute;display:flex;flex-direction:column;justify-content:space-between;margin:0;padding:4.2mm 4.8mm 4.6mm;color:#172222;background:none;border:0;text-align:start;overflow:hidden;color-scheme:light;font-family:Arial,Helvetica,sans-serif;font-style:normal;line-height:1.2}
.press-card.marked{outline:.16mm dashed #8a9390;outline-offset:-.16mm}
.press-folio,.press-tail{display:flex;align-items:center;justify-content:space-between;gap:2mm;flex:none;min-width:0;font:600 8pt/1.1 Arial,Helvetica,sans-serif;color:#3c4744;letter-spacing:.02em;overflow-wrap:anywhere}
.press-folio{padding-bottom:2.1mm;border-bottom:.22mm solid #4d6962}
.press-folio span:first-child{max-width:80%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.press-folio span:last-child{flex:none}
.press-textbox{position:relative;min-height:0;flex:1;display:flex;align-items:center;overflow:hidden}
.press-text{display:block;width:100%;margin:0;padding:0;line-height:1.2;font-family:Arial,Helvetica,sans-serif;overflow-wrap:anywhere;white-space:pre-wrap;tab-size:3;text-wrap:pretty}
.press-text.front{font-weight:650;letter-spacing:-.025em}
.press-text.back{font-weight:400;line-height:1.26}
.press-textbox.over{align-items:flex-start}
.press-tail{padding-top:1.7mm;border-top:.14mm solid #b6beba;font-size:7.5pt;letter-spacing:.055em;text-transform:uppercase}
`;
export function makeCard(slot, side, deck, lang, fontMap, options = {}) {
  const { card, index, x, y } = slot,
    w = WORDS[lang],
    g = options.geometry ?? geometry(deck.layout);
  const key = card.id + ":" + side,
    fit = fontMap?.get(key),
    allowed = START_SIZES[side];
  const pt = allowed.includes(fit?.pt) ? fit.pt : allowed[0];
  const attrs = options.buttons
    ? ` role="button" tabindex="0" data-pick="${escapeHTML(card.id)}" aria-label="${escapeHTML(w.counter + " " + (index + 1) + ": " + card.front)}" aria-pressed="${options.current === card.id}"`
    : "";
  const empty = !card[side].trim();
  return `<div class="press-card${deck.layout.marks ? " marked" : ""}"${attrs} style="left:${mm(x)};top:${mm(y)};width:${mm(g.cw)};height:${mm(g.ch)}"><div class="press-folio"><span>${escapeHTML(card.tag || w.dead)}</span><span>${deck.layout.numbers ? "Nº " + pad(index + 1) : ""}</span></div><div class="press-textbox${fit?.over ? " over" : ""}"><p class="press-text ${side}" dir="auto" style="font-size:${pt}pt">${escapeHTML(empty ? "·" : card[side])}</p></div><div class="press-tail"><span>${escapeHTML(side === "front" ? w.front : w.back)}</span><span>CP / 01</span></div></div>`;
}
export function makePage(deck, n, side, lang, fontMap, options = {}) {
  const g = geometry(deck.layout);
  return `<section class="press-page" aria-label="${escapeHTML(WORDS[lang].page + " " + (n + 1) + " · " + WORDS[lang][side])}" style="width:${mm(g.width)};height:${mm(g.height)}">${slots(
    deck,
    n,
    side,
  )
    .map((slot) =>
      makeCard(slot, side, deck, lang, fontMap, { ...options, geometry: g }),
    )
    .join("")}</section>`;
}
export function allPages(deck, lang, fits) {
  return Array.from(
    { length: pageCount(deck) },
    (_, i) =>
      makePage(deck, i, "front", lang, fits) +
      makePage(deck, i, "back", lang, fits),
  ).join("");
}
export function pressRules(layout) {
  const { width, height } = geometry(layout);
  return `@page{size:${mm(width)} ${mm(height)};margin:0}@media print{.press-page{break-inside:avoid;break-after:page;page-break-inside:avoid;page-break-after:always} .press-page:last-child{break-after:auto;page-break-after:auto}}`;
}
export function printableHTML(input, lang, fits) {
  const deck = checkDeck(input);
  if (!["en", "ru"].includes(lang)) throw Error("language");
  const w = WORDS[lang],
    pages = allPages(deck, lang, fits);
  const csp =
    "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src 'none'; font-src 'none'; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'";
  // All user text is HTML-escaped. Only finite whitelisted colours/fonts/layout constants enter styles.
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${csp}"><title>${escapeHTML(deck.title)} · CardPress</title><style>body{margin:0;font:16px/1.5 Arial,sans-serif;background:#d9dedb;color:#162721}aside{max-width:60rem;margin:14px auto;padding:10px 20px}main{overflow:auto}.press-page{margin:12px auto;box-shadow:0 2px 12px #33483b22}${PAPER_CSS}${pressRules(deck.layout)}@media print{html,body,main{margin:0;padding:0;background:#fff;overflow:visible}aside{display:none}.press-page{margin:0;box-shadow:none}} </style></head><body><aside><b>${escapeHTML(deck.title)}</b> · ${escapeHTML(w.printHint)}<br>${escapeHTML(w.guideText)}</aside><main>${pages}</main></body></html>`;
}
