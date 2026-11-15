// Turns an HTML page into normalized plain text so evidence phrases can be
// matched regardless of markup, entities, curly quotes, dashes or whitespace.

const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "-",
  mdash: "-",
  rsquo: "'",
  lsquo: "'",
  ldquo: '"',
  rdquo: '"',
  hellip: "...",
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : match;
    }
    return NAMED[code.toLowerCase()] ?? match;
  });
}

/** Lowercase, single-spaced text with typographic quotes and dashes flattened. */
export function normalizeText(text: string): string {
  return text
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[‐-―−]/g, "-")
    .replace(/[\s ​﻿]+/g, " ")
    .trim()
    .toLowerCase();
}

export function htmlToText(html: string): string {
  const stripped = html
    .replace(/<(script|style|noscript|template|svg)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ");
  return normalizeText(decodeEntities(stripped));
}

/** Whether normalized page text contains a phrase (compared the same normalized way). */
export function containsPhrase(pageText: string, phrase: string): boolean {
  return pageText.includes(normalizeText(phrase));
}

/**
 * Readable text from HTML with its case kept, one line per block element, for
 * extracting names, dates and sentences (htmlToText is for phrase matching).
 */
export function htmlToLines(html: string): string[] {
  const text = html
    .replace(/<(script|style|noscript|template|svg)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6]|tr|td|dd|dt|section|article)>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  return decodeEntities(text)
    .split("\n")
    .map((line) => line.replace(/[\s\u00a0\u200b\ufeff]+/g, " ").trim())
    .filter(Boolean);
}
