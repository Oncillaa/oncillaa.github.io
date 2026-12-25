import {
  DEFAULT,
  LIMITS,
  checkDeck,
  parseJSON,
  parseTSV,
  exportTSV,
  geometry,
  pageCount,
  cardId,
  reorder,
} from "./core.mjs";
import { WORDS, makeDemo } from "./locale.mjs";
import {
  PAPER_CSS,
  START_SIZES,
  allPages,
  escapeHTML as esc,
  makeCard,
  makePage,
  pressRules,
  printableHTML,
} from "./print.mjs";

const $ = (id) => document.getElementById(id);
const STORE = "oncilla.cardpress.deck.v1";
let lang = navigator.language.toLowerCase().startsWith("ru") ? "ru" : "en";
let state = "draft",
  deck,
  pristine = true;
try {
  const saved = localStorage.getItem(STORE);
  if (saved) {
    const wrapper = JSON.parse(saved);
    const parsed = parseJSON(JSON.stringify(wrapper.deck));
    if (["ru", "en"].includes(wrapper.lang)) lang = wrapper.lang;
    deck = parsed;
    state = "saved";
    pristine = false;
  }
} catch {
  /* A blocked or invalid local store never prevents starting. */
}
deck ??= makeDemo(lang);
let selected = deck.cards[0].id,
  n = 0,
  side = "front",
  panel = "proof";
let fits = new Map(),
  failures = [],
  cache = new Map(),
  timer = 0,
  toastTimer = 0;
const w = () => WORDS[lang];
const findCurrent = () =>
  deck.cards.find((c) => c.id === selected) ?? deck.cards[0];
function notify(text) {
  clearTimeout(toastTimer);
  $("toast").textContent = text;
  toastTimer = setTimeout(() => {
    $("toast").textContent = "";
  }, 3500);
}
function message(error) {
  const k = error?.message;
  if (k === "count") return w().countErr;
  if (k === "size") return w().limitFile;
  if (k?.startsWith("length-")) return w().length;
  return w()[k] || w().fields;
}
function markDirty() {
  state = "unsaved";
  pristine = false;
}
function showPanel(name) {
  panel = name;
  $("layout").dataset.panel = name;
  document
    .querySelectorAll("[data-panel][type=button]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.panel === name)),
    );
  if (name === "proof") requestAnimationFrame(scaleProof);
}
function localise() {
  document.documentElement.lang = lang;
  document.title = "CardPress · " + w().subtitle;
  document.querySelectorAll("[data-t]").forEach((el) => {
    el.textContent = w()[el.dataset.t] ?? el.dataset.t;
  });
  $("skip").textContent =
    lang === "ru" ? "К рабочей области" : "Skip to workspace";
  $("lang").textContent = w().lang;
  $("mobile-tabs").setAttribute(
    "aria-label",
    lang === "ru" ? "Разделы мастерской" : "Workspace panels",
  );
  $("prev").setAttribute("aria-label", w().prev);
  $("next").setAttribute("aria-label", w().next);
  document
    .querySelectorAll(".dialog-top [data-close]")
    .forEach((el) => el.setAttribute("aria-label", w().close));
  $("paste").placeholder = w().placeholder;
  for (const [id, lo, hi] of [
    ["margin", 5, 22],
    ["gutter", 0, 8],
  ]) {
    const select = $(id);
    select.replaceChildren();
    for (let i = lo; i <= hi; i++)
      select.add(new Option(i + " " + w().metric, String(i)));
  }
}
function fields() {
  const c = findCurrent();
  $("deck-title").value = deck.title;
  $("front").value = c.front;
  $("back").value = c.back;
  $("tag").value = c.tag;
  for (const id of ["paper", "stock", "margin", "gutter", "flip"])
    $(id).value = String(deck.layout[id]);
  for (const id of ["marks", "numbers"]) $(id).checked = deck.layout[id];
}
function header() {
  const pages = pageCount(deck);
  $("num-cards").textContent = String(deck.cards.length).padStart(2, "0");
  $("num-sheets").textContent = String(pages).padStart(2, "0");
  $("num-faces").textContent = String(pages * 2).padStart(2, "0");
  $("save-state").textContent = w()[state];
}
function list() {
  const i = deck.cards.findIndex((c) => c.id === selected);
  $("cardlist").innerHTML = deck.cards
    .map(
      (c, index) =>
        `<button class="carditem" type="button" data-id="${esc(c.id)}" aria-current="${c.id === selected}"><span class="cardnum">${String(index + 1).padStart(2, "0")}</span><span class="cardwords"><strong>${esc(c.front.trim() || w().empty)}</strong><small>${esc(c.tag.trim() || "—")}</small></span></button>`,
    )
    .join("");
  $("sel-num").textContent = String(i + 1).padStart(2, "0");
  $("up").disabled = i < 1;
  $("down").disabled = i === deck.cards.length - 1;
  $("clone").disabled = $("add").disabled = deck.cards.length >= LIMITS.cards;
  $("delete").disabled = deck.cards.length === 1;
}
function runChecks() {
  const g = geometry(deck.layout);
  const map = new Map(),
    bad = [],
    jobs = [];
  if (cache.size > 1200) cache.clear();
  const schedule = [];
  deck.cards.forEach((card, index) => {
    for (const which of ["front", "back"]) {
      const k = card.id + ":" + which;
      if (!card[which].trim()) {
        map.set(k, { pt: START_SIZES[which][0], empty: true });
        bad.push({ id: card.id, index, side: which, kind: "required" });
        continue;
      }
      const ck = JSON.stringify([
        lang,
        g.cw,
        g.ch,
        deck.layout.numbers,
        card.tag,
        which,
        card[which],
      ]);
      const saved = cache.get(ck);
      if (saved) {
        map.set(k, saved);
        if (saved.over)
          bad.push({ id: card.id, index, side: which, kind: "fit" });
        continue;
      }
      schedule.push({ card, index, side: which, ck, k });
    }
  });
  const box = $("measure");
  box.innerHTML = schedule
    .map((j) =>
      makeCard(
        { card: j.card, index: j.index, x: 0, y: 0 },
        j.side,
        deck,
        lang,
        null,
        { geometry: g },
      ),
    )
    .join("");
  const items = [...box.children];
  schedule.forEach((j, i) => {
    const node = items[i];
    jobs.push({
      ...j,
      area: node.querySelector(".press-textbox"),
      text: node.querySelector(".press-text"),
      stage: 0,
      done: false,
    });
  });
  for (let stage = 0; stage < 4; stage++) {
    // Batch font updates before reads. Unchanged cards are served by a strictly in-memory fit cache.
    for (const j of jobs)
      if (!j.done) j.text.style.fontSize = START_SIZES[j.side][stage] + "pt";
    for (const j of jobs) {
      if (j.done) continue;
      const over =
        j.text.getBoundingClientRect().height >
          j.area.getBoundingClientRect().height + 0.12 ||
        j.text.scrollWidth > j.area.clientWidth + 1;
      if (!over || stage === 3) {
        const result = { pt: START_SIZES[j.side][stage], over };
        cache.set(j.ck, result);
        map.set(j.k, result);
        j.done = true;
        if (over)
          bad.push({
            id: j.card.id,
            index: j.index,
            side: j.side,
            kind: "fit",
          });
      }
    }
  }
  box.replaceChildren();
  fits = map;
  failures = bad.sort((a, b) => a.index - b.index);
  if (!deck.title.trim()) failures.unshift({ kind: "titleRequired" });
}
function readout() {
  const report = $("report");
  report.replaceChildren();
  const label = document.createElement("p");
  label.className = "report-title" + (failures.length ? " bad" : "");
  label.textContent = failures.length ? "△ " + w().bad : "✓ " + w().good;
  report.append(label);
  if (!failures.length) {
    const p = document.createElement("p");
    p.className = "report-line";
    p.textContent = w().goodText;
    report.append(p);
  } else {
    for (const err of failures.slice(0, 4)) {
      const p = document.createElement("p");
      p.className = "report-line";
      p.textContent = w()[err.kind] + " ";
      if (err.id) {
        const b = document.createElement("button");
        b.type = "button";
        b.dataset.problem = err.id;
        b.textContent = "№ " + (err.index + 1) + " · " + w()[err.side];
        p.append(b);
      }
      report.append(p);
    }
    if (failures.length > 4) {
      const p = document.createElement("p");
      p.className = "report-line";
      p.textContent = "+ " + (failures.length - 4);
      report.append(p);
    }
  }
  document.body.classList.toggle("print-invalid", Boolean(failures.length));
  $("print-warning").textContent = w().warning;
}
function scaleProof() {
  const s = document.querySelector(".proofstage");
  if (!s.clientWidth) return;
  const g = geometry(deck.layout),
    mobile = matchMedia("(max-width:760px)").matches;
  const rawWidth = (g.width * 96) / 25.4,
    rawHeight = (g.height * 96) / 25.4;
  const maxH = mobile
    ? Math.max(300, Math.min(580, innerHeight * 0.66))
    : Math.max(430, Math.min(680, innerHeight * 0.69));
  const scale = Math.min(
    (s.clientWidth - (mobile ? 20 : 38)) / rawWidth,
    maxH / rawHeight,
  );
  const el = document.querySelector(".paper-scale");
  el.style.width = rawWidth * scale + "px";
  el.style.height = rawHeight * scale + "px";
  $("proof-view").style.transform = "scale(" + scale + ")";
}
function proof() {
  const g = geometry(deck.layout),
    pages = pageCount(deck);
  n = Math.max(0, Math.min(n, pages - 1));
  $("page-label").textContent = n + 1 + " / " + pages;
  $("prev").disabled = n === 0;
  $("next").disabled = n === pages - 1;
  $("side-front").setAttribute("aria-pressed", String(side === "front"));
  $("side-back").setAttribute("aria-pressed", String(side === "back"));
  $("proof-view").innerHTML = makePage(deck, n, side, lang, fits, {
    buttons: true,
    current: selected,
  });
  $("paper-caption").textContent =
    deck.layout.paper +
    "  /  " +
    g.width +
    " × " +
    g.height +
    " " +
    w().metric +
    "  /  " +
    g.cols +
    " × " +
    g.rows;
  scaleProof();
}
function update(forceFields = false) {
  if (timer) {
    cancelAnimationFrame(timer);
    timer = 0;
  }
  if (forceFields) fields();
  header();
  list();
  runChecks();
  proof();
  readout();
  $("paper-style").textContent = PAPER_CSS + pressRules(deck.layout);
  // A real Print command (or Ctrl/Cmd+P) builds the full document only when it is needed.
  $("printed").replaceChildren();
}
function later() {
  if (timer) cancelAnimationFrame(timer);
  timer = requestAnimationFrame(() => {
    timer = 0;
    update();
  });
}
function select(id, mobileEdit = false, focus = false) {
  if (!deck.cards.some((c) => c.id === id)) return;
  selected = id;
  n = Math.floor(
    deck.cards.findIndex((c) => c.id === selected) / geometry(deck.layout).per,
  );
  fields();
  list();
  proof();
  if (mobileEdit && matchMedia("(max-width:760px)").matches) showPanel("cards");
  if (focus) $("front").focus({ preventScroll: true });
}
function deckLoad(d, kind = "unsaved") {
  deck = d;
  selected = d.cards[0].id;
  n = 0;
  side = "front";
  pristine = false;
  state = kind;
  update(true);
}
function printPrep() {
  update();
  if (!failures.length) $("printed").innerHTML = allPages(deck, lang, fits);
  else $("printed").replaceChildren();
}
addEventListener("beforeprint", printPrep);
addEventListener("afterprint", () => {
  $("printed").replaceChildren();
});
$("print").addEventListener("click", () => {
  printPrep();
  if (failures.length) {
    showPanel("setup");
    notify(w().warning);
    return;
  }
  window.print();
});
$("cardlist").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-id]");
  if (b) select(b.dataset.id, true, true);
});
$("proof-view").addEventListener("click", (e) => {
  const b = e.target.closest("[data-pick]");
  if (b) select(b.dataset.pick, true, true);
});
$("proof-view").addEventListener("keydown", (e) => {
  const b = e.target.closest("[data-pick]");
  if (b && ["Enter", " "].includes(e.key)) {
    e.preventDefault();
    select(b.dataset.pick, true, true);
  }
});
$("report").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-problem]");
  if (b) select(b.dataset.problem, true, true);
});
for (const k of ["front", "back", "tag"])
  $(k).addEventListener("input", () => {
    findCurrent()[k] = $(k).value;
    markDirty();
    later();
  });
$("deck-title").addEventListener("input", () => {
  deck.title = $("deck-title").value;
  markDirty();
  later();
});
for (const key of [
  "paper",
  "stock",
  "margin",
  "gutter",
  "flip",
  "marks",
  "numbers",
]) {
  $(key).addEventListener("change", () => {
    deck.layout[key] = ["marks", "numbers"].includes(key)
      ? $(key).checked
      : ["margin", "gutter"].includes(key)
        ? Number($(key).value)
        : $(key).value;
    markDirty();
    n = Math.floor(
      deck.cards.findIndex((c) => c.id === selected) /
        geometry(deck.layout).per,
    );
    update();
  });
}
$("add").addEventListener("click", () => {
  if (deck.cards.length >= LIMITS.cards) return notify(w().limit);
  const c = {
    id: cardId(deck.cards),
    front: w().newFront,
    back: w().newBack,
    tag: "",
  };
  deck.cards.push(c);
  selected = c.id;
  markDirty();
  n = pageCount(deck) - 1;
  update(true);
  showPanel("cards");
  $("front").focus();
  $("front").select();
});
$("clone").addEventListener("click", () => {
  if (deck.cards.length >= LIMITS.cards) return notify(w().limit);
  const i = deck.cards.findIndex((c) => c.id === selected),
    c = { ...deck.cards[i], id: cardId(deck.cards) };
  deck.cards.splice(i + 1, 0, c);
  selected = c.id;
  markDirty();
  n = Math.floor((i + 1) / geometry(deck.layout).per);
  update(true);
  notify(w().copied);
});
for (const [id, d] of [
  ["up", -1],
  ["down", 1],
])
  $(id).addEventListener("click", () => {
    const i = deck.cards.findIndex((c) => c.id === selected);
    deck.cards = reorder(deck.cards, i, d);
    markDirty();
    n = Math.floor((i + d) / geometry(deck.layout).per);
    update(true);
  });
$("delete").addEventListener("click", () => {
  if (deck.cards.length === 1) return notify(w().only);
  if (!confirm(w().removeAsk)) return;
  const i = deck.cards.findIndex((c) => c.id === selected);
  deck.cards.splice(i, 1);
  selected = deck.cards[Math.min(i, deck.cards.length - 1)].id;
  markDirty();
  n = Math.floor(
    Math.min(i, deck.cards.length - 1) / geometry(deck.layout).per,
  );
  update(true);
  notify(w().removed);
});
$("prev").addEventListener("click", () => {
  n--;
  proof();
});
$("next").addEventListener("click", () => {
  n++;
  proof();
});
for (const k of ["front", "back"])
  $("side-" + k).addEventListener("click", () => {
    side = k;
    proof();
  });
$("lang").addEventListener("click", () => {
  lang = lang === "en" ? "ru" : "en";
  if (pristine) deck = makeDemo(lang);
  localise();
  update(true);
});
document
  .querySelectorAll(".mobile-tabs [data-panel]")
  .forEach((b) =>
    b.addEventListener("click", () => showPanel(b.dataset.panel)),
  );
$("save").addEventListener("click", () => {
  let content;
  try {
    content = JSON.stringify({ lang, deck: checkDeck(deck) });
  } catch {
    return notify(w().projectErr);
  }
  try {
    localStorage.setItem(STORE, content);
    state = "saved";
    header();
    notify(w().savedLocal);
  } catch {
    notify(w().nosave);
  }
});
$("forget").addEventListener("click", () => {
  if (!confirm(w().eraseAsk)) return;
  try {
    localStorage.removeItem(STORE);
    state = "draft";
    header();
    notify(w().erased);
  } catch {
    notify(w().nosave);
  }
});
$("reset").addEventListener("click", () => {
  if (!confirm(w().confirmReset)) return;
  deckLoad(makeDemo(lang), "draft");
  pristine = true;
  notify(w().restored);
});
function showDialog(id) {
  const d = $(id);
  if (!d.open) d.showModal();
}
function close(id) {
  if ($(id).open) $(id).close();
}
document
  .querySelectorAll("[data-close]")
  .forEach((b) => b.addEventListener("click", () => close(b.dataset.close)));
$("import").addEventListener("click", () => {
  $("import-error").textContent = "";
  $("paste").value = "";
  $("file").value = "";
  showDialog("import-dialog");
});
function importText(text, kind) {
  const d =
    kind === "json"
      ? parseJSON(text)
      : {
          version: 1,
          title: w().newTitle,
          layout: { ...DEFAULT },
          cards: parseTSV(text),
        };
  deckLoad(d);
  close("import-dialog");
  notify(w().imported);
}
$("apply-tsv").addEventListener("click", () => {
  try {
    importText($("paste").value, "tsv");
  } catch (e) {
    $("import-error").textContent = w().err + message(e);
  }
});
$("file").addEventListener("change", async () => {
  const f = $("file").files[0];
  if (!f) return;
  if (f.size > LIMITS.bytes) {
    $("import-error").textContent = w().limitFile;
    return;
  }
  const ext = f.name.split(".").pop().toLowerCase();
  if (!["json", "tsv", "txt"].includes(ext)) {
    $("import-error").textContent = w().skipping;
    return;
  }
  if (state === "unsaved" && !confirm(w().confirmImport)) return;
  try {
    let text;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(
        await f.arrayBuffer(),
      );
    } catch {
      throw Error("fileErr");
    }
    importText(text, ext === "json" ? "json" : "tsv");
  } catch (e) {
    $("import-error").textContent = w().err + message(e);
  }
});
function download(text, name, type) {
  const u = URL.createObjectURL(new Blob([text], { type })),
    a = document.createElement("a");
  a.href = u;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 15000);
}
$("export").addEventListener("click", () => showDialog("export-dialog"));
for (const k of ["html", "json", "tsv", "safetsv"])
  $(k).addEventListener("click", () => {
    if (k === "html") {
      update();
      if (failures.length) {
        close("export-dialog");
        showPanel("setup");
        notify(w().warning);
        return;
      }
    }
    let d;
    try {
      d = checkDeck(deck);
    } catch {
      notify(w().projectErr);
      return;
    }
    try {
      if (k === "html")
        download(
          printableHTML(d, lang, fits),
          "cardpress-print.html",
          "text/html;charset=utf-8",
        );
      else if (k === "tsv" || k === "safetsv")
        download(
          exportTSV(d, { spreadsheetSafe: k === "safetsv" }),
          k === "tsv" ? "cardpress-cards.tsv" : "cardpress-spreadsheet.tsv",
          "text/tab-separated-values;charset=utf-8",
        );
      else
        download(
          JSON.stringify(d, null, 2) + "\n",
          "cardpress.project.json",
          "application/json",
        );
      close("export-dialog");
      notify(w().produced);
    } catch (e) {
      notify(message(e));
    }
  });
if ("ResizeObserver" in window)
  new ResizeObserver(scaleProof).observe(document.querySelector(".proofstage"));
else addEventListener("resize", scaleProof);
localise();
$("paper-style").textContent = PAPER_CSS + pressRules(deck.layout);
update(true);
