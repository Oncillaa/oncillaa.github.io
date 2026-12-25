/** All public colors are opaque, six-digit sRGB. No dependency or network access. */
export const ROLES = ["base", "accent", "neutral"];
export const HEX_RE = /^#[0-9a-f]{6}$/i;
export const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
export const MAX_PIXELS = 24_000_000;
export const MAX_SIDE = 8192;
export const MAX_SWATCHES = 10;
export const formatHex = (rgb) =>
  "#" +
  rgb
    .map((c) =>
      Math.max(0, Math.min(255, Math.round(c)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")
    .toUpperCase();
export function parseHex(input) {
  if (typeof input !== "string") throw Error("hex");
  let s = input.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(s))
    s = s
      .split("")
      .map((c) => c + c)
      .join("");
  if (!/^[0-9a-f]{6}$/i.test(s)) throw Error("hex");
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
}
export const normalHex = (hex) => formatHex(parseHex(hex));
const linear = (v) => {
  const a = v / 255;
  return a <= 0.04045 ? a / 12.92 : ((a + 0.055) / 1.055) ** 2.4;
};
export function luminance(hex) {
  const [r, g, b] = parseHex(hex).map(linear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const ls = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (ls[0] + 0.05) / (ls[1] + 0.05);
}
export function ratioLabel(ratio) {
  return (Math.floor(ratio * 100 + 1e-10) / 100).toFixed(2) + ":1";
}
export function grades(ratio) {
  return {
    aa: ratio >= 4.5,
    aaLarge: ratio >= 3,
    aaa: ratio >= 7,
    aaaLarge: ratio >= 4.5,
  };
}
export function oklab(rgb) {
  const [r, g, b] = rgb.map(linear);
  const x = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const y = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const z = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * x + 0.793617785 * y - 0.0040720468 * z,
    1.9779984951 * x - 2.428592205 * y + 0.4505937099 * z,
    0.0259040371 * x + 0.7827717662 * y - 0.808675766 * z,
  ];
}
const dist2 = (a, b) =>
  (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
export function defaultRole(hex) {
  const [l, a, b] = oklab(parseHex(hex));
  return Math.hypot(a, b) < 0.037
    ? "neutral"
    : l > 0.52 && Math.hypot(a, b) > 0.075
      ? "accent"
      : "base";
}

/** Deterministic alpha-weighted OKLab clustering of a downsampled RGBA raster.
 * Each RGBA pixel contributes alpha/255. Fully transparent pixels contribute nothing.
 * Input capped for caller mistakes. Histogram order is explicitly sorted for reproducibility.
 */
export function extractColors(bytes, target = 6, mode = "balanced") {
  if (!["balanced", "area"].includes(mode)) throw Error("mode");
  if (
    !(bytes instanceof Uint8Array || bytes instanceof Uint8ClampedArray) ||
    bytes.length % 4 !== 0 ||
    bytes.length > 1024 * 1024 * 4
  )
    throw Error("pixels");
  if (!Number.isInteger(target) || target < 2 || target > MAX_SWATCHES)
    throw Error("count");
  const bucket = new Map();
  let total = 0;
  for (let i = 0; i < bytes.length; i += 4) {
    const w = bytes[i + 3] / 255;
    if (!w) continue;
    const r = bytes[i],
      g = bytes[i + 1],
      b = bytes[i + 2];
    const key = (r >> 4) * 256 + (g >> 4) * 16 + (b >> 4);
    let s = bucket.get(key);
    if (!s) {
      s = { key, w: 0, red: 0, green: 0, blue: 0 };
      bucket.set(key, s);
    }
    s.w += w;
    s.red += r * w;
    s.green += g * w;
    s.blue += b * w;
    total += w;
  }
  if (!total) throw Error("transparent");
  const bins = [...bucket.values()]
    .sort((a, b) => b.w - a.w || a.key - b.key)
    .map((s) => {
      const rgb = [s.red / s.w, s.green / s.w, s.blue / s.w];
      return {
        ...s,
        rgb,
        lab: oklab(rgb),
        eff: mode === "balanced" ? Math.sqrt(s.w) : s.w,
      };
    });
  const centers = [bins[0].lab.slice()];
  while (centers.length < Math.min(target, bins.length)) {
    let pick = null,
      best = 0;
    for (const bin of bins) {
      const score =
        bin.eff * Math.min(...centers.map((c) => dist2(bin.lab, c)));
      if (score > best) {
        best = score;
        pick = bin;
      }
    }
    if (!pick || best < 1e-14) break;
    centers.push(pick.lab.slice());
  }
  const assign = () => {
    const groups = centers.map(() => ({
      w: 0,
      eff: 0,
      sum: [0, 0, 0],
      members: [],
    }));
    for (const bin of bins) {
      let k = 0,
        bd = Infinity;
      centers.forEach((v, i) => {
        const d = dist2(v, bin.lab);
        if (d < bd) {
          bd = d;
          k = i;
        }
      });
      const g = groups[k];
      g.w += bin.w;
      g.eff += bin.eff;
      g.members.push(bin);
      for (let n = 0; n < 3; n++) g.sum[n] += bin.lab[n] * bin.eff;
    }
    return groups;
  };
  for (let turn = 0; turn < 8; turn++) {
    const groups = assign();
    let change = 0;
    groups.forEach((g, i) => {
      if (!g.w) return;
      const next = g.sum.map((v) => v / g.eff);
      change += dist2(next, centers[i]);
      centers[i] = next;
    });
    if (change < 1e-11) break;
  }
  return assign()
    .map((g, i) => {
      if (!g.w) return null;
      const v = g.members.reduce((best, n) =>
        dist2(n.lab, centers[i]) < dist2(best.lab, centers[i]) ? n : best,
      );
      return { hex: formatHex(v.rgb), weight: g.w / total };
    })
    .filter(Boolean)
    .sort((a, b) => b.weight - a.weight || a.hex.localeCompare(b.hex))
    .map((s, i) => ({
      ...s,
      token: "tone-" + String(i + 1).padStart(2, "0"),
      role: defaultRole(s.hex),
    }));
}
export function pairOptions(swatches, limit = 3) {
  const values = [...new Set(swatches.map((s) => normalHex(s.hex)))];
  if (!values.length) return [];
  if (values.length === 1) {
    const original = values[0];
    return ["#000000", "#FFFFFF"]
      .filter((h) => h !== original)
      .map((ink) => ({ ink, paper: original, ratio: contrast(ink, original) }))
      .sort((a, b) => b.ratio - a.ratio)
      .slice(0, limit);
  }
  const candidates = [];
  for (let i = 0; i < values.length; i++)
    for (let j = i + 1; j < values.length; j++) {
      const [ink, paper] =
        luminance(values[i]) < luminance(values[j])
          ? [values[i], values[j]]
          : [values[j], values[i]];
      candidates.push({ ink, paper, ratio: contrast(ink, paper) });
    }
  return candidates
    .sort(
      (a, b) =>
        b.ratio - a.ratio ||
        a.ink.localeCompare(b.ink) ||
        a.paper.localeCompare(b.paper),
    )
    .slice(0, limit);
}
export function bestPair(swatches) {
  if (!swatches.length) throw Error("palette");
  let pair = null,
    best = 0;
  for (let i = 0; i < swatches.length; i++)
    for (let j = i + 1; j < swatches.length; j++) {
      const a = swatches[i].hex,
        b = swatches[j].hex,
        v = contrast(a, b);
      if (v > best) {
        best = v;
        pair =
          luminance(a) < luminance(b)
            ? { ink: a, paper: b }
            : { ink: b, paper: a };
      }
    }
  if (pair) return pair;
  const paper = swatches[0].hex;
  return {
    ink:
      contrast(paper, "#FFFFFF") > contrast(paper, "#000000")
        ? "#FFFFFF"
        : "#000000",
    paper,
  };
}
export function validatePalette(value) {
  const requires = (ok, code) => {
    if (!ok) throw Error(code);
  };
  requires(
    value && typeof value === "object" && !Array.isArray(value),
    "palette",
  );
  requires(value.format === "colorforge" && value.version === 1, "format");
  requires(
    typeof value.name === "string" &&
      value.name.trim() === value.name &&
      value.name.length > 0 &&
      value.name.length <= 56 &&
      !/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(value.name),
    "title",
  );
  requires(
    Array.isArray(value.swatches) &&
      value.swatches.length > 0 &&
      value.swatches.length <= 10,
    "palette",
  );
  const unique = new Set(),
    roles = new Set(ROLES);
  const checked = value.swatches.map((s) => {
    requires(
      s &&
        typeof s === "object" &&
        typeof s.hex === "string" &&
        HEX_RE.test(s.hex),
      "hex",
    );
    requires(
      typeof s.token === "string" &&
        /^[a-z][a-z0-9-]{0,23}$/.test(s.token) &&
        !["ink", "paper"].includes(s.token),
      "token",
    );
    requires(!unique.has(s.token), "duplicate");
    unique.add(s.token);
    requires(roles.has(s.role), "role");
    requires(
      Number.isFinite(s.weight) && s.weight > 0 && s.weight <= 1 + 1e-9,
      "weight",
    );
    return {
      hex: s.hex.toUpperCase(),
      token: s.token,
      role: s.role,
      weight: s.weight,
    };
  });
  requires(
    Math.abs(checked.reduce((sum, s) => sum + s.weight, 0) - 1) < 1e-5,
    "weight",
  );
  for (const key of ["ink", "paper"])
    requires(typeof value[key] === "string" && HEX_RE.test(value[key]), "hex");
  return {
    format: "colorforge",
    version: 1,
    name: value.name,
    swatches: checked,
    ink: value.ink.toUpperCase(),
    paper: value.paper.toUpperCase(),
  };
}
export function toCSS(raw) {
  const d = validatePalette(raw),
    lines = ["/* ColorForge | opaque sRGB palette */", ":root {"];
  for (const role of ROLES) {
    const group = d.swatches.filter((s) => s.role === role);
    if (!group.length) continue;
    lines.push(
      "  /* " + role + " */",
      ...group.map((s) => "  --cf-" + s.token + ": " + s.hex + ";"),
      "",
    );
  }
  lines.push(
    "  /* Preview pair */",
    "  --cf-ink: " + d.ink + ";",
    "  --cf-paper: " + d.paper + ";",
    "}",
    "",
  );
  return lines.join("\n");
}
export function parsePalette(text) {
  if (typeof text !== "string" || new TextEncoder().encode(text).length > 65536)
    throw Error("backup-size");
  let p;
  try {
    p = JSON.parse(text);
  } catch {
    throw Error("json");
  }
  return validatePalette(p);
}
