import type { VolunteerEvent } from "@/lib/types";

type AgeFields = Pick<VolunteerEvent, "minAge" | "maxAge">;

export const AGE_NOT_LISTED = "Age requirement not listed";

export function ageLabel({ minAge, maxAge }: AgeFields): string {
  if (minAge !== null && maxAge !== null) return `Ages ${minAge}–${maxAge}`;
  if (minAge !== null) return `Ages ${minAge}+`;
  if (maxAge !== null) return `Ages ${maxAge} and under`;
  return AGE_NOT_LISTED;
}

export function hasAgeInfo({ minAge, maxAge }: AgeFields): boolean {
  return minAge !== null || maxAge !== null;
}

// Events without age info are kept: the student checks the signup page.
export function isAgeEligible({ minAge, maxAge }: AgeFields, age: number): boolean {
  if (minAge !== null && age < minAge) return false;
  if (maxAge !== null && age > maxAge) return false;
  return true;
}
