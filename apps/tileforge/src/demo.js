import { blankMap, paintCell } from "./model.js";

export function demoMap(lang = "en") {
  const map = blankMap(24, 18, lang === "ru" ? "Волнорез" : "Breakwater", 6);
  const terrain = map.layers[0].cells,
    details = map.layers[1].cells,
    w = map.width;
  // An original little harbor. Contours and an eastward dock are authored here,
  // not copied from an existing game or tileset.
  const mask = [
    "",
    "",
    "        sssss",
    "      ssmmmmmsss",
    "    ssmmmmmmmmmmss",
    "   smmmmmmmmmmmmmms",
    "  smmmmmmmmmmmmmmmms",
    "  smmmmmmmmmmmmmmmms",
    "  smmmmmmmmmmmmmmmms",
    "   smmmmmmmmmmmmmmss",
    "   smmmmmmmmmmmmmms",
    "    smmmmmmmmmmmmss",
    "     smmmmmmmmmms",
    "      ssmmmmmmsss",
    "        ssssss",
    "",
    "",
    "",
  ];
  for (let y = 0; y < map.height; y++)
    for (let x = 0; x < map.width; x++) {
      let s = mask[y]?.[x] || " ";
      if (s === " ") {
        let shore = false;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++)
            if ((mask[y + dy]?.[x + dx] || " ") !== " ") shore = true;
        terrain[y * w + x] = shore ? 5 : 6;
      } else terrain[y * w + x] = s === "s" ? 4 : 1;
    }
  const p = (x, y, t) => paintCell(map, 0, x, y, t),
    d = (x, y, t) => paintCell(map, 1, x, y, t);
  // A winding path, old square foundation and east-west pier.
  for (const [y, a, b] of [
    [4, 10, 12],
    [5, 10, 12],
    [6, 11, 13],
    [7, 11, 13],
    [8, 11, 18],
    [9, 10, 18],
    [10, 8, 12],
    [11, 7, 11],
    [12, 8, 9],
  ])
    for (let x = a; x <= b; x++) p(x, y, 3);
  for (let y = 5; y <= 7; y++) for (let x = 5; x <= 8; x++) p(x, y, 9);
  for (let y = 8; y <= 9; y++) for (let x = 18; x <= 22; x++) p(x, y, 8);
  p(22, 7, 8);
  p(22, 10, 8);
  for (let x = 5; x <= 8; x++) {
    d(x, 5, 17);
    d(x, 7, 17);
  }
  d(5, 6, 18);
  d(8, 6, 0);
  d(6, 6, 19);
  for (const [x, y] of [
    [9, 3],
    [6, 4],
    [8, 4],
    [15, 5],
    [16, 5],
    [16, 6],
    [14, 11],
    [15, 11],
    [14, 12],
    [10, 13],
    [5, 9],
    [5, 10],
    [6, 10],
    [5, 11],
  ])
    if (terrain[y * w + x] === 1) {
      p(x, y, 2);
      d(x, y, 12);
    }
  for (const [x, y] of [
    [14, 6],
    [9, 7],
    [10, 10],
    [8, 12],
    [13, 13],
    [17, 7],
    [17, 10],
    [7, 8],
  ])
    d(x, y, 10);
  for (const [x, y] of [
    [7, 4],
    [9, 6],
    [14, 8],
    [12, 11],
    [11, 12],
    [6, 8],
  ])
    d(x, y, 11);
  for (const [x, y] of [
    [4, 8],
    [15, 4],
    [12, 13],
    [16, 12],
    [17, 6],
  ])
    d(x, y, 13);
  d(20, 8, 14);
  d(21, 9, 14);
  d(22, 7, 19);
  d(3, 6, 16);
  d(4, 11, 16);
  d(18, 6, 16);
  d(16, 13, 16);
  d(6, 13, 15);
  d(19, 7, 15);
  d(18, 11, 15);
  d(8, 2, 15);
  return map;
}
