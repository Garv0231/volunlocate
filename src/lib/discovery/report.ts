import type { DiscoveryResult, SourceRun } from "@/lib/discovery/pipeline";
import type { Candidate, DiscoveryState, FieldState, Issue, SourceOutcome } from "@/lib/discovery/types";
import { formatLongDate, formatTimeRange } from "@/lib/time";

// The discovery run as a report a person can act on without reading logs: what
// was read, what's proposed and on what evidence, what needs a person and why,
// and which sources are in trouble.

export interface DiscoverySummary {
  checkedAt: string;
  proposed: number;
  updated: number;
  removed: number;
  /** Candidates and program names a person needs to look at. */
  review: number;
  /** Sources that failed, were blocked, changed shape or were only partly read. */
  sourcesNeedingAttention: number;
}

const iso = (date: Date) => date.toISOString().replace(/\.\d{3}Z$/, "Z");

/**
 * Text taken from a web page, made safe to show in a pull request or issue: one
 * line, limited length, and no Markdown, HTML or @-mentions of its own.
 */
export function plain(text: string | null | undefined, max = 200): string {
  const line = (text ?? "").replace(/\s+/g, " ").trim();
  const cut = line.length > max ? `${line.slice(0, max - 1)}…` : line;
  return cut.replace(/[\\`*_{}[\]()<>#|!~]/g, "\\$&").replace(/@/g, "@\u200b");
}

/** A URL from a page, shown as plain text that can't break out of the line. */
const link = (url: string) => url.replace(/[\s<>`]/g, (ch) => encodeURIComponent(ch));

function when(c: Candidate, timeZone: string): string {
  if (!c.startsAt) return "no date";
  const start = new Date(c.startsAt);
  const date = formatLongDate(start, timeZone);
  return c.timeConfirmed ? `${date}, ${formatTimeRange(start, c.endsAt ? new Date(c.endsAt) : null, timeZone)}` : `${date} (time not confirmed)`;
}

const where = (c: Candidate) => plain([...new Set([c.location.name, c.location.address ?? c.location.city].filter(Boolean))].join(", ")) || "location not stated";

export function outcomeLabel(outcome: SourceOutcome): string {
  switch (outcome.status) {
    case "ok":
      return "read";
    case "incomplete":
      return `partly read: ${plain(outcome.reason, 300)}`;
    case "changed":
      return `page changed: ${plain(outcome.reason, 300)}`;
    case "failed":
      return outcome.kind === "robots-disallowed"
        ? `not permitted by robots.txt (${outcome.message})`
        : outcome.kind === "blocked"
          ? `blocked by the site (${outcome.message})`
          : `failed (${outcome.message})`;
  }
}

const count = (run: SourceRun, kind: string) => run.judged.filter((j) => j.decision.kind === kind).length;

function fieldLine(fields: Record<string, FieldState>): string {
  const group = (state: FieldState) => Object.entries(fields).filter(([, s]) => s === state).map(([name]) => name);
  return (["found", "missing", "unverified"] as const)
    .map((state) => (group(state).length ? `${state}: ${group(state).join(", ")}` : null))
    .filter(Boolean)
    .join("; ");
}

const issueText = (issues: Issue[]) => issues.map((i) => i.message).join("; ");

export function summarize(result: DiscoveryResult, now: Date): DiscoverySummary {
  const all = result.runs.flatMap((r) => r.judged);
  return {
    checkedAt: iso(now),
    proposed: all.filter((j) => j.decision.kind === "proposed").length,
    updated: all.filter((j) => j.decision.kind === "updated").length,
    removed: result.removed.length,
    review: all.filter((j) => j.decision.kind === "review").length + result.watches.reduce((n, w) => n + w.unknown.length, 0) + result.flaggedMissing.length,
    sourcesNeedingAttention: [...result.runs.map((r) => r.outcome), ...result.watches.map((w) => w.outcome)].filter((o) => o.status !== "ok").length,
  };
}

export function buildDiscoveryReport(result: DiscoveryResult, previousState: DiscoveryState, now: Date, timeZone: string): string {
  const s = summarize(result, now);
  const lines: string[] = [];
  const section = (title: string, items: string[], empty: string) => {
    lines.push(`### ${title} (${items.length})`, "", ...(items.length ? items : [`_${empty}_`]), "");
  };
  const total = result.runs.length + result.watches.length;

  lines.push(
    `## Discovery run, ${s.checkedAt}`,
    "",
    `Read ${total - s.sourcesNeedingAttention} of ${total} sources completely. ${s.proposed} new listing(s) proposed; ${s.updated} updated; ${s.removed} removed; ${s.review} item(s) need a person; ${s.sourcesNeedingAttention} source(s) need attention.`,
    "",
    "Nothing here is published until the pull request is merged. Proposed listings never claim open sign-up: availability is \"not confirmed\" unless the source says outright that an event is full or not open yet.",
    "",
    "### Sources",
    "",
    "| Source | Result | Pages | Found | Proposed | Updated | Unchanged | Duplicates | Rejected | Review | Ignored | Not relevant |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
  );
  for (const run of result.runs) {
    const o = run.outcome;
    const pages = o.status === "ok" || o.status === "incomplete" ? o.pages : 0;
    const found = o.status === "ok" || o.status === "incomplete" ? o.found : 0;
    lines.push(
      `| [${run.source.name}](${run.source.url})${run.source.mode === "review-only" ? " (review-only)" : ""} | ${outcomeLabel(o).replace(/\|/g, "/")} | ${pages} | ${found} | ${count(run, "proposed")} | ${count(run, "updated")} | ${count(run, "unchanged")} | ${count(run, "duplicate")} | ${count(run, "rejected")} | ${count(run, "review")} | ${count(run, "ignored")} | ${count(run, "not-relevant")} |`,
    );
  }
  lines.push("");

  const proposed: string[] = [];
  const updated: string[] = [];
  const review: string[] = [];
  const duplicates: string[] = [];
  const rejected = new Map<string, string[]>();
  const ignored = new Map<string, number>();
  const irrelevant = new Map<string, number>();
  for (const run of result.runs) {
    for (const { candidate: c, decision } of run.judged) {
      const head = `**${plain(c.title)}** (${run.source.name}): ${when(c, timeZone)} · ${where(c)}`;
      switch (decision.kind) {
        case "proposed": {
          const l = decision.listing;
          proposed.push(
            [
              `- ${head}`,
              `  - Listed as "${plain(l.title)}", ID \`${l.id}\`, page: ${link(c.url)}`,
              ...(l.locationPrecision === "area"
                ? [`  - Location: approximate, shown as "${plain(l.city)}": the map point is ${plain(l.locationSource ?? "")}`]
                : l.locationPrecision === "undisclosed"
                  ? [`  - Location: not announced, shown as "${plain(l.city)}" with no distance: ${plain(l.locationNote ?? "", 400)}`]
                  : []),
              `  - Sign-up: ${link(l.signup.url)}${c.signupUrl ? "" : " (the source links no form, so the event page is used)"}`,
              `  - Availability shown: ${l.availability.status === "unverified" ? '"Openings not confirmed"' : `"${l.availability.status}"`}: ${l.availability.detail}`,
              `  - Ages: ${l.minAge === null ? "no minimum stated" : l.minAge === 0 ? "all ages" : `${l.minAge}+`}${l.guardianRequiredUnder ? `, under ${l.guardianRequiredUnder} with an adult` : ""}${l.recommendedMinAge ? `, recommended ${l.recommendedMinAge}+` : ""}${c.ageEvidence ? `. Source wording: "${plain(c.ageEvidence, 300)}"` : l.ageNote ? `. Age note shown: "${plain(l.ageNote, 400)}"` : " (not stated)"}`,
              `  - Fields: ${fieldLine(decision.fields)}`,
            ].join("\n"),
          );
          break;
        }
        case "updated":
          updated.push(`- ${head}: \`${decision.listing.id}\` changed: ${decision.changes.join(", ")}`);
          break;
        case "review":
          review.push(`- ${head}\n  - Why: ${plain(issueText(decision.issues), 600)}\n  - Page: ${link(c.url)}`);
          break;
        case "duplicate":
          duplicates.push(
            `- ${head}: already listed as "${plain(decision.match.ofTitle)}" (\`${plain(decision.match.ofId, 120)}\`), ${plain(decision.match.how, 300)}${decision.match.renamed ? ". **The source's title differs: check whether the listing needs renaming.**" : ""}`,
          );
          break;
        case "rejected":
          for (const issue of decision.issues) {
            rejected.set(issue.code, [...(rejected.get(issue.code) ?? []), `- ${head}: ${plain(issue.message, 400)}`]);
          }
          break;
        case "ignored":
          ignored.set(decision.reason, (ignored.get(decision.reason) ?? 0) + 1);
          break;
        case "not-relevant":
          irrelevant.set(`${run.source.name}: ${decision.reason}`, (irrelevant.get(`${run.source.name}: ${decision.reason}`) ?? 0) + 1);
          break;
        case "unchanged":
          break;
      }
    }
  }
  for (const w of result.watches) {
    for (const name of w.unknown) {
      review.push(`- **${plain(name)}** (${w.watch.name}): a program name that isn't in the catalog or the known list\n  - Why: a new ongoing role is never listed automatically; check the page and either add it or add the name to \`known\`\n  - Page: ${w.watch.url}`);
    }
  }
  for (const entry of result.flaggedMissing) {
    review.push(`- **${entry.listing.title}** (\`${entry.listing.id}\`): its source loaded fine but no longer shows it\n  - Why: it may have been cancelled or moved. It stays listed for now and is removed if the next run doesn't find it either\n  - Page: ${entry.listing.sourceUrl}`);
  }

  section("Proposed listings", proposed, "Nothing new to propose.");
  section("Changes to collected listings", updated, "No changes.");
  section(
    "Removed from collected listings",
    result.removed.map((r) => `- **${r.entry.listing.title}** (\`${r.entry.listing.id}\`): ${r.reason}`),
    "Nothing removed.",
  );
  section("Needs manual review", review, "Nothing needs review.");
  section("Duplicates not added", duplicates, "No duplicates found.");
  const rejectedItems = [...rejected].flatMap(([code, items]) => [`**${code}** (${items.length})`, ...items, ""]);
  lines.push(`### Rejected (${[...rejected.values()].reduce((n, i) => n + i.length, 0)})`, "", ...(rejectedItems.length ? rejectedItems : ["_Nothing rejected._", ""]));
  lines.push(
    "<details><summary>Ignored by rule and not relevant</summary>",
    "",
    ...[...ignored].map(([reason, n]) => `- ${n} ignored: ${reason}`),
    ...[...irrelevant].map(([reason, n]) => `- ${n} from ${reason}`),
    ...(ignored.size + irrelevant.size ? [] : ["- None."]),
    "",
    "</details>",
    "",
  );

  const health: string[] = [];
  const describe = (name: string, url: string, id: string, outcome: SourceOutcome) => {
    if (outcome.status === "ok") {
      const before = previousState.sources[id];
      if (before && before.status !== "ok") health.push(`- **${name}** is readable again (it was ${before.status} since ${before.since}).`);
      return;
    }
    const since = result.state.sources[id]?.since;
    health.push(`- **${name}** (${url}): ${outcomeLabel(outcome)}${since ? `. In this state since ${since}` : ""}. Its existing listings were left untouched.`);
  };
  for (const run of result.runs) describe(run.source.name, run.source.url, run.source.id, run.outcome);
  for (const w of result.watches) describe(w.watch.name, w.watch.url, w.watch.id, w.outcome);
  section("Source health", health, "Every source was read without problems.");
  return lines.join("\n");
}

/** Page text made safe for one line of a commit message: no mentions or issue links. */
function commitText(text: string | null | undefined, max = 120): string {
  const line = (text ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  const cut = line.length > max ? `${line.slice(0, max - 1)}…` : line;
  return cut.replace(/[@#]/g, "$&​");
}

/**
 * The commit message for a discovery run's changes: a subject that counts them, then
 * one line per listing added, changed, flagged or removed (with its source and the
 * reason), and each source that wasn't read completely. So the history of
 * collected.json says what changed and why without opening the run.
 */
export function discoveryCommitMessage(result: DiscoveryResult, timeZone: string, runUrl?: string): string {
  const added: string[] = [];
  const updated: string[] = [];
  for (const run of result.runs) {
    for (const { candidate, decision } of run.judged) {
      if (decision.kind === "proposed") {
        added.push(`- ${decision.listing.id}: ${commitText(decision.listing.title)}, ${commitText(when(candidate, timeZone))} (from ${run.source.id})`);
      } else if (decision.kind === "updated") {
        updated.push(`- ${decision.listing.id}: ${decision.changes.join(", ")} (from ${run.source.id})`);
      }
    }
  }
  const removed = result.removed.map((r) => `- ${r.entry.listing.id}: ${commitText(r.reason)}`);
  const flagged = result.flaggedMissing.map((e) => `- ${e.listing.id} (from ${e.discovery.sourceId})`);
  const attention = [
    ...result.runs.map((r) => [r.source.id, r.outcome] as const),
    ...result.watches.map((w) => [w.watch.id, w.outcome] as const),
  ]
    .filter(([, o]) => o.status !== "ok")
    .map(([id, o]) => `- ${id}: ${commitText(outcomeLabel(o).replace(/\\(.)/g, "$1"), 200)}`);

  const counts = [
    added.length && `add ${added.length}`,
    updated.length && `update ${updated.length}`,
    removed.length && `remove ${removed.length}`,
  ].filter(Boolean);
  const subject = counts.length
    ? `Discovery: ${counts.join(", ")} collected listing${added.length + updated.length + removed.length === 1 ? "" : "s"}`
    : flagged.length
      ? `Discovery: flag ${flagged.length} listing${flagged.length === 1 ? "" : "s"} the source no longer shows`
      : "Discovery: record source health (no listing changes)";

  const lines = [subject, ""];
  const block = (title: string, items: string[]) => {
    if (items.length) lines.push(`${title}:`, ...items, "");
  };
  block("Added", added);
  block("Updated", updated);
  block("Removed", removed);
  block("Not shown by their source this run (removed if still missing next run)", flagged);
  block("Sources not read completely (nothing of theirs was flagged or removed)", attention);
  if (runUrl) lines.push(`Automatic discovery: ${runUrl}`, "");
  return `${lines.join("\n").trimEnd()}\n`;
}
