/*
 * Kit KeyBar: NEW. The base has no key bar: a row of terminal keys a phone lacks (Esc, Tab, Ctrl, arrows, Enter).
 * Which keys, their glyphs and spoken names are `lib/client/keys.ts` (`KEY_SPECS`, `keyAriaName`); Ctrl and Alt are
 * sticky modifiers (`aria-pressed`) that the caller clears after the next key, as `chordFor` expects. Each key is a
 * base `button`; this file only lays them out as a toolbar and reports a label. It does not send anything: the
 * terminal (ticket 07) turns a label into bytes with `keyForLabel` / `chordFor`.
 */
"use client";

import { Button } from "@tavrix/components/button";
import { TESTID } from "../../../scripts/testids.ts";
import { KEY_SPECS, keyAriaName } from "../../lib/client/keys.ts";

export interface KeyBarProps {
  /** Labels from `KEY_SPECS`, in the order shown (`readKeyBar` has already dropped unknown ones). */
  keys: readonly string[];
  /** Which sticky modifiers are armed. */
  ctrl?: boolean;
  alt?: boolean;
  onKey: (label: string) => void;
  /** The toolbar's accessible name (`keybar.keys`). */
  label: string;
  disabled?: boolean;
}

const isModifier = (label: string): boolean => label === "Ctrl" || label === "Alt";

export function KeyBar({ keys, ctrl = false, alt = false, onKey, label, disabled = false }: KeyBarProps) {
  return (
    <div role="toolbar" aria-label={label} data-testid={TESTID.kit.keyBar} className="flex gap-1 overflow-x-auto py-1">
      {keys.filter((key) => Object.hasOwn(KEY_SPECS, key)).map((key) => {
        const armed = (key === "Ctrl" && ctrl) || (key === "Alt" && alt);
        return (
          <Button
            key={key}
            variant={armed ? "primary" : "secondary"}
            size="sm"
            disabled={disabled}
            aria-label={keyAriaName(key)}
            {...(isModifier(key) ? { "aria-pressed": armed } : {})}
            data-testid={TESTID.kit.key}
            data-key={key}
            className="shrink-0 min-w-11!"
            onClick={() => onKey(key)}
          >
            {KEY_SPECS[key]!.label}
          </Button>
        );
      })}
    </div>
  );
}
