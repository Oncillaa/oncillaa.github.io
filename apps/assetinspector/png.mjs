// Local static PNG preflight, adapted from the MIT-licensed SpriteWorkbench in Oncilla Lab.
import {LIMITS} from './limits.mjs';

const PNG_BYTES = [137, 80, 78, 71, 13, 10, 26, 10];
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let n = i;
  for (let b = 0; b < 8; b++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  CRC_TABLE[i] = n >>> 0;
}

export function crc32(bytes, from = 0, to = bytes.length) {
  let crc = 0xffffffff;
  for (let i = from; i < to; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Bounded, static PNG envelope validation. Pixel/layout decoding is the browser's job. */
export function inspectPng(bytes) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError('Expected PNG bytes.');
  if (bytes.length > LIMITS.fileBytes) throw new RangeError('File is larger than 12 MiB.');
  if (bytes.length < 45 || !PNG_BYTES.every((v, i) => bytes[i] === v)) {
    throw new Error('This is not a PNG file.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u32 = (offset) => view.getUint32(offset, false);
  let index = 8;
  let size;
  let seenPalette = false;
  let colorType;
  let seenIdat = false;
  let endedIdat = false;
  let dataBytes = 0;
  let chunks = 0;
  while (index + 12 <= bytes.length) {
    if (++chunks > 16384) throw new Error('This PNG has too many chunks.');
    const length = u32(index);
    const dataStart = index + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > bytes.length) throw new Error('PNG contains a truncated chunk.');
    const type = String.fromCharCode(...bytes.subarray(index + 4, dataStart));
    if (!/^[a-zA-Z]{2}[A-Z][a-zA-Z]$/.test(type)) throw new Error('PNG chunk type is invalid.');
    if (chunks === 1 && type !== 'IHDR') throw new Error('PNG is missing its header.');
    if (['acTL', 'fcTL', 'fdAT'].includes(type)) throw new Error('Animated PNG is not supported. Use a static sheet.');
    if (type !== 'IHDR' && type !== 'PLTE' && type !== 'IDAT' && type !== 'IEND' && /^[A-Z]/.test(type)) {
      throw new Error('PNG contains an unknown required chunk.');
    }
    if (type === 'IHDR') {
      if (chunks !== 1 || length !== 13) throw new Error('PNG header is malformed.');
      const width = u32(dataStart), height = u32(dataStart + 4);
      checkDimensions(width, height);
      const depth = bytes[dataStart + 8];
      colorType = bytes[dataStart + 9];
      const depths = {0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16]};
      if (!depths[colorType]?.includes(depth) ||
          bytes[dataStart + 10] !== 0 || bytes[dataStart + 11] !== 0 || bytes[dataStart + 12] > 1) {
        throw new Error('Unsupported or invalid PNG header.');
      }
      size = {width, height};
    }
    if (type === 'PLTE') {
      if (seenPalette || seenIdat || [0, 4].includes(colorType) || length < 3 || length > 768 || length % 3) {
        throw new Error('PNG palette is malformed.');
      }
      seenPalette = true;
    }
    if (type === 'IDAT') {
      if (endedIdat || (colorType === 3 && !seenPalette)) throw new Error('PNG image data is malformed.');
      seenIdat = true;
      dataBytes += length;
    } else if (seenIdat) {
      endedIdat = true;
    }
    if (crc32(bytes, index + 4, dataEnd) !== u32(dataEnd)) throw new Error('PNG contains damaged data.');
    index = dataEnd + 4;
    if (type === 'IEND') {
      if (length || !dataBytes || index !== bytes.length) throw new Error('PNG end marker is invalid.');
      return size;
    }
  }
  throw new Error('PNG is incomplete.');
}

function assertInt(name, value, min, max) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new RangeError(`${name} must be a whole number from ${min} to ${max}.`);
  }
}

export function checkDimensions(width, height) {
  assertInt('Image width', width, 1, LIMITS.dimension);
  assertInt('Image height', height, 1, LIMITS.dimension);
  if (width * height > LIMITS.pixels) throw new RangeError('Image needs ≤ 8,388,608 pixels.');
}

