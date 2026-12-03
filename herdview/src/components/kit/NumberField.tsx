/*
 * Kit recipe 15 — NumberField: a bounded number with steppers (font size, line height, limits).
 * Free base: `number-input`. Values outside [min, max] are clamped before they reach the caller,
 * and an empty field reports nothing, so a preference can never be stored as NaN.
 */
import { NumberInput } from "@confluence/components/number-input/index";
import "@confluence/components/number-input/index.css";

export type NumberFieldProps = {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  /** Show the label above the field (default: accessible name only, the SettingRow shows it) */
  showLabel?: boolean;
  id?: string;
  testId?: string;
};

/** Clamp into [min, max]; a non-finite value falls back to `min`. */
export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function NumberField({ label, value, onChange, min, max, step = 1, unit, showLabel = false, id, testId }: NumberFieldProps) {
  return (
    <span className="hv-number-field" data-testid={testId}>
      <NumberInput
        id={id}
        size="sm"
        value={value}
        min={min}
        max={max}
        step={step}
        unit={unit}
        {...(showLabel ? { label } : { "aria-label": label })}
        onValueChange={(next) => {
          if (next != null) onChange(clampNumber(next, min, max));
        }}
      />
    </span>
  );
}
