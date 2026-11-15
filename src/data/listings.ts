// Everything the site lists: the hand-curated catalog plus the listings accepted
// from automatic discovery. Curated listings come first.

import { CATALOG } from "@/data/catalog";
import { COLLECTED } from "@/data/collected";
import type { Opportunity } from "@/lib/types";

export const LISTINGS: Opportunity[] = [...CATALOG, ...COLLECTED];
