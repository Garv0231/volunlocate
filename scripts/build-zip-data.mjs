// Builds src/data/ga-zip-centroids.json from the U.S. Census ZCTA Gazetteer file.
//
// 1. Download the national ZCTA Gazetteer file (zip) from
//    https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.html
//    e.g. 2024_Gaz_zcta_national.zip
// 2. Unzip it and run:
//    node scripts/build-zip-data.mjs path/to/2024_Gaz_zcta_national.txt
//
// Each ZIP maps to the Census "internal point" of its ZIP Code Tabulation Area,
// which is an approximate center, not an exact location.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Georgia ZIP prefixes. Extend this list to cover new regions, and keep
// COVERED_PREFIXES in src/lib/zip.ts in sync.
const PREFIXES = ["30", "31", "398", "399"];

const input = process.argv[2];
if (!input) {
  console.error("Usage: node scripts/build-zip-data.mjs <gazetteer .txt file>");
  process.exit(1);
}

const lines = readFileSync(input, "utf8").split(/\r?\n/);
const header = lines[0].split("\t").map((h) => h.trim());
const col = (name) => {
  const i = header.indexOf(name);
  if (i === -1) throw new Error(`Column ${name} not found in ${input}`);
  return i;
};
const zipCol = col("GEOID");
const latCol = col("INTPTLAT");
const lngCol = col("INTPTLONG");

const zips = {};
for (const line of lines.slice(1)) {
  if (!line.trim()) continue;
  const cells = line.split("\t").map((c) => c.trim());
  const zip = cells[zipCol];
  if (!PREFIXES.some((p) => zip.startsWith(p))) continue;
  const lat = Number(cells[latCol]);
  const lng = Number(cells[lngCol]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
  zips[zip] = [Number(lat.toFixed(4)), Number(lng.toFixed(4))];
}

const out = fileURLToPath(new URL("../src/data/ga-zip-centroids.json", import.meta.url));
writeFileSync(out, JSON.stringify(zips) + "\n");
console.log(`Wrote ${Object.keys(zips).length} ZIP centroids to ${out}`);
