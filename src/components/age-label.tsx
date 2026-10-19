import { UserRound } from "lucide-react";
import { ageLabel, hasAgeInfo } from "@/lib/age";
import type { Opportunity } from "@/lib/types";

export function AgeLabel({
  event,
}: {
  event: Pick<Opportunity, "minAge" | "maxAge" | "recommendedMinAge" | "ageNote">;
}) {
  const known = hasAgeInfo(event);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
        known ? "bg-brand-soft text-brand-strong" : "bg-surface-muted text-muted"
      }`}
    >
      <UserRound aria-hidden className="size-3.5" />
      {ageLabel(event)}
    </span>
  );
}
