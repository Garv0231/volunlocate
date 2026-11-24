import { section, stripTags } from "@/lib/discovery/html";
import { htmlToLines } from "@/lib/source-check/text";

// An event's own page, read only for the full description that the source's
// calendar cuts short (Chattahoochee Riverkeeper: the calendar's JSON-LD stops
// after a sentence or two, before the site and youth rules). Dates, times and
// sign-up still come from the calendar; this adds text and nothing else.

export type EventPageText =
  | { recognized: true; title: string; text: string }
  | { recognized: false; reason: string };

export function extractEventPageText(html: string, contentClass: string, endMarker: string): EventPageText {
  const title = stripTags(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1] ?? "");
  const body = section(html, contentClass, [endMarker]);
  if (!title || !body) {
    return { recognized: false, reason: "the event page no longer has the expected title and description blocks" };
  }
  // Inline styles and scripts aren't page text, nor is the tag the end marker cut through.
  const text = htmlToLines(body.replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, "").replace(/<[^>]*$/, "")).join("\n");
  if (!text.trim()) return { recognized: false, reason: "the event page's description block is empty" };
  return { recognized: true, title, text };
}
