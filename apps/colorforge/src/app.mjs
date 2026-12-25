import {
  ROLES,
  MAX_IMAGE_BYTES,
  parseHex,
  normalHex,
  formatHex,
  luminance,
  contrast,
  ratioLabel,
  grades,
  extractColors,
  bestPair,
  pairOptions,
  validatePalette,
  toCSS,
  parsePalette,
} from "./color.mjs";
import { inspectRaster, scaledSize } from "./raster.mjs";
import { drawRelay } from "./demo.mjs";
import { strings, err } from "./strings.mjs";
const $ = (id) => document.getElementById(id);
const mk = (tag, cls, txt) => {
  const a = document.createElement(tag);
  if (cls) a.className = cls;
  if (txt !== undefined) a.textContent = txt;
  return a;
};
const button = (cls, text, fn) => {
  const a = mk("button", cls, text);
  a.type = "button";
  a.onclick = fn;
  return a;
};
const title = (a, s) => {
  a.title = s;
  a.setAttribute("aria-label", s);
};
const label = (txt, field) => {
  const a = mk("label", "", txt);
  field.setAttribute("aria-label", txt);
  a.append(field);
  return a;
};
const clone = (x) => structuredClone(x);
let lang = navigator.language?.toLowerCase().startsWith("ru") ? "ru" : "en";
try {
  const v = localStorage.getItem("colorforge.lang");
  if (["en", "ru"].includes(v)) lang = v;
} catch {}
const L = (k) => strings[lang][k] ?? k;
const STORE = "oncilla.colorforge.library.v1";
let palette,
  source = null,
  probe = { x: 0, y: 0 },
  probeValue = null,
  slot = "ink",
  filter = "all",
  count = 6,
  mode = "balanced",
  dirty = false,
  tokenEdits = false,
  saveState = "ready",
  timer,
  dialogSubmit = null,
  nonce = 0;
const ctx = $("photo").getContext("2d", {
  willReadFrequently: true,
  colorSpace: "srgb",
});
let smallPixels;
function toast(message, bad = false) {
  clearTimeout(timer);
  const t = $("toast");
  t.hidden = false;
  t.className = "toast" + (bad ? " bad" : "");
  t.textContent = message;
  timer = setTimeout(() => (t.hidden = true), 4500);
}
function touch() {
  dirty = true;
  saveState = "unsaved";
}
function modal(name, body, fn = null, action = "apply") {
  $("dialog-title").textContent = name;
  $("dialog-body").replaceChildren(...body);
  $("dialog-error").textContent = "";
  $("confirm").hidden = !fn;
  $("confirm").textContent = L(action);
  dialogSubmit = fn;
  if (!$("dialog").open) $("dialog").showModal();
  setTimeout(() => {
    if ($("dialog").open)
      (
        $("dialog-body").querySelector("input,button,select,pre") ?? $("cancel")
      ).focus();
  }, 0);
}
$("cancel").onclick = () => $("dialog").close();
$("dialog-form").onsubmit = (e) => {
  e.preventDefault();
  try {
    const result = dialogSubmit?.();
    if (result !== false) $("dialog").close();
  } catch (e) {
    $("dialog-error").textContent = err(e, lang);
  }
};
$("dialog").onclose = () => {
  dialogSubmit = null;
};
function replaceIfNeeded(name, cb) {
  if (dirty) {
    modal(name, [mk("p", "", L("discard"))], cb, "replace");
  } else {
    if ($("dialog").open) $("dialog").close();
    cb();
  }
}
function setPair(key, hex) {
  palette[key] = normalHex(hex);
  touch();
  render();
}
function measure() {
  if (!source) return;
  const c = $("photo"),
    f = $("image-frame"),
    area = $("image-area");
  const scale = Math.min(
    area.clientWidth / c.width,
    area.clientHeight / c.height,
  );
  if (!scale) return;
  f.style.width = Math.max(1, c.width * scale) + "px";
  f.style.height = Math.max(1, c.height * scale) + "px";
}
function setProbe(x, y) {
  if (!source) return;
  const c = $("photo");
  probe = {
    x: Math.max(0, Math.min(c.width - 1, Math.round(x))),
    y: Math.max(0, Math.min(c.height - 1, Math.round(y))),
  };
  const [r, g, b, a] = ctx.getImageData(probe.x, probe.y, 1, 1).data;
  probeValue = a ? formatHex([r, g, b]) : null;
  $("cross").style.left = ((probe.x + 0.5) / c.width) * 100 + "%";
  $("cross").style.top = ((probe.y + 0.5) / c.height) * 100 + "%";
  $("pixel-color").style.background = probeValue ?? "transparent";
  $("pixel-code").textContent =
    (probeValue ?? "—") +
    (a > 0 && a < 255 ? " · α " + Math.round((a / 255) * 100) + "%" : "");
  title(
    $("pick-read"),
    L("pixelApply") +
      " · " +
      probe.x +
      ", " +
      probe.y +
      " · " +
      (probeValue ?? "Ø"),
  );
}
function applyProbe() {
  if (!source) return;
  if (!probeValue) {
    toast(L("noneProbe"), true);
    return;
  }
  setPair(slot, probeValue);
  toast(L("imageSampled") + " " + L(slot));
}
function scaledPixels(img) {
  const c = document.createElement("canvas"),
    s = scaledSize(img.width, img.height, 216);
  c.width = s.width;
  c.height = s.height;
  const g = c.getContext("2d", {
    willReadFrequently: true,
    colorSpace: "srgb",
  });
  g.drawImage(img, 0, 0, c.width, c.height);
  return g.getImageData(0, 0, c.width, c.height).data;
}
function stageImage(canvas, info) {
  const sampled = scaledPixels(canvas),
    swatches = extractColors(sampled, count, mode),
    pair = bestPair(swatches);
  const name =
    info.kind === "demo"
      ? L("sample")
      : info.caption
          .replace(/\.[^.]*$/, "")
          .replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/gu, " ")
          .trim()
          .slice(0, 56)
          .trim() || L("untitled");
  const d = validatePalette({
    format: "colorforge",
    version: 1,
    name,
    swatches,
    ...pair,
  });
  return () => {
    smallPixels = sampled;
    source = info;
    const c = $("photo");
    c.width = canvas.width;
    c.height = canvas.height;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(canvas, 0, 0);
    palette = d;
    dirty = false;
    tokenEdits = false;
    filter = "all";
    saveState = "ready";
    render();
    measure();
    setProbe(c.width * 0.55, c.height * 0.65);
  };
}
function loadDemo(initial = false) {
  nonce++;
  const c = document.createElement("canvas");
  drawRelay(c);
  const cb = stageImage(c, {
    kind: "demo",
    caption: "North Relay",
    width: c.width,
    height: c.height,
  });
  if (initial) cb();
  else
    replaceIfNeeded(L("demo"), () => {
      cb();
      toast(L("loadedDemo"));
    });
}
async function loadFile(f) {
  if (!f) return;
  const ticket = ++nonce;
  let bitmap;
  try {
    if (f.size > MAX_IMAGE_BYTES) throw Error("image-size");
    const buffer = await f.arrayBuffer(),
      info = inspectRaster(new Uint8Array(buffer));
    if (ticket !== nonce) return;
    try {
      bitmap = await createImageBitmap(new Blob([buffer], { type: info.mime }));
    } catch {
      throw Error("decode");
    }
    if (ticket !== nonce) return;
    if (
      bitmap.width > 8192 ||
      bitmap.height > 8192 ||
      bitmap.width * bitmap.height > 24_000_000
    )
      throw Error("image-dimensions");
    const stage = document.createElement("canvas"),
      size = scaledSize(bitmap.width, bitmap.height, 1024);
    stage.width = size.width;
    stage.height = size.height;
    stage
      .getContext("2d", { colorSpace: "srgb" })
      .drawImage(bitmap, 0, 0, size.width, size.height);
    const cb = stageImage(stage, {
      kind: "file",
      caption: f.name,
      width: bitmap.width,
      height: bitmap.height,
    });
    replaceIfNeeded(L("open"), () => {
      cb();
      toast(L("uploaded"));
    });
  } catch (e) {
    if (ticket === nonce) toast(err(e, lang), true);
  } finally {
    bitmap?.close();
  }
}
function readLibrary() {
  const raw = localStorage.getItem(STORE);
  if (!raw) return [];
  if (raw.length > 1024 * 1024) throw Error("storage");
  const list = JSON.parse(raw);
  if (!Array.isArray(list) || list.length > 12) throw Error("storage");
  return list.map(validatePalette);
}
function storedList() {
  try {
    return readLibrary();
  } catch {
    throw Error("storage");
  }
}
function store(d, replace = false) {
  let list = storedList(),
    idx = list.findIndex((p) => p.name.toLowerCase() === d.name.toLowerCase());
  if (idx !== -1 && !replace) {
    modal(
      L("saveCopy"),
      [mk("p", "", L("replaceSaved"))],
      () => store(d, true),
      "replace",
    );
    return false;
  }
  if (idx === -1 && list.length >= 12) {
    $("dialog-error").textContent = L("limit");
    return false;
  }
  if (idx === -1) list.push(d);
  else list[idx] = d;
  try {
    localStorage.setItem(STORE, JSON.stringify(list));
  } catch {
    throw Error("storage");
  }
  palette = validatePalette(d);
  dirty = false;
  saveState = "saved";
  toast(L("saved"));
  render();
  return true;
}
function save() {
  const n = mk("input");
  n.value = palette.name;
  n.required = true;
  n.maxLength = 56;
  modal(
    L("saveCopy"),
    [label(L("name"), n), mk("p", "", L("saveInfo"))],
    () => {
      const d = validatePalette({ ...palette, name: n.value.trim() });
      return store(d);
    },
    "save",
  );
}
function loadPalette(d) {
  nonce++;
  palette = validatePalette(d);
  source = null;
  smallPixels = null;
  const c = $("photo");
  c.width = c.height = 1;
  probeValue = null;
  filter = "all";
  dirty = false;
  tokenEdits = false;
  saveState = "ready";
  render();
  toast(L("backupOpened"));
}
function library() {
  let list;
  try {
    list = storedList();
  } catch {
    list = null;
  }
  const body = [mk("p", "", L("saveInfo"))];
  if (!list) body.push(mk("p", "error", L("noStorage")));
  else if (!list.length) body.push(mk("p", "", L("none")));
  for (const d of list ?? []) {
    const row = mk("div", "dialog-row"),
      load = button("btn small saved-name", d.name, () =>
        replaceIfNeeded(d.name, () => loadPalette(d)),
      ),
      drop = button("mini drop", L("remove"), () =>
        modal(
          L("remove") + ": " + d.name,
          [mk("p", "", L("deleteText"))],
          () => {
            const fresh = storedList();
            try {
              localStorage.setItem(
                STORE,
                JSON.stringify(fresh.filter((p) => p.name !== d.name)),
              );
            } catch {
              throw Error("storage");
            }
            library();
            return false;
          },
          "remove",
        ),
      );
    row.append(load, drop);
    body.push(row);
  }
  body.push(
    button("btn small", L("openJson"), () => $("json-file").click()),
    button("btn small", L("jsonExport"), () =>
      saveFile(
        "json",
        JSON.stringify(validatePalette(palette), null, 2) + "\n",
        "application/json",
      ),
    ),
  );
  modal(L("manage"), body);
}
function editToken(i) {
  const sw = palette.swatches[i],
    tok = mk("input");
  tok.value = sw.token;
  tok.maxLength = 24;
  tok.required = true;
  const group = mk("select");
  for (const role of ROLES) {
    const o = mk("option", "", L(role));
    o.value = role;
    group.append(o);
  }
  group.value = sw.role;
  modal(
    L("tone") + " · " + sw.hex,
    [
      label(L("token"), tok),
      label(L("role"), group),
      mk("p", "", L("tokenTip")),
    ],
    () => {
      const next = clone(palette);
      next.swatches[i].token = tok.value.trim();
      next.swatches[i].role = group.value;
      palette = validatePalette(next);
      touch();
      tokenEdits = true;
      render();
    },
  );
}
function saveFile(ext, data, type) {
  const slug =
    palette.name
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "colorforge";
  const blob = new Blob([data], { type }),
    url = URL.createObjectURL(blob),
    a = mk("a");
  a.href = url;
  a.download = slug + "." + ext;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function exportPanel() {
  const data = toCSS(palette),
    pre = mk("pre", "css-preview", data);
  pre.tabIndex = 0;
  const row = mk("div", "dialog-row");
  row.append(
    button("btn small", L("copy"), async () => {
      try {
        await navigator.clipboard.writeText(data);
        toast(L("copied"));
      } catch {
        toast(L("clipError"), true);
      }
    }),
    button("btn small", L("cssDownload"), () =>
      saveFile("css", data, "text/css"),
    ),
    button("btn small", L("jsonExport"), () =>
      saveFile(
        "json",
        JSON.stringify(validatePalette(palette), null, 2) + "\n",
        "application/json",
      ),
    ),
  );
  modal(L("css"), [mk("p", "", L("cssHint")), pre, row]);
}
function updateColors() {
  const p = palette;
  for (const k of ["ink", "paper"]) {
    $(k + "-hex").value = p[k];
    $(k + "-pick").value = p[k];
    $(k + "-active").setAttribute("aria-pressed", String(k === slot));
    $(k + "-active").classList.toggle("active", k === slot);
    title($(k + "-active"), L(k) + " · " + L("slotHint"));
    title($(k + "-hex"), L(k + "Hex"));
    title($(k + "-pick"), L(k + "Color"));
  }
  $("specimen").style.background = p.paper;
  $("specimen").style.color = p.ink;
  const ratio = contrast(p.ink, p.paper),
    g = grades(ratio);
  $("ratio").textContent = ratioLabel(ratio);
  title($("ratio"), ratio.toFixed(5) + ":1 · " + L("rounding"));
  const items = [
    ["AA", L("normal"), g.aa],
    ["AA", L("large"), g.aaLarge],
    ["AAA", L("normal"), g.aaa],
    ["AAA", L("large"), g.aaaLarge],
  ];
  $("grades").replaceChildren(
    ...items.map(([v, n, ok]) => {
      const el = mk(
        "span",
        "grade" + (ok ? "" : " off"),
        (ok ? "✓ " : "× ") + v + " " + n,
      );
      title(el, v + " " + n + ": " + L(ok ? "passed" : "failed"));
      return el;
    }),
  );
  $("grades").title = L("rounding");
  const proposals = pairOptions(p.swatches);
  $("pair-options").replaceChildren(
    ...proposals.map((v) => {
      const b = button("pair-option", "", () => {
        Object.assign(palette, { ink: v.ink, paper: v.paper });
        touch();
        render();
      });
      const mini = mk("i", "pair-example", "Aa");
      mini.style.color = v.ink;
      mini.style.background = v.paper;
      const codes = mk("span", "pair-codes", v.ink + " / " + v.paper);
      b.append(mini, codes, mk("b", "", ratioLabel(v.ratio)));
      title(b, L("applyPair") + ": " + v.ink + " / " + v.paper);
      return b;
    }),
  );
}
function render() {
  document.documentElement.lang = lang;
  for (const s of document.querySelectorAll("[data-i]"))
    s.textContent = L(s.dataset.i);
  $("lang").textContent = lang === "en" ? "RU" : "EN";
  title($("lang"), L("locale"));
  title($("swap"), L("swap"));
  title($("rename"), L("rename"));
  title($("photo"), L("sampleLabel"));
  $("import-image").title = L("sizeHint");
  $("mode").value = mode;
  $("mode").disabled = !source;
  title($("mode"), L("mode"));
  $("count").value = String(count);
  $("count").disabled = !source;
  $("pick-read").hidden = !source;
  $("no-image").hidden = !!source;
  $("image-frame").hidden = !source;
  $("image-tag").hidden = !source;
  $("source-name").textContent = source
    ? source.kind === "demo"
      ? L("sample")
      : source.caption
    : palette.name;
  $("source-meta").textContent = source
    ? (source.kind === "demo" ? L("demoArt") : L("localFile")) +
      " · " +
      source.width +
      " × " +
      source.height
    : L("noOriginal");
  $("image-tag").textContent =
    source?.kind === "demo"
      ? L("demoTag") + " / 01"
      : L("importTag") + " / RGB";
  $("palette-name").textContent = palette.name;
  $("pal-total").textContent =
    String(palette.swatches.length).padStart(2, "0") + " " + L("colors");
  $("save-state").textContent = L(saveState);
  $("pal-hint").textContent =
    L("slot") + ": " + L(slot) + " · " + L("editHint");
  $("filters").replaceChildren(
    ...["all", ...ROLES].map((role) => {
      const n = palette.swatches.filter(
        (s) => role === "all" || s.role === role,
      ).length;
      const b = button(
        "filter" + (filter === role ? " active" : ""),
        L(role) + " " + n,
        () => {
          filter = role;
          render();
        },
      );
      b.setAttribute("aria-pressed", String(filter === role));
      return b;
    }),
  );
  const visible = palette.swatches
    .map((s, i) => [s, i])
    .filter(([s]) => filter === "all" || s.role === filter);
  $("strip").style.setProperty("--n", Math.max(1, visible.length));
  $("strip").replaceChildren();
  $("token-list").replaceChildren();
  for (const [s, i] of visible) {
    const tone = button("tone", "", () => setPair(slot, s.hex));
    tone.style.setProperty("--sample", s.hex);
    tone.style.setProperty(
      "--ink",
      contrast(s.hex, "#000000") >= contrast(s.hex, "#FFFFFF")
        ? "#000000"
        : "#FFFFFF",
    );
    tone.append(
      mk("b", "", String(Math.round(s.weight * 100)) + "%"),
      mk("span", "", s.hex),
    );
    title(tone, L("use") + " " + L(slot) + ": " + s.hex);
    $("strip").append(tone);
    const t = button("token", "", () => editToken(i)),
      sample = mk("i");
    sample.style.background = s.hex;
    t.append(sample, mk("span", "", s.token), mk("small", "", L(s.role)));
    title(t, L("tone") + ": " + s.token);
    $("token-list").append(t);
  }
  if (!visible.length)
    $("token-list").append(mk("p", "palette-empty", L("empty")));
  updateColors();
  if (source) {
    measure();
    setProbe(probe.x, probe.y);
  }
}
$("photo").onpointerdown = (e) => {
  if (!source || e.button !== 0) return;
  const c = $("photo"),
    r = c.getBoundingClientRect();
  setProbe(
    ((e.clientX - r.left) * c.width) / r.width,
    ((e.clientY - r.top) * c.height) / r.height,
  );
  c.focus({ preventScroll: true });
  applyProbe();
};
$("photo").onkeydown = (e) => {
  const dir = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  }[e.key];
  if (dir) {
    e.preventDefault();
    const step = e.shiftKey ? 10 : 1;
    setProbe(probe.x + dir[0] * step, probe.y + dir[1] * step);
  } else if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    applyProbe();
  }
};
$("pick-read").onclick = applyProbe;
for (const k of ["ink", "paper"]) {
  $(k + "-active").onclick = () => {
    slot = k;
    render();
  };
  $(k + "-pick").oninput = (e) => setPair(k, e.target.value);
  $(k + "-hex").onchange = (e) => {
    try {
      setPair(k, e.target.value);
    } catch {
      toast(err("hex", lang), true);
      updateColors();
    }
  };
  $(k + "-hex").onkeydown = (e) => {
    if (e.key === "Enter") e.target.blur();
  };
}
$("swap").onclick = () => {
  [palette.ink, palette.paper] = [palette.paper, palette.ink];
  touch();
  render();
};
$("best").onclick = () => {
  Object.assign(palette, bestPair(palette.swatches));
  touch();
  render();
  toast(L(palette.swatches.length === 1 ? "bestSingle" : "bestNote"));
};
function reextract(n, nextMode) {
  if (
    !source ||
    !smallPixels ||
    !Number.isInteger(n) ||
    n < 2 ||
    n > 10 ||
    !["balanced", "area"].includes(nextMode)
  )
    return;
  $("count").value = String(count);
  $("mode").value = mode;
  const apply = () => {
    count = n;
    mode = nextMode;
    palette.swatches = extractColors(smallPixels, n, mode);
    tokenEdits = false;
    filter = "all";
    touch();
    render();
  };
  if (tokenEdits) modal(L("target"), [mk("p", "", L("targetHint"))], apply);
  else apply();
}
$("count").onchange = (e) => reextract(Number(e.target.value), mode);
$("mode").onchange = (e) => reextract(count, e.target.value);
$("lang").onclick = () => {
  const old = lang;
  lang = lang === "en" ? "ru" : "en";
  if (source?.kind === "demo" && palette.name === strings[old].sample)
    palette.name = L("sample");
  try {
    localStorage.setItem("colorforge.lang", lang);
  } catch {}
  render();
};
$("rename").onclick = () => {
  const n = mk("input");
  n.required = true;
  n.maxLength = 56;
  n.value = palette.name;
  modal(L("rename"), [label(L("name"), n)], () => {
    palette = validatePalette({ ...palette, name: n.value.trim() });
    touch();
    render();
  });
};
$("library").onclick = library;
$("save").onclick = save;
$("css").onclick = exportPanel;
$("import-image").onclick = () => $("file").click();
$("file").onchange = (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  loadFile(f);
};
$("demo").onclick = () => loadDemo();
$("json-file").onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  try {
    if (f.size > 65536) throw Error("backup-size");
    const data = parsePalette(await f.text());
    replaceIfNeeded(data.name, () => loadPalette(data));
  } catch (error) {
    if ($("dialog").open) $("dialog-error").textContent = err(error, lang);
    else toast(err(error, lang), true);
  }
};
for (const name of ["dragenter", "dragover"])
  $("image-area").addEventListener(name, (e) => {
    if (e.dataTransfer?.types.includes("Files")) {
      e.preventDefault();
      $("image-area").classList.add("dragging");
    }
  });
$("image-area").ondragleave = () =>
  $("image-area").classList.remove("dragging");
$("image-area").ondrop = (e) => {
  e.preventDefault();
  $("image-area").classList.remove("dragging");
  loadFile(e.dataTransfer?.files[0]);
};
if (window.matchMedia("(max-width:700px)").matches)
  $("suggestions").open = false;
new ResizeObserver(measure).observe($("image-area"));
loadDemo(true);
