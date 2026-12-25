import { TILE_SIZE, TILE_COUNT, validTile } from "./model.js";

export const ATLAS_COLUMNS = 5;
export const ATLAS_ROWS = Math.ceil(TILE_COUNT / ATLAS_COLUMNS);
export const TILES = [
  ["Empty", "Пусто", "empty"],
  ["Meadow", "Луг", "terrain"],
  ["Moss", "Мох", "terrain"],
  ["Earth", "Земля", "terrain"],
  ["Sand", "Песок", "terrain"],
  ["Shallows", "Мелководье", "terrain"],
  ["Deep water", "Глубина", "terrain"],
  ["Stone", "Камень", "terrain"],
  ["Timber", "Доски", "terrain"],
  ["Cobbles", "Брусчатка", "terrain"],
  ["Fern", "Папоротник", "details"],
  ["Flowers", "Цветы", "details"],
  ["Pine", "Сосна", "details"],
  ["Rock", "Валун", "details"],
  ["Supply crate", "Ящик", "details"],
  ["Lilies", "Кувшинки", "details"],
  ["Reeds", "Камыш", "details"],
  ["Wall – east/west", "Стена — восток/запад", "details"],
  ["Wall – north/south", "Стена — север/юг", "details"],
  ["Beacon", "Маяк", "details"],
].map(([en, ru, group], id) => Object.freeze({ id, en, ru, group }));

const palette = {
  grass: ["#536c44", "#627d4d", "#495e3b", "#748a56", "#45563a"],
  moss: ["#405b43", "#4a6747", "#34503c", "#57704b", "#33443b"],
  dirt: ["#826448", "#9a7850", "#6d513b", "#ae8659", "#60483b"],
  sand: ["#b8a37a", "#cab889", "#9c8b68", "#dfc895", "#b19b77"],
  shallow: ["#40767d", "#559199", "#35646e", "#6b9b9e", "#4f838a"],
  deep: ["#254655", "#2a5666", "#223e4c", "#346879", "#28505d"],
  stone: ["#697270", "#7d8986", "#535d60", "#96a19c", "#606b6b"],
  wood: ["#866548", "#ae8458", "#654e3a", "#bb9364", "#775f47"],
  cobble: ["#677174", "#8b9593", "#454f54", "#a0aaa3", "#596668"],
};
function seed(id) {
  let n = 0x9e3779b9 ^ Math.imul(id + 1, 0x85ebca6b);
  return (max) => {
    n ^= n << 13;
    n ^= n >>> 17;
    n ^= n << 5;
    return (n >>> 0) % max;
  };
}
function painter(id) {
  const size = TILE_SIZE,
    data = new Uint8ClampedArray(size * size * 4);
  function rect(x, y, w, h, color, alpha = 255) {
    const n = Number.parseInt(color.slice(1), 16);
    for (let py = Math.max(0, y); py < Math.min(size, y + h); py++)
      for (let px = Math.max(0, x); px < Math.min(size, x + w); px++) {
        const o = (py * size + px) * 4;
        data[o] = n >> 16;
        data[o + 1] = (n >> 8) & 255;
        data[o + 2] = n & 255;
        data[o + 3] = alpha;
      }
  }
  function dot(x, y, c, a) {
    rect(x, y, 1, 1, c, a);
  }
  function line(x0, y0, x1, y1, color, alpha = 255) {
    const dx = Math.abs(x1 - x0),
      dy = -Math.abs(y1 - y0),
      sx = x0 < x1 ? 1 : -1,
      sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      dot(x0, y0, color, alpha);
      if (x0 === x1 && y0 === y1) break;
      const e = 2 * err;
      if (e >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }
  const rand = seed(id);
  function speckle(colors, n = 35) {
    rect(0, 0, 16, 16, colors[0]);
    for (let i = 0; i < n; i++) {
      const x = rand(16),
        y = rand(16),
        c = colors[1 + rand(4)];
      dot(x, y, c);
      if (rand(5) === 0) dot((x + 1) % 16, y, c);
    }
  }
  return { data, rect, dot, line, rand, speckle };
}
export function tilePixels(id) {
  if (!validTile(id)) throw new Error("INVALID_TILE");
  const { data, rect, dot, line, rand, speckle } = painter(id);
  if (id === 0) return data;
  if (id <= 9) {
    const colors = palette[Object.keys(palette)[id - 1]];
    speckle(colors, id === 6 ? 17 : 39);
    if (id === 1 || id === 2) {
      // Tiny two-tone blades with varied heights.
      for (let i = 0; i < 5; i++) {
        const x = 1 + rand(13),
          y = 1 + rand(13);
        dot(x, y, colors[2]);
        dot(x + 1, y - 1, colors[3]);
      }
    } else if (id === 3) {
      rect(4, 4, 3, 1, colors[2]);
      rect(11, 11, 2, 1, colors[3]);
      dot(6, 5, colors[3]);
    } else if (id === 4) {
      rect(2, 7, 3, 1, colors[1]);
      rect(11, 3, 4, 1, colors[2]);
      rect(7, 13, 2, 1, colors[1]);
    } else if (id === 5 || id === 6) {
      rect(2, 4, 4, 1, colors[3]);
      rect(9, 12, 5, 1, colors[1]);
      rect(7, 7, 3, 1, colors[2]);
      dot(10, 6, colors[3]);
    } else if (id === 7) {
      line(0, 3, 7, 5, colors[2]);
      line(7, 5, 10, 12, colors[2]);
      line(10, 12, 15, 12, colors[2]);
      dot(4, 2, colors[3]);
    } else if (id === 8) {
      for (let y = 0; y < 16; y += 4) {
        rect(0, y, 16, 1, colors[2]);
        rect(0, y + 1, 16, 1, colors[1]);
        const end = (y * 3 + 5) % 16;
        rect(end, y + 2, 1, 2, colors[2]);
        dot((end + 2) % 16, y + 2, colors[4]);
      }
    } else if (id === 9) {
      rect(0, 0, 16, 16, colors[2]);
      for (let y = 0; y < 16; y += 5)
        for (let x = -(y % 2 ? 3 : 0); x < 16; x += 7) {
          const c = colors[rand(2) ? 0 : 4];
          rect(x + 1, y + 1, 6, 4, c);
          rect(x + 2, y + 1, 4, 1, colors[1]);
          dot(x + 1, y + 2, colors[1]);
        }
    }
    return data;
  }
  if (id === 10) {
    rect(3, 12, 11, 2, "#273c32", 130);
    line(7, 13, 7, 5, "#345640");
    for (const [x, y, x2, y2] of [
      [7, 11, 2, 8],
      [7, 10, 4, 4],
      [7, 8, 7, 2],
      [8, 11, 13, 7],
      [8, 8, 11, 3],
    ]) {
      line(x, y, x2, y2, "#759c59");
      dot(x2 + 1, y2, "#98b66a");
      dot(x2, y2 + 1, "#51794b");
    }
  } else if (id === 11) {
    for (const [x, y, c] of [
      [4, 5, "#e2c47a"],
      [10, 8, "#d4ab99"],
      [7, 12, "#e4bf79"],
      [12, 3, "#d8a6a0"],
    ]) {
      rect(x, y + 1, 1, 3, "#577a45");
      rect(x - 1, y, 3, 1, c);
      dot(x, y - 1, c);
      dot(x, y, "#f1deb2");
      dot(x + 1, y + 2, "#88a460");
    }
  } else if (id === 12) {
    rect(3, 13, 11, 2, "#21382e", 160);
    rect(7, 10, 3, 5, "#69513a");
    rect(7, 2, 2, 2, "#81a66c");
    for (const [y, x, w] of [
      [4, 5, 6],
      [5, 4, 8],
      [7, 3, 10],
      [9, 2, 12],
      [11, 1, 14],
    ]) {
      rect(x, y, w, 2, "#2d4d3e");
      rect(x + 1, y, w - 3, 1, "#547857");
    }
    rect(6, 3, 4, 2, "#5f865e");
    rect(4, 10, 8, 1, "#6b8f5d");
    dot(7, 5, "#8ba873");
  } else if (id === 13) {
    rect(2, 12, 13, 2, "#263c37", 130);
    rect(3, 7, 10, 6, "#4f5a57");
    rect(5, 5, 6, 2, "#8c9790");
    rect(4, 7, 9, 3, "#87908a");
    rect(3, 10, 5, 2, "#728078");
    rect(9, 8, 4, 5, "#616c68");
    rect(6, 6, 3, 1, "#a4afa0");
    dot(5, 8, "#a4afa0");
  } else if (id === 14) {
    rect(3, 13, 12, 2, "#302c25", 140);
    rect(3, 4, 10, 10, "#594932");
    rect(2, 3, 11, 10, "#b58a54");
    rect(3, 4, 9, 8, "#886b46");
    rect(4, 5, 7, 6, "#a57d4a");
    line(3, 4, 11, 11, "#e0ad65");
    line(3, 11, 11, 4, "#705136");
    dot(3, 4, "#d6b17b");
    dot(11, 11, "#5f4931");
  } else if (id === 15) {
    for (const [x, y] of [
      [3, 5],
      [10, 10],
    ]) {
      rect(x, y, 4, 3, "#627d57");
      rect(x - 1, y + 1, 6, 1, "#819a65");
      rect(x + 1, y - 1, 2, 1, "#a5b07a");
      dot(x + 2, y + 1, "#dac7a0");
      dot(x + 3, y + 1, "#365b64");
    }
  } else if (id === 16) {
    rect(3, 12, 11, 2, "#345d5d", 120);
    for (const [x, y] of [
      [3, 7],
      [6, 3],
      [9, 6],
      [12, 4],
    ]) {
      line(x, 13, x, y, "#75925c");
      rect(x, y - 1, 1, 3, "#b6a36c");
      line(x, 10, x - 2, 7, "#50775d");
    }
  } else if (id === 17) {
    rect(0, 7, 16, 7, "#4d5858");
    rect(0, 5, 16, 4, "#909b93");
    rect(0, 5, 16, 1, "#b1b8a5");
    rect(0, 11, 16, 1, "#6f7975");
    for (let x = 3; x < 16; x += 5) {
      rect(x, 6, 1, 3, "#59666a");
      rect(x + 2, 10, 1, 4, "#38474e");
    }
  } else if (id === 18) {
    rect(5, 0, 8, 16, "#4d5858");
    rect(4, 0, 5, 16, "#909b93");
    rect(4, 0, 1, 16, "#b1b8a5");
    rect(11, 0, 1, 16, "#6f7975");
    for (let y = 3; y < 16; y += 5) {
      rect(5, y, 3, 1, "#59666a");
      rect(10, y + 2, 3, 1, "#38474e");
    }
  } else if (id === 19) {
    rect(3, 13, 10, 2, "#262f32", 150);
    rect(5, 7, 6, 7, "#6c7776");
    rect(6, 8, 3, 5, "#a9b0a5");
    rect(4, 4, 8, 4, "#3d515b");
    rect(5, 5, 6, 2, "#e6c374");
    rect(3, 3, 10, 1, "#b5996b");
    rect(5, 2, 6, 1, "#a9a18b");
    rect(7, 1, 2, 1, "#d6b477");
    dot(2, 5, "#f0d7a1");
    dot(13, 5, "#f0d7a1");
  }
  return data;
}
export function atlasPixels() {
  const width = ATLAS_COLUMNS * TILE_SIZE,
    height = ATLAS_ROWS * TILE_SIZE;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let id = 0; id < TILE_COUNT; id++) {
    const tile = tilePixels(id),
      row = Math.floor(id / ATLAS_COLUMNS),
      col = id % ATLAS_COLUMNS;
    for (let y = 0; y < TILE_SIZE; y++) {
      const target = ((row * TILE_SIZE + y) * width + col * TILE_SIZE) * 4;
      data.set(
        tile.subarray(y * TILE_SIZE * 4, (y + 1) * TILE_SIZE * 4),
        target,
      );
    }
  }
  return { width, height, data };
}
