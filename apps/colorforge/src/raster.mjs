import { MAX_IMAGE_BYTES, MAX_PIXELS, MAX_SIDE } from "./color.mjs";
/** Read declared dimensions before HTML/Canvas image decode. The decoder still verifies the actual file. */
export function inspectRaster(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 12)
    throw Error("image-format");
  if (bytes.length > MAX_IMAGE_BYTES) throw Error("image-size");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (o, n) => String.fromCharCode(...bytes.slice(o, o + n));
  const uint24 = (o) => bytes[o] + (bytes[o + 1] << 8) + (bytes[o + 2] << 16);
  const good = (mime, width, height) => {
    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width < 1 ||
      height < 1
    )
      throw Error("image-format");
    if (width > MAX_SIDE || height > MAX_SIDE || width * height > MAX_PIXELS)
      throw Error("image-dimensions");
    return { mime, width, height };
  };
  if (
    bytes[0] === 137 &&
    ascii(1, 3) === "PNG" &&
    bytes[4] === 13 &&
    bytes[5] === 10 &&
    bytes[6] === 26 &&
    bytes[7] === 10
  ) {
    if (
      bytes.length < 33 ||
      view.getUint32(8) !== 13 ||
      ascii(12, 4) !== "IHDR"
    )
      throw Error("image-format");
    const info = good("image/png", view.getUint32(16), view.getUint32(20));
    let offset = 8,
      steps = 0;
    while (offset + 12 <= bytes.length) {
      if (++steps > 25000) throw Error("image-structure");
      const len = view.getUint32(offset),
        type = ascii(offset + 4, 4);
      if (len > bytes.length - offset - 12) throw Error("image-format");
      if (type === "acTL") throw Error("animated");
      offset += 12 + len;
      if (type === "IEND") return info;
    }
    throw Error("image-format");
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let off = 2,
      steps = 0;
    const sof = new Set([
      0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce,
      0xcf,
    ]);
    while (off < bytes.length) {
      if (++steps > 25000) throw Error("image-structure");
      if (bytes[off++] !== 0xff) throw Error("image-format");
      while (off < bytes.length && bytes[off] === 0xff) off++;
      const mark = bytes[off++];
      if (mark === 0xd9 || mark === 0xda || mark === undefined) break;
      if ((mark >= 0xd0 && mark <= 0xd7) || mark === 0x01) continue;
      if (off + 2 > bytes.length) break;
      const len = view.getUint16(off);
      if (len < 2 || off + len > bytes.length) break;
      if (sof.has(mark)) {
        if (len < 8) break;
        return good(
          "image/jpeg",
          view.getUint16(off + 5),
          view.getUint16(off + 3),
        );
      }
      off += len;
    }
    throw Error("image-format");
  }
  if (ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") {
    const end = view.getUint32(4, true) + 8;
    if (end > bytes.length || end < 20) throw Error("image-format");
    let off = 12,
      info = null,
      steps = 0,
      hasFrame = false;
    while (off + 8 <= end) {
      if (++steps > 25000) throw Error("image-structure");
      const type = ascii(off, 4),
        len = view.getUint32(off + 4, true);
      const start = off + 8;
      if (len > end - start) throw Error("image-format");
      if (type === "ANIM" || type === "ANMF") throw Error("animated");
      if (type === "VP8X") {
        if (len < 10) throw Error("image-format");
        if (bytes[start] & 2) throw Error("animated");
        const result = good(
          "image/webp",
          1 + uint24(start + 4),
          1 + uint24(start + 7),
        );
        if (!info) info = result;
      } else if (type === "VP8 ") {
        hasFrame = true;
        if (
          len < 10 ||
          bytes[start + 3] !== 0x9d ||
          bytes[start + 4] !== 0x01 ||
          bytes[start + 5] !== 0x2a
        )
          throw Error("image-format");
        const result = good(
          "image/webp",
          view.getUint16(start + 6, true) & 0x3fff,
          view.getUint16(start + 8, true) & 0x3fff,
        );
        if (!info) info = result;
      } else if (type === "VP8L") {
        hasFrame = true;
        if (len < 5 || bytes[start] !== 0x2f) throw Error("image-format");
        const bits = view.getUint32(start + 1, true),
          result = good(
            "image/webp",
            1 + (bits & 0x3fff),
            1 + ((bits >>> 14) & 0x3fff),
          );
        if (!info) info = result;
      }
      off = start + len + (len % 2);
    }
    if (info && hasFrame) return info;
  }
  throw Error("image-format");
}
export function scaledSize(w, h, limit) {
  const scale = Math.min(1, limit / Math.max(w, h));
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  };
}
