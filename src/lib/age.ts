import type { Opportunity } from "@/lib/types";

type AgeFields = Pick<Opportunity, "minAge" | "maxAge"> &
  Partial<Pick<Opportunity, "recommendedMinAge" | "ageNote">>;

export const AGE_NOT_LISTED = "Age requirement not listed";

export function ageLabel({ minAge, maxAge, recommendedMinAge, ageNote }: AgeFields): string {
  if (minAge === 0 && maxAge === null) return "All ages";
  if (minAge !== null && maxAge !== null) return `Ages ${minAge}–${maxAge}`;
  if (minAge !== null) return `Ages ${minAge}+`;
  if (maxAge !== null) return `Ages ${maxAge} and under`;
  if (recommendedMinAge != null) return `Recommended ${recommendedMinAge}+`;
  if (ageNote) return "See age details";
  return AGE_NOT_LISTED;
}

export function hasAgeInfo(fields: AgeFields): boolean {
  return ageLabel(fields) !== AGE_NOT_LISTED;
}

/** "Under 16 needs a parent" for listings that require a parent or guardian on site. */
export function guardianLabel(guardianRequiredUnder: number | null): string | null {
  return guardianRequiredUnder === null ? null : `Under ${guardianRequiredUnder} needs a parent`;
}

export const CHILDREN_NEED_ADULT = "Children need an adult (age not stated)";

/**
 * The adult-supervision label for cards and details: the precise age rule when the
 * source gives one, otherwise the source's unspecified "children need an adult".
 */
export function supervisionLabel(
  event: Pick<Opportunity, "guardianRequiredUnder" | "childrenNeedAdult">,
): string | null {
  return guardianLabel(event.guardianRequiredUnder) ?? (event.childrenNeedAdult ? CHILDREN_NEED_ADULT : null);
}

// Listings without a minimum age are kept: the student checks the signup page.
// Recommended ages are guidance only and never exclude anyone.
export function isAgeEligible({ minAge, maxAge }: AgeFields, age: number): boolean {
  if (minAge !== null && age < minAge) return false;
  if (maxAge !== null && age > maxAge) return false;
  return true;
}
