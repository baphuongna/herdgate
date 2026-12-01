/*
 * Kit recipe 4 — Segmented: the one view switch (Workbench/Agents/Machines, Viewport/History/Live,
 * the Agents filter — blueprint §6.1 #4). Free base: `segmented-control` (already Free and in use).
 * `label` is required so the group always names itself; `kind="tabs"` when the segments switch a
 * panel, "radio" (the vendor default) when they pick a filter value.
 */
import { SegmentedControl, type SegmentOption, type SegmentedControlProps } from "@confluence/components/segmented-control/index";
import "@confluence/components/segmented-control/index.css";

export type { SegmentOption };

export type SegmentedProps<T extends string> = {
  /** Required accessible name of the group */
  label: string;
  options: readonly SegmentOption<T>[];
  value?: T;
  defaultValue?: T;
  onChange?: (value: T) => void;
  /** "radio" (default) or "tabs" when the segments switch panels */
  kind?: SegmentedControlProps<T>["kind"];
  size?: SegmentedControlProps<T>["size"];
  testId?: string;
};

export function Segmented<T extends string>({ label, options, value, defaultValue, onChange, kind = "radio", size = "sm", testId }: SegmentedProps<T>) {
  return (
    <span className="hv-segmented" data-testid={testId}>
      <SegmentedControl<T>
        aria-label={label}
        options={[...options]}
        value={value}
        defaultValue={defaultValue}
        onChange={onChange}
        kind={kind}
        size={size}
      />
    </span>
  );
}
