/*
 * Kit recipe 27 — Keys: a keyboard hint under, or beside, a control ("⌘K", "Esc", "Ctrl+Enter").
 * Free base: `kbd` (a key chip that spells itself out for a screen reader: "Command K").
 *
 * Learned from `screens/app-shell/shell.tsx:3076` (a chip inside the search button) and
 * `:3728` (a chip at the end of a menu row): the chip is how a shortcut is shown, and the keys
 * are named once, not typed as "⌘K" by hand in every surface, so a Windows frame reads "Ctrl" and a
 * Mac frame "⌘" from the same call.
 *
 * The recipe adds what the vendor leaves to the caller — nothing visual, one decision:
 * a hint that names a chord is decoration over the label it sits beside, so it is `aria-hidden`
 * unless the caller says the hint is the only carrier of the information (`spoken`). A chip that
 * is read out twice ("Command K" after the button already said "Command palette") is noise.
 */
import { Kbd, type KbdProps } from "@tavrix/components/kbd/index";
import "@tavrix/components/kbd/index.css";

export type KeysProps = Omit<KbdProps, "platform"> & {
  /**
   * The chord, e.g. "esc" or ["mod", "k"]. Named keys are translated per platform by the vendor
   * (mod = ⌘ / Ctrl, alt = ⌥ / Alt, enter = ↵ / Enter, …); anything else shows as written.
   */
  keys: string | readonly string[];
  /** sm (16 px, the default) in menus and hints; md (20 px) in lists and help panels. */
  size?: "sm" | "md";
  /**
   * True when no visible label already says what the chord does (a bare hint in a footer, a row of
   * shortcuts in a help list): the chip keeps its spelled-out name for a screen reader. Default
   * false — right beside a labelled control the chord is a reminder for the eye, not a second name.
   */
  spoken?: boolean;
};

/** A keyboard hint. The visual is the vendor chip; this recipe only decides whether it is read out. */
export function Keys({ keys, size = "sm", spoken = false, ...rest }: KeysProps) {
  return <Kbd keys={keys} size={size} {...(spoken ? {} : { "aria-hidden": true })} {...rest} />;
}
