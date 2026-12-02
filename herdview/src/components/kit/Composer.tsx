/*
 * Kit recipe 8 — Composer: the one 32 px write box ("Write to {pane}…" / "Soạn cho {pane}…",
 * glossary §9.1), desktop with the ⌘↵ hint and a primary Send; the hint hides on ≤ 560 px frames
 * where Send stays as the 44 px touch target (§5.2 mock). Free bases: `text-area`, `kbd`,
 * `button`, `spinner`. It carries no key bar — that is the pane's own band.
 * Ctrl/⌘+Enter sends (the vendor field's own shortcut), Enter makes a new line; `onSlash` is the
 * hook where the slash menu attaches, called with the text whenever it starts, changes or stops
 * being a slash command. `sending` marks the box aria-busy and busy-locks Send.
 */
import { useState } from "react";
import { TextArea } from "@confluence/components/text-area/index";
import "@confluence/components/text-area/index.css";
import { Button } from "@confluence/components/button/index";
import "@confluence/components/button/index.css";
import { Kbd } from "@confluence/components/kbd/index";
import "@confluence/components/kbd/index.css";
import { Spinner } from "@confluence/components/spinner/index";
import "@confluence/components/spinner/index.css";
import { useT } from "@/lib/i18n";

export type ComposerProps = {
  /** The pane's display name only — never host:port, IDs or machine paths (§9.2) */
  pane: string;
  /** Default: t("kit.composer.writeTo", { pane }) */
  placeholder?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Ctrl/⌘+Enter or the Send button */
  onSubmit?: (value: string) => void;
  /** Slash-menu hook: "/cmd" while typing, "" once the text is no longer a command */
  onSlash?: (text: string) => void;
  sending?: boolean;
  testId?: string;
};

export function Composer({ pane, placeholder, value, defaultValue, onChange, onSubmit, onSlash, sending, testId }: ComposerProps) {
  const { t } = useT();
  const [own, setOwn] = useState(defaultValue ?? "");
  const text = value ?? own;
  const set = (next: string) => {
    if (value === undefined) setOwn(next);
    onChange?.(next);
    onSlash?.(next.startsWith("/") ? next : "");
  };
  const submit = (candidate = text) => {
    if (sending || candidate.trim() === "") return;
    onSubmit?.(candidate);
  };
  return (
    <div className="hv-composer" aria-busy={sending ? "true" : undefined} data-testid={testId}>
      <TextArea
        className="hv-composer__field"
        inputClassName="hv-composer__input"
        minRows={1}
        maxRows={3}
        placeholder={placeholder ?? t("kit.composer.writeTo", { pane })}
        aria-label={t("kit.composer.writeTo", { pane })}
        value={text}
        onChange={(event) => set(event.currentTarget.value)}
        onSubmitShortcut={submit}
        disabled={sending}
      />
      <span className="hv-composer__hint" aria-hidden="true">
        <Kbd keys={["mod", "enter"]} />
      </span>
      <Button
        className="hv-composer__send"
        variant="primary"
        size="sm"
        onClick={() => submit()}
        disabled={sending}
      >
        {sending ? (
          <>
            <Spinner size={12} />
            <span>{t("kit.composer.sending")}</span>
          </>
        ) : (
          t("kit.composer.send")
        )}
      </Button>
    </div>
  );
}
