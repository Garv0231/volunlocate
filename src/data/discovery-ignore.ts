// Things automatic discovery finds that we've decided not to list, and why.
// A match is counted in the report as "ignored" and never proposed or sent to
// review again. Add a rule here instead of deleting a proposal over and over.

export interface IgnoreRule {
  sourceId: string;
  /** Tested against the candidate's title. */
  title: RegExp;
  reason: string;
}

export const IGNORED: IgnoreRule[] = [
  {
    sourceId: "trees-atlanta-calendar",
    title: /^project ambassador\b/i,
    reason:
      "a helper role (welcoming and checking in volunteers) attached to another project the same morning; the project itself is what's listed",
  },
  {
    sourceId: "trees-atlanta-calendar",
    title: /^volunteer training\b/i,
    reason:
      "a training session in a numbered course (e.g. \"Pruning 103\"), not a service project anyone can join; nobody has verified its prerequisites",
  },
];
