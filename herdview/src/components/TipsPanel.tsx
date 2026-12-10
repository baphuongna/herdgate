/*
 * S3e (blueprint §8.10): the Tips panel — six one-line tips, each with exactly one action that
 * goes somewhere real (the palette, the pane picker, two Settings sections, two views). It opens
 * itself once after the guide's Done, and again from the header ⋯; closing it anywhere marks it
 * seen (`s8.tipsDone`), which only ever stops the auto-open. On ≤ 560 px the same surface is the
 * kit Sheet (70dvh, grab handle, Esc). Every tip was checked against the code it describes: ⌘K is
 * App's palette chord, `#` is the palette's pane prefix, the key bar repeats held keys
 * (terminal/KeyBar.tsx), ⌘F is the pane find chord (lib/client/find-keys.ts), "Handled" dismisses
 * an Agents row (AgentsView.tsx), and Viewport/History is the reading mode (terminal/PaneToolbar.tsx).
 */
import { useEffect, useState } from "react";
import { DialogSurface, Keys } from "@/components/kit";
import "@/styles/kit.css";
import { TIPS_KEY, settingsLink, type LegacySettingsSection, type SettingsSection } from "@/lib/client/back-layers";
import { setPref } from "@/lib/client/prefs";
import { useT, type MessageKey } from "@/lib/i18n";
import "@/styles/s8.css";

/** The frames the ladder turns into a Sheet (§5.4: every dialog ≤ 560 px). */
const SHEET_QUERY = "(max-width: 560px)";

type TipAction =
  | { kind: "palette"; mode: "commands" | "panes" }
  | { kind: "view"; view: "agents" | "workspaces" }
  | { kind: "settings"; section: "keybar" | "shortcuts" };

interface Tip {
  text: MessageKey;
  /** The chord a `{keys}` slot in the text names, drawn by the kit `Keys` chip (Ctrl or ⌘ per platform). */
  keys?: readonly string[];
  action: { label: MessageKey } & TipAction;
}

const TIPS: readonly Tip[] = [
  { text: "tips.palette", keys: ["mod", "k"], action: { label: "tips.openPalette", kind: "palette", mode: "commands" } },
  { text: "tips.picker", action: { label: "tips.openPicker", kind: "palette", mode: "panes" } },
  { text: "tips.repeat", action: { label: "tips.openKeybar", kind: "settings", section: "keybar" } },
  { text: "tips.find", keys: ["mod", "f"], action: { label: "tips.openBindings", kind: "settings", section: "shortcuts" } },
  { text: "tips.handled", action: { label: "tips.openAgents", kind: "view", view: "agents" } },
  { text: "tips.reader", action: { label: "tips.openWorkbench", kind: "view", view: "workspaces" } },
];

export interface TipsPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** "Open palette" / "Open pane picker": the two palette modes. */
  onOpenPalette: (mode: "commands" | "panes") => void;
  /** "Open Agents" / "Open Workbench": the two views two tips point at. */
  onView: (view: "agents" | "workspaces") => void;
  /** Opens a Settings section through its route (the address-bar link is the fallback). */
  onOpenSettings?: (section: SettingsSection | LegacySettingsSection) => void;
}

export function TipsPanel({ open, onOpenChange, onOpenPalette, onView, onOpenSettings }: TipsPanelProps) {
  const { t } = useT();
  const [sheet, setSheet] = useState(() => window.matchMedia(SHEET_QUERY).matches);

  useEffect(() => {
    const media = window.matchMedia(SHEET_QUERY);
    const onChange = () => setSheet(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  // Closing the panel anywhere marks it seen; the pref only ever stops the auto-open (§8.10 C).
  const change = (next: boolean) => {
    if (!next) setPref(TIPS_KEY, true);
    onOpenChange(next);
  };

  const run = (act: TipAction) => {
    change(false);
    if (act.kind === "palette") onOpenPalette(act.mode);
    else if (act.kind === "view") onView(act.view);
    else if (onOpenSettings) onOpenSettings(act.section);
    else location.hash = settingsLink(act.section);
  };

  return (
    <DialogSurface
      open={open}
      onOpenChange={change}
      title={t("tips.title")}
      description={t("tips.desc")}
      size="md"
      sheet={sheet}
      testId="s3e-tips"
      closeOnBackdrop
    >
      <ul className="m-0 flex list-none flex-col gap-1 p-0" data-testid="s3e-tips-list">
        {TIPS.map((tip, index) => (
          <li key={tip.text} className="hv-s8-item" data-testid="s3e-tip" style={{ cursor: "default" }}>
            <span className="min-w-0 flex-1"><TipText text={t(tip.text)} keys={tip.keys} /></span>
            {/* The first tip's action takes the focus on open (`[data-autofocus]`, the vendor Dialog's
                hook — `onboarding-flow.tsx:118`): the panel exists to be acted on, and the ✕ is in DOM
                order ahead of the body. */}
            <button type="button" className="hv-s8-button shrink-0" data-testid="s3e-tip-action"
              {...(index === 0 ? { "data-autofocus": true } : {})} onClick={() => run(tip.action)}>
              {t(tip.action.label)}
            </button>
          </li>
        ))}
      </ul>
    </DialogSurface>
  );
}

/** A tip's text with its `{keys}` slot drawn as a platform-correct chord, never a hard-coded ⌘. */
function TipText({ text, keys }: { text: string; keys?: readonly string[] }) {
  const [before, after] = text.split("{keys}");
  if (!keys || after === undefined) return <>{text}</>;
  // The chord sits inside a sentence that already names the action, so it is decoration here.
  return <>{before}<Keys keys={[...keys]} />{after}</>;
}
