import type { ReactNode } from "react";

export interface SegOption<T extends string> {
  value: T;
  /** Text shown in the button (omit for icon-only buttons; then `title` is required). */
  label?: ReactNode;
  icon?: ReactNode;
  title?: string;
}

/**
 * The one button group used across the app (history mode, file layout,
 * review write/markdown, diff/call chain, graph scope). The active option is
 * highlighted in the accent colour.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  size = "md",
}: {
  options: SegOption<T>[];
  value: T;
  onChange: (v: T) => void;
  /** Accessible name of the group. */
  label: string;
  size?: "md" | "lg";
}) {
  return (
    <div className={`seg${size === "lg" ? " lg" : ""}`} role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={o.label ? undefined : o.title}
            className={`${on ? "on" : ""}${o.label ? "" : " ico"}`}
            title={o.title}
            onClick={() => onChange(o.value)}
          >
            {o.icon}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
