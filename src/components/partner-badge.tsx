import { Handshake } from "lucide-react";
import { isPartner } from "@/data/partners";

/** Marks a listing whose organization agreed to be a partner; nothing for any other. */
export function PartnerBadge({ organizer }: { organizer: string }) {
  if (!isPartner(organizer)) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-1 text-xs leading-none font-medium text-brand-strong">
      <Handshake aria-hidden className="size-3.5" />
      Partner
    </span>
  );
}
