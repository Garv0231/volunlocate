import { CircleCheck, CircleHelp, CircleSlash, Clock } from "lucide-react";
import type { AvailabilityView } from "@/lib/availability";
import type { AvailabilityStatus } from "@/lib/types";

const STYLES: Record<AvailabilityStatus, { icon: typeof CircleCheck; className: string }> = {
  open: { icon: CircleCheck, className: "bg-brand-soft text-brand-strong" },
  waitlist: { icon: Clock, className: "bg-surface-muted text-ink" },
  "not-yet-open": { icon: Clock, className: "bg-surface-muted text-ink" },
  full: { icon: CircleSlash, className: "bg-warn-soft text-warn" },
  "none-listed": { icon: CircleSlash, className: "bg-warn-soft text-warn" },
  unverified: { icon: CircleHelp, className: "bg-surface-muted text-muted" },
};

export function AvailabilityBadge({ view }: { view: Pick<AvailabilityView, "status" | "label"> }) {
  const { icon: Icon, className } = STYLES[view.status];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${className}`}>
      <Icon aria-hidden className="size-3.5" />
      {view.label}
    </span>
  );
}
