// Organizations that have agreed to be VolunLocate partners: they've said yes, in
// writing, to being named as one, and to telling us when their listing needs a change.
// Nothing else earns the label: not permission to use a photo, and not a friendly reply.
// Remove an entry as soon as the organization asks. This repository is public, so
// don't record anyone's name or email address here.

export interface Partner {
  /** Exactly as listings name the organizer. */
  organizer: string;
  /** "YYYY-MM-DD" the organization agreed. */
  since: string;
}

export const PARTNERS: readonly Partner[] = [
  // Agreed by email from its volunteer services department.
  { organizer: "LifeLine Animal Project", since: "2026-12-31" },
];

export function isPartner(organizer: string): boolean {
  return PARTNERS.some((p) => p.organizer === organizer);
}
