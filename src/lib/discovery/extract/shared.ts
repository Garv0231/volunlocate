import type { Candidate } from "@/lib/discovery/types";

/** A candidate with nothing known yet; extractors fill in what the source states. */
export function blankCandidate(sourceId: string, url: string, title: string): Candidate {
  return {
    sourceId,
    key: url,
    url,
    title,
    organizer: null,
    kind: "event",
    startsAt: null,
    endsAt: null,
    timeConfirmed: false,
    location: { name: null, address: null, city: null, zip: null, lat: null, lng: null, from: null, precision: null },
    text: "",
    minAge: null,
    recommendedMinAge: null,
    guardianRequiredUnder: null,
    ageEvidence: null,
    signupUrl: null,
    registration: { signal: "unknown", evidence: null },
    cancelled: false,
    imageUrl: null,
    conflicts: [],
  };
}

/** Links to the next page of a listing: <link rel="next">, or an anchor marked "next". */
export function nextPageLinks(html: string, resolve: (href: string) => string | null): string[] {
  const found = new Set<string>();
  const tags = html.match(/<(?:link|a)\b[^>]*>/gi) ?? [];
  for (const tag of tags) {
    const isNext = /\brel=["']?next\b/i.test(tag) || /\bclass=["'][^"']*\bnext\b[^"']*["']/i.test(tag);
    if (!isNext) continue;
    const href = /\bhref=["']([^"']+)["']/i.exec(tag)?.[1];
    const url = href ? resolve(href) : null;
    if (url) found.add(url);
  }
  return [...found];
}
