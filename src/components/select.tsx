import { ChevronDown } from "lucide-react";

export function Select({
  label,
  value,
  onChange,
  options,
  disabled,
  active = false,
  title,
  describedBy,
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
  className?: string;
}) {
  const highlighted = active && !disabled;
  return (
    <label className={`relative block ${disabled ? "opacity-50" : ""} ${className}`} title={title}>
      <span className="sr-only">{label}</span>
      <select
        value={value}
        disabled={disabled}
        aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.value)}
        className={`h-10 w-full cursor-pointer appearance-none rounded-full border pr-9 pl-4 text-base font-medium sm:text-sm transition-colors disabled:cursor-not-allowed ${
          highlighted
            ? "border-brand/50 bg-brand-soft text-brand-strong"
            : "border-line bg-surface text-ink hover:border-muted/40"
        }`}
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
    </label>
  );
}
