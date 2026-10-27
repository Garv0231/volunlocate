import { Compass } from "lucide-react";
import { site } from "@/config/site";

export function Logo() {
  return (
    <span className="flex items-center gap-2.5 text-base font-semibold tracking-tight text-ink">
      <span className="grid size-8 place-items-center rounded-[10px] bg-brand text-on-brand shadow-[inset_0_1px_0_rgb(255_255_255/0.25)]">
        <Compass aria-hidden className="size-[18px]" strokeWidth={2.5} />
      </span>
      {site.name}
    </span>
  );
}
