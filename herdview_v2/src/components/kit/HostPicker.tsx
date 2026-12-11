/*
 * Kit HostPicker: adapts the base `select` (`@tavrix/components/select`; the base `combobox` item is a minified
 * reconstruction with no typed export, so it is not used). The select already does the list, keys, check and
 * type-ahead; what it cannot know is a host: a name, a connection state and an address that is never a token. This
 * file maps `HostChoice` to `SelectOption` (`hostOptions`) and draws the state as a dot before the name.
 */
"use client";

import { Badge } from "@tavrix/components/badge";
import { Select } from "@tavrix/components/select";
import { useMemo } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import type { MachineNodeState } from "../../lib/client/explorer-model.ts";
import { MACHINE_LOOK, hostOptions, type HostChoice } from "./model.ts";

export interface HostPickerProps {
  hosts: readonly HostChoice[];
  value: string | null;
  onChange: (hostId: string) => void;
  /** Translated connection-state words, one per state. */
  words: Readonly<Record<MachineNodeState, string>>;
  label: string;
  placeholder: string;
  disabled?: boolean;
  /** Shown under the field in place of the hint, marks it invalid. */
  error?: string;
}

export function HostPicker({ hosts, value, onChange, words, label, placeholder, disabled, error }: HostPickerProps) {
  const options = useMemo(
    () =>
      hostOptions(hosts, words).map(({ state, ...option }) => {
        const look = MACHINE_LOOK[state];
        return { ...option, icon: <Badge tone={look.tone} dot live={look.live} role="img" aria-label={words[state]} /> };
      }),
    [hosts, words],
  );
  return (
    <div data-testid={TESTID.kit.hostPicker}>
      <Select
        options={options}
        value={value}
        onChange={(next) => onChange(next)}
        label={label}
        placeholder={placeholder}
        {...(disabled !== undefined ? { disabled } : {})}
        {...(error ? { error } : {})}
      />
    </div>
  );
}
