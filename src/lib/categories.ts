export const CATEGORIES = [
  { id: "environment", label: "Environment" },
  { id: "hunger", label: "Food & hunger" },
  { id: "animals", label: "Animals" },
  { id: "education", label: "Tutoring" },
  { id: "seniors", label: "Seniors" },
  { id: "health", label: "Health" },
  { id: "community", label: "Community" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];

export function isCategoryId(value: string): value is CategoryId {
  return CATEGORIES.some((c) => c.id === value);
}

export function categoryLabel(id: CategoryId): string {
  return CATEGORIES.find((c) => c.id === id)?.label ?? id;
}
