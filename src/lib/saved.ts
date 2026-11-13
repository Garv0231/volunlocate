import { compareByDate, isCurrent } from "@/lib/opportunities";
import type { DatedOpportunity, OngoingOpportunity, Opportunity } from "@/lib/types";

// What the Saved page shows. Saved IDs live in this browser (see favorites.ts);
// a listing is shown only while it would also be shown on the homepage.

export interface SavedView {
  /** Dated events that haven't ended, soonest first. */
  events: DatedOpportunity[];
  /** Ongoing roles that are still current, by title. */
  ongoing: OngoingOpportunity[];
  /** Saved listings that are still in the catalog but aren't shown: ended events, or roles not re-verified recently. */
  ended: Opportunity[];
  /** Saved IDs that aren't in the catalog any more. */
  missing: string[];
  /** Every saved ID that isn't shown, for "Clear". */
  hiddenIds: string[];
}

export function savedView(ids: readonly string[], catalog: readonly Opportunity[], now: Date): SavedView {
  const byId = new Map(catalog.map((o) => [o.id, o]));
  const events: DatedOpportunity[] = [];
  const ongoing: OngoingOpportunity[] = [];
  const ended: Opportunity[] = [];
  const missing: string[] = [];
  for (const id of new Set(ids)) {
    const o = byId.get(id);
    if (!o) missing.push(id);
    else if (!isCurrent(o, now)) ended.push(o);
    else if (o.kind === "event") events.push(o);
    else ongoing.push(o);
  }
  events.sort((a, b) => compareByDate(a, b) || a.title.localeCompare(b.title));
  ongoing.sort((a, b) => a.title.localeCompare(b.title));
  return { events, ongoing, ended, missing, hiddenIds: [...ended.map((o) => o.id), ...missing] };
}

/**
 * Why some saved listings aren't shown, e.g. "1 saved event has ended." Null when
 * everything saved is shown. Ended events are named as ended; anything else (a
 * removed listing, or a role not re-verified in 90 days) is "no longer listed".
 */
export function hiddenSummary(view: SavedView): string | null {
  const past = view.ended.filter((o) => o.kind === "event").length;
  const gone = view.hiddenIds.length - past;
  const parts: string[] = [];
  if (past > 0) parts.push(`${past} saved ${past === 1 ? "event has" : "events have"} ended.`);
  if (gone > 0) {
    parts.push(
      `${gone} ${past > 0 ? "other" : "saved"} ${gone === 1 ? "opportunity is" : "opportunities are"} no longer listed.`,
    );
  }
  return parts.length ? parts.join(" ") : null;
}
