import { CATALOG } from "@/data/catalog";
import type { Opportunity } from "@/lib/types";

/**
 * The catalog with Meals by Grace's hand checks as they were in October 2026. Tests that
 * replay the October and November calendars need those dates; the real ones move forward
 * with every re-check. Thursday delivery was added on December 31, so it isn't in it.
 */
const CHECKED: Record<string, Pick<Opportunity, "availability" | "lastVerifiedAt">> = {
  "meals-by-grace-sunday-delivery": {
    lastVerifiedAt: "2026-10-18",
    availability: {
      status: "open",
      checkedAt: "2026-10-19",
      detail: "The calendar showed the next Sunday service (October 25) open for registration.",
    },
  },
  "meals-by-grace-pantry": {
    lastVerifiedAt: "2026-10-18",
    availability: {
      status: "open",
      checkedAt: "2026-10-19",
      detail: "The calendar had Pantry Service and Pantry Prep shifts open for registration in late October; some Stock Pantry shifts were full.",
    },
  },
};

export const OCTOBER_CATALOG: Opportunity[] = CATALOG.filter((o) => o.id !== "meals-by-grace-thursday-delivery").map((o) => ({ ...o, ...CHECKED[o.id] }));
