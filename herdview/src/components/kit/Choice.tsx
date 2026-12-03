/*
 * Kit recipe 14 — Choice: on/off and pick-one controls (blueprint §13.5). `Switch` for a boolean,
 * `ToggleGroup` for 2–5 visible options (theme, density, cursor). Free bases: `switch`,
 * `toggle-group`. Both require an accessible name.
 */
import { Switch as FreeSwitch } from "@confluence/components/switch/index";
import "@confluence/components/switch/index.css";
import { ToggleGroup as FreeToggleGroup, type ToggleGroupItem } from "@confluence/components/toggle-group/index";
import "@confluence/components/toggle-group/index.css";

export type SwitchProps = {
  /** Accessible name; shown next to the switch when `showLabel` */
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  showLabel?: boolean;
  disabled?: boolean;
  id?: string;
  testId?: string;
};

export function Switch({ label, checked, onChange, showLabel = false, disabled, id, testId }: SwitchProps) {
  return (
    <FreeSwitch
      id={id}
      size="sm"
      placement="end"
      checked={checked}
      disabled={disabled}
      onChange={(event) => onChange(event.currentTarget.checked)}
      {...(showLabel ? { label } : { "aria-label": label })}
      {...(testId != null ? { "data-testid": testId } : {})}
    />
  );
}

export type ChoiceOption<T extends string> = {
  value: T;
  label: string;
  disabled?: boolean;
  /** Test hook on the option's label; a click on it presses the option (kept for older UI suites). */
  testId?: string;
};

export type ToggleGroupProps<T extends string> = {
  label: string;
  options: readonly ChoiceOption<T>[];
  value: T;
  onChange: (value: T) => void;
  testId?: string;
};

/** Pick exactly one: pressing the selected item again keeps it (a setting is never "none"). */
export function ToggleGroup<T extends string>({ label, options, value, onChange, testId }: ToggleGroupProps<T>) {
  const items: ToggleGroupItem<T>[] = options.map((option) => ({
    value: option.value,
    label: option.testId != null ? <span data-testid={option.testId}>{option.label}</span> : option.label,
    disabled: option.disabled,
  }));
  return (
    <span className="hv-toggle-group" data-testid={testId}>
      <FreeToggleGroup<T>
        type="single"
        variant="tray"
        size="sm"
        aria-label={label}
        items={items}
        value={value}
        onChange={(next) => {
          if (next != null) onChange(next);
        }}
      />
    </span>
  );
}
