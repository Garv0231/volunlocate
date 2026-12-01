// Generates public/contours.svg: the topographic contour lines used as the site's
// texture (the home page's introduction, stand-in covers for listings without a
// photo, empty states). It's drawn once and committed, so nothing is computed in
// the browser; the page colors it with CSS (it's used as a mask), so one file
// serves every tint.
//
//   node scripts/generate-contours.mjs
//
// Same seed, same file: rerunning it only changes the output if this script changes.

import { writeFileSync } from "node:fs";

const W = 1600;
const H = 1000;
const CELL = 8; // sampling grid, in SVG units
const LEVELS = 26;
const SEED = 20261201;

// A small deterministic random number generator (LCG), so the file is reproducible.
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// Layered value noise: three octaves of smoothly interpolated random lattices.
const rand = rng(SEED);
const M = Math.max(W, H);
const octaves = [
  { g: 4, a: 1 },
  { g: 9, a: 0.45 },
  { g: 19, a: 0.18 },
].map((o) => ({ ...o, v: Array.from({ length: (o.g + 2) * (o.g + 2) }, rand) }));
const smooth = (t) => t * t * (3 - 2 * t);
function value(x, y) {
  let sum = 0;
  let total = 0;
  for (const o of octaves) {
    const u = (x / M) * o.g;
    const v = (y / M) * o.g;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const fx = smooth(u - i);
    const fy = smooth(v - j);
    const n = o.g + 2;
    const a = o.v[j * n + i];
    const b = o.v[j * n + i + 1];
    const c = o.v[(j + 1) * n + i];
    const d = o.v[(j + 1) * n + i + 1];
    sum += o.a * ((a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy);
    total += o.a;
  }
  return sum / total;
}

const cols = Math.ceil(W / CELL) + 1;
const rows = Math.ceil(H / CELL) + 1;
const field = [];
for (let j = 0; j < rows; j++) {
  const row = [];
  for (let i = 0; i < cols; i++) row.push(value(i * CELL, j * CELL));
  field.push(row);
}

// Marching squares: line segments where the field crosses each level.
function segments(level) {
  const out = [];
  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < cols - 1; i++) {
      const a = field[j][i];
      const b = field[j][i + 1];
      const c = field[j + 1][i + 1];
      const d = field[j + 1][i];
      const idx = (a > level ? 8 : 0) | (b > level ? 4 : 0) | (c > level ? 2 : 0) | (d > level ? 1 : 0);
      if (idx === 0 || idx === 15) continue;
      const x = i * CELL;
      const y = j * CELL;
      const top = [x + (CELL * (level - a)) / (b - a), y];
      const right = [x + CELL, y + (CELL * (level - b)) / (c - b)];
      const bottom = [x + (CELL * (level - d)) / (c - d), y + CELL];
      const left = [x, y + (CELL * (level - a)) / (d - a)];
      const pairs = {
        1: [[left, bottom]], 14: [[left, bottom]],
        2: [[bottom, right]], 13: [[bottom, right]],
        3: [[left, right]], 12: [[left, right]],
        4: [[top, right]], 11: [[top, right]],
        5: [[top, right], [left, bottom]],
        6: [[top, bottom]], 9: [[top, bottom]],
        7: [[left, top]], 8: [[left, top]],
        10: [[left, top], [bottom, right]],
      }[idx];
      out.push(...pairs);
    }
  }
  return out;
}

// Join segments that share endpoints into polylines.
const key = ([x, y]) => `${Math.round(x * 100)},${Math.round(y * 100)}`;
function chain(segs) {
  const ends = new Map();
  const add = (k, s) => (ends.get(k) ?? ends.set(k, []).get(k)).push(s);
  segs.forEach((s, n) => {
    add(key(s[0]), n);
    add(key(s[1]), n);
  });
  const used = new Uint8Array(segs.length);
  const lines = [];
  const next = (point) => {
    for (const n of ends.get(key(point)) ?? []) {
      if (used[n]) continue;
      used[n] = 1;
      const [p, q] = segs[n];
      return key(p) === key(point) ? q : p;
    }
    return null;
  };
  for (let n = 0; n < segs.length; n++) {
    if (used[n]) continue;
    used[n] = 1;
    const line = [segs[n][0], segs[n][1]];
    for (let p = next(line.at(-1)); p; p = next(line.at(-1))) line.push(p);
    for (let p = next(line[0]); p; p = next(line[0])) line.unshift(p);
    lines.push(line);
  }
  return lines;
}

// Ramer–Douglas–Peucker: drop points that don't change the line's shape visibly.
function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const [ax, ay] = points[0];
  const [bx, by] = points.at(-1);
  const len = Math.hypot(bx - ax, by - ay) || 1;
  let max = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i];
    const dist = Math.abs((by - ay) * px - (bx - ax) * py + bx * ay - by * ax) / len;
    if (dist > max) {
      max = dist;
      index = i;
    }
  }
  if (max <= tolerance) return [points[0], points.at(-1)];
  return [...simplify(points.slice(0, index + 1), tolerance).slice(0, -1), ...simplify(points.slice(index), tolerance)];
}

const fmt = (n) => String(Math.round(n));
const pathData = (lines) =>
  lines
    .map((line) => simplify(line, 1.2))
    .filter((line) => line.length > 1)
    .map((line) => `M${line.map(([x, y]) => `${fmt(x)} ${fmt(y)}`).join("L")}`)
    .join("");

// Levels are spread evenly between the field's lowest and highest points. Every
// fourth line is an "index contour", drawn heavier, as on survey maps.
const flat = field.flat();
const lo = Math.min(...flat);
const hi = Math.max(...flat);
const minor = [];
const major = [];
for (let k = 1; k < LEVELS; k++) {
  const level = lo + (k / LEVELS) * (hi - lo);
  (k % 4 === 0 ? major : minor).push(...chain(segments(level)));
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" fill="none" stroke="#000" stroke-linecap="round" stroke-linejoin="round"><path stroke-width="1.1" stroke-opacity=".6" d="${pathData(minor)}"/><path stroke-width="1.6" d="${pathData(major)}"/></svg>\n`;
writeFileSync(new URL("../public/contours.svg", import.meta.url), svg);
console.log(`public/contours.svg: ${(svg.length / 1024).toFixed(1)} KB`);
