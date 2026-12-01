import { UserRound } from "lucide-react";
import { ageLabel, hasAgeInfo } from "@/lib/age";
import type { Opportunity } from "@/lib/types";

export function AgeLabel({
  event,
  plain = false,
}: {
  event: Pick<Opportunity, "minAge" | "maxAge" | "recommendedMinAge" | "ageNote">;
  /** Plain text with its icon (cards), instead of a chip. */
  plain?: boolean;
}) {
  const known = hasAgeInfo(event);
  if (plain) {
    return (
      <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${known ? "text-ink" : "text-muted"}`}>
        <UserRound aria-hidden className="size-3.5 text-subtle" />
        {ageLabel(event)}
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
        // Neutral either way: green is reserved for availability.
        known ? "bg-surface-muted text-ink" : "bg-surface-muted text-muted"
      }`}
    >
      <UserRound aria-hidden className="size-3.5" />
      {ageLabel(event)}
    </span>
  );
}
