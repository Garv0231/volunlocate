import type { Opportunity } from "@/lib/types";
import retired from "./retired-listings.json";

/**
 * Hand-curated listings that ended and were removed from src/data/catalog.ts, frozen
 * exactly as the site built them. Tests that used them as real examples (a Trees
 * Atlanta event hand-checked "open", a 12-and-up restoration, a listing whose
 * source says children need an adult) keep testing the same thing with them.
 */
export const RETIRED: readonly Opportunity[] = retired as Opportunity[];
