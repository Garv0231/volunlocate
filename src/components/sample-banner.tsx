import { Info } from "lucide-react";

export function SampleBanner() {
  return (
    <div className="border-b border-line bg-warn-soft text-warn">
      <p className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2 text-xs font-medium sm:px-6 sm:text-sm">
        <Info aria-hidden className="size-4 shrink-0" />
        Preview: every listing shown is a sample with fictional organizers, not a real opportunity.
      </p>
    </div>
  );
}
