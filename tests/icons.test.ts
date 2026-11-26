import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, test } from "node:test";

// The VolunLocate favicon set: an electric-blue location pin with a V, on near-black.
// Next.js serves app/favicon.ico at /favicon.ico (a stable URL Google relies on),
// app/icon.svg as a scalable icon and app/apple-icon.png as the Apple touch icon.

const file = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url));
const pngSize = (png: Buffer) => ({ w: png.readUInt32BE(16), h: png.readUInt32BE(20) });

describe("favicon and app icons", () => {
  test("favicon.ico holds square 16, 32, 48 and 96px images, PNG-encoded", () => {
    const ico = file("src/app/favicon.ico");
    assert.equal(ico.readUInt16LE(2), 1, "an icon file");
    const count = ico.readUInt16LE(4);
    const sizes: number[] = [];
    for (let i = 0; i < count; i++) {
      const e = 6 + 16 * i;
      const [w, h] = [ico.readUInt8(e) || 256, ico.readUInt8(e + 1) || 256];
      assert.equal(w, h, "square");
      const offset = ico.readUInt32LE(e + 12);
      assert.equal(ico.subarray(offset, offset + 8).toString("hex"), "89504e470d0a1a0a", `${w}px entry is a PNG`);
      assert.deepEqual(pngSize(ico.subarray(offset)), { w, h });
      sizes.push(w);
    }
    assert.deepEqual(sizes, [16, 32, 48, 96]);
  });

  test("the scalable icon uses the brand palette", () => {
    const svg = file("src/app/icon.svg").toString();
    assert.match(svg, /viewBox="0 0 64 64"/, "square");
    for (const color of ["#0B0D10", "#171D27", "#3D8BFF"]) assert.ok(svg.includes(color), color);
  });

  test("the Apple touch icon is a 180px, full-bleed (opaque) square", () => {
    const png = file("src/app/apple-icon.png");
    assert.deepEqual(pngSize(png), { w: 180, h: 180 });
    assert.equal(png.readUInt8(25), 2, "RGB with no alpha channel, as Apple recommends");
  });

  test("there's one favicon, and no metadata that overrides the file conventions", () => {
    assert.ok(!existsSync(new URL("../public/favicon.ico", import.meta.url)), "no duplicate in public/");
    const appIcons = readdirSync(new URL("../src/app", import.meta.url)).filter((f) => /^(favicon|icon|apple-icon)\d*\./.test(f)).sort();
    assert.deepEqual(appIcons, ["apple-icon.png", "favicon.ico", "icon.svg"]);
    assert.doesNotMatch(file("src/app/layout.tsx").toString(), /\bicons\s*:/);
  });
});
