// Listings found by automatic discovery (`npm run catalog:discover`) and accepted
// through a reviewed pull request. The file is written by the discovery run, not
// by hand: to stop listing something, add a rule to discovery-ignore.ts (or fix
// the source's rules in discovery-sources.ts) and let the next run remove it.
// Every entry passes the same data-quality rules as the curated catalog.

import collected from "@/data/collected.json";
import type { CollectedEntry, CollectedFile } from "@/lib/discovery/types";
import type { Opportunity } from "@/lib/types";

export const COLLECTED_ENTRIES: CollectedEntry[] = (collected as unknown as CollectedFile).listings;
export const COLLECTED: Opportunity[] = COLLECTED_ENTRIES.map((entry) => entry.listing);
