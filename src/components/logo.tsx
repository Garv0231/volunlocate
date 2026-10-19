import { Compass } from "lucide-react";
import { site } from "@/config/site";

export function Logo() {
  return (
    <span className="flex items-center gap-2 text-[15px] font-semibold tracking-tight text-ink">
      <span className="grid size-8 place-items-center rounded-xl bg-brand text-on-brand">
        <Compass aria-hidden className="size-[18px]" strokeWidth={2.25} />
      </span>
      {site.name}
    </span>
  );
}
