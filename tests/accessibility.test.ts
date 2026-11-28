import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { chip } from "@/components/ui";

// Guards for the accessibility pass (2026-11-28). The full check runs axe-core and
// keyboard tests against a build; these keep the specific fixes from regressing.

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("accessibility", () => {
  test("a skip link jumps past the header to the main content", () => {
    const layout = read("src/app/layout.tsx");
    assert.match(layout, /<a\s+href="#main"[\s\S]*?Skip to main content/);
    assert.match(layout, /<main id="main" tabIndex=\{-1\}/);
    assert.ok(layout.indexOf("Skip to main content") < layout.indexOf("<Header />"), "it's the first thing on the page");
  });

  test("accessible names start with the visible text (WCAG 2.5.3, label in name)", () => {
    const header = read("src/components/header.tsx");
    assert.doesNotMatch(header, /aria-label="Home"/, "the logo's name starts with the visible VolunLocate");
    const chips = read("src/components/filter-bar.tsx");
    assert.doesNotMatch(chips, /aria-label=\{`\$\{f\.label\}, /, "category chips aren't renamed");
    assert.doesNotMatch(chips, /aria-label=\{`Organization documents service hours/, "neither is the Service hours chip");
  });

  test("chips contain their screen-reader text, so a scrolling chip row never widens the page", () => {
    assert.match(chip(false), /\brelative\b/);
    assert.match(chip(true), /\brelative\b/);
  });

  test("the header fits a 320px screen: nav words become screen-reader-only below 360px", () => {
    const header = read("src/components/header.tsx");
    assert.match(header, /<span className="max-\[359px\]:sr-only">Saved<\/span>/);
    assert.match(header, /<span className="max-\[359px\]:sr-only">Hours<\/span>/);
  });

  test("the Saved list has a heading above its cards' titles", () => {
    assert.match(read("src/components/saved-events.tsx"), /<h2 aria-live="polite" aria-atomic="true"/);
  });
});
