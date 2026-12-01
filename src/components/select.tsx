import { ChevronDown, type LucideIcon } from "lucide-react";
import { pill } from "@/components/ui";

// A native <select> (so it works with every keyboard, screen reader and phone
// picker), styled two ways: a full-width field (the filter sheet, the hour log)
// or, in the desktop toolbar, a pill sized to its value with an optional icon.
export function Select({
  label,
  value,
  onChange,
  options,
  disabled,
  active = false,
  title,
  describedBy,
  showLabel = false,
  variant = "field",
  icon: Icon,
  className = "",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  disabled?: boolean;
  /** The value differs from the default, so the control is tinted to show it's in use. */
  active?: boolean;
  title?: string;
  /** Id of visible text explaining the control, e.g. why it's disabled. */
  describedBy?: string;
  /** Show the label above the control (in the filter sheet) instead of only to screen readers. */
  showLabel?: boolean;
  variant?: "field" | "pill";
  /** Pills only: an icon before the value. */
  icon?: LucideIcon;
  className?: string;
}) {
  const highlighted = active && !disabled;
  const isPill = variant === "pill";
  return (
    <label className={`${isPill ? "inline-block" : "block"} ${disabled ? "opacity-50" : ""} ${className}`} title={title}>
      <span className={showLabel ? "label-mono mb-1.5 block text-subtle" : "sr-only"}>{label}</span>
      <span className="relative block">
        {isPill && Icon && (
          <Icon
            aria-hidden
            className={`pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 ${
              highlighted ? "text-brand-strong" : "text-subtle"
            }`}
          />
        )}
        <select
          value={value}
          disabled={disabled}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.value)}
          className={
            isPill
              ? `${pill(highlighted)} pr-9 ${Icon ? "pl-10" : "pl-4"}`
              : `h-11 w-full cursor-pointer appearance-none rounded-xl border pr-9 pl-3.5 text-base font-medium transition-colors disabled:cursor-not-allowed sm:h-10 sm:text-sm ${
                  highlighted
                    ? "border-brand/70 bg-brand-soft text-brand-strong"
                    : "border-line-control bg-surface-muted text-ink hover:border-line-control-hover"
                }`
          }
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden
          className={`pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 ${
            highlighted ? "text-brand-strong" : "text-muted"
          }`}
        />
      </span>
    </label>
  );
}
