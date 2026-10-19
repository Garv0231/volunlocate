import { ChevronDown } from "lucide-react";

export function Select({
  label,
  value,
  onChange,
  options,
  disabled,
  title,
  className = "",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  disabled?: boolean;
  title?: string;
  className?: string;
}) {
  return (
    <label className={`relative block ${disabled ? "opacity-50" : ""} ${className}`} title={title}>
      <span className="sr-only">{label}</span>
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full cursor-pointer appearance-none rounded-full border border-line bg-surface pr-9 pl-4 text-base font-medium text-ink sm:text-sm transition-colors hover:border-muted/40 disabled:cursor-not-allowed"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted"
      />
    </label>
  );
}
