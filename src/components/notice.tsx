import { AlertTriangle, Info } from "lucide-react";

/**
 * An inline message. "warn" is for things that need attention (a cancelled event,
 * storage that isn't working); "info" is neutral. Blue is never used here: it's
 * reserved for things you can act on.
 */
export function Notice({
  tone = "warn",
  role,
  className = "",
  children,
}: {
  tone?: "warn" | "info";
  /** Pass "status" when the message can appear after the page has loaded. */
  role?: "status";
  className?: string;
  children: React.ReactNode;
}) {
  const Icon = tone === "warn" ? AlertTriangle : Info;
  return (
    <div
      role={role}
      className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${
        tone === "warn" ? "border-warn/30 bg-warn-soft text-warn" : "border-line bg-surface-muted text-ink"
      } ${className}`}
    >
      <Icon aria-hidden className={`mt-0.5 size-4 shrink-0 ${tone === "info" ? "text-muted" : ""}`} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
