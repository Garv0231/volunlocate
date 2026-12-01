import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { button, chip, field, pill } from "@/components/ui";

// The design system: the brand palette, its contrast, and the button hierarchy.
// These guard what a restyle could quietly break.

const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
const token = (name: string): string => {
  const m = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`).exec(css);
  assert.ok(m, `--${name} is defined as a hex color`);
  return m[1].toLowerCase();
};

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("design system", () => {
  test("the brand palette: near-black base, dark slate surfaces, electric blue accent", () => {
    assert.equal(token("bg"), "#0b0d10");
    assert.equal(token("surface"), "#171d27");
    assert.equal(token("brand"), "#3d8bff");
  });

  test("every text color is readable (WCAG AA, 4.5:1) on every background", () => {
    const backgrounds = ["bg", "raised", "surface", "surface-lift", "surface-muted"];
    for (const text of ["ink", "muted", "subtle", "brand", "brand-strong", "success", "warn", "pending", "danger", "focus"]) {
      for (const bg of backgrounds) {
        const ratio = contrast(token(text), token(bg));
        assert.ok(ratio >= 4.5, `--${text} on --${bg}: ${ratio.toFixed(2)}:1`);
      }
    }
    // Text on solid blue buttons, at rest and on hover.
    for (const fill of ["brand", "brand-hover"]) {
      const ratio = contrast(token("on-brand"), token(fill));
      assert.ok(ratio >= 4.5, `--on-brand on --${fill}: ${ratio.toFixed(2)}:1`);
    }
  });

  test("form field borders are visible (3:1) on the page and on panels", () => {
    for (const bg of ["bg", "raised", "surface", "surface-muted"]) {
      assert.ok(contrast(token("line-control"), token(bg)) >= 3, `--line-control on --${bg}`);
      assert.ok(contrast(token("line-control-hover"), token("surface-hover")) >= 3, "hovered field border");
    }
  });

  test("the button hierarchy keeps each level visually distinct", () => {
    const solidBlue = /(^|\s)bg-brand(\s|$)/;
    assert.match(button.primary, solidBlue, "primary is solid electric blue");
    assert.match(button.primary, /text-on-brand/);
    assert.doesNotMatch(button.outline, solidBlue, "outline is never solid");
    assert.match(button.outline, /bg-transparent/);
    assert.match(button.outline, /border-brand/);
    assert.match(button.outline, /text-brand-strong/);
    for (const neutral of [button.secondary, button.ghost]) assert.doesNotMatch(neutral, /brand/, "neutral levels don't use the accent");
    for (const b of Object.values(button)) assert.match(b, /\bpress\b/, "every button gives press feedback");
    assert.match(chip(true), /border-brand/);
    assert.doesNotMatch(chip(false), /brand/);
    assert.match(pill(true), /border-brand/, "a filter in use is tinted, like a selected chip");
    assert.doesNotMatch(pill(false), /brand/);
    assert.match(field, /focus:border-brand/);
  });

  test("a sign-up action is solid only when openings are confirmed, outlined otherwise", () => {
    const detail = readFileSync(new URL("../src/components/event-detail.tsx", import.meta.url), "utf8");
    assert.match(detail, /model\.action\.primary \? button\.primary : button\.outline/);
    assert.doesNotMatch(detail, /button\.secondary\} border-brand/, "no ad hoc outline styling left");
  });

  test("motion is restrained and respects reduced-motion settings", () => {
    // Card hover movement only when the user hasn't asked for reduced motion.
    assert.match(css, /@utility lift \{[\s\S]*?@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?translate: 0 -2px;/);
    // The card-to-page photo transition stops entirely for reduced motion.
    assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*::view-transition-group\(\*\),[\s\S]*?animation: none !important;/);
    assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?&:active:not\(:disabled\) \{\s*scale: none;/);
    assert.match(css, /:focus-visible \{\s*outline: 2px solid var\(--focus\);/);
  });

  test("Night Map: elevation comes from tone and shadow, never a colored glow", () => {
    assert.doesNotMatch(css, /--shadow-glow|--glow:/, "no blue glow on hover");
    assert.match(css, /@utility lift \{[\s\S]*?background-color: var\(--surface-lift\);/, "a hovered card lightens");
    assert.equal(token("raised"), "#12161d");
    assert.match(css, /--font-display: var\(--font-bricolage\)/, "headings have their own face");
  });

  test("the contour texture is one small committed file, colored by CSS", () => {
    const svg = readFileSync(new URL("../public/contours.svg", import.meta.url), "utf8");
    assert.ok(svg.length < 40_000, `${svg.length} bytes`);
    assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
    assert.match(css, /@utility contours \{[\s\S]*?mask: url\("\/contours.svg"\)/);
  });

  test("on cards, unconfirmed openings stay visible as quiet text; confirmed ones keep a colored chip", () => {
    const badge = readFileSync(new URL("../src/components/availability-badge.tsx", import.meta.url), "utf8");
    const quiet = /if \(quiet && view\.status === "unverified"\) \{([\s\S]*?)\n  \}/.exec(badge);
    assert.ok(quiet, "only the unverified state is quieted");
    assert.match(quiet[1], /\{view\.label\}/, "the unknown is still stated");
    assert.doesNotMatch(quiet[1], /rounded-full|bg-/, "but not as a chip");
    assert.match(badge, /open: \{ icon: CircleCheck, className: "bg-success-soft text-success" \}/, "confirmed openings keep their chip");
    const card = readFileSync(new URL("../src/components/event-card.tsx", import.meta.url), "utf8");
    assert.match(card, /<AvailabilityBadge view=\{availability\} quiet \/>/);
  });
});
