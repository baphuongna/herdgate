/*
 * D01 — the chooser a pane link opens when it cannot pick its host on its own: a `#pane=` link
 * with more than one host holding the pane (or one host holding it while another cannot be ruled
 * out), a fingerprint that matches twice, or a `#host=` link whose host is not ready. Each
 * candidate is one kit Row (the host's name, its status); one tap opens the pane there. Nothing is
 * picked on its own. A reason with no candidate (the host is offline, still listing, or not in
 * this fleet) is simply said, and the dialog's own × is the way out.
 *
 * Kit recipes: 7 (Dialog) on a wide frame, 8 (Sheet) on a compact one — as Settings does — and
 * 1 (Row) per candidate. The words live under `link.*` in i18n.ts. The caller owns the history
 * layer (BackLayers: `useBackLayer`), so browser Back closes this like any other layer.
 */
import { Dialog, Row, Sheet } from "@/components/kit";
import { hostLabelOf, hosts, type PaneRef } from "@/lib/client/hosts";
import type { AskReason, DeepLinkAsk } from "@/lib/client/back-layers";
import { useT, type MessageKey } from "@/lib/i18n";

const WHY: Record<AskReason, MessageKey> = {
  legacy: "link.why.legacy",
  ambiguous: "link.why.ambiguous",
  connecting: "link.why.connecting",
  offline: "link.why.offline",
  inventory: "link.why.inventory",
  "unknown-host": "link.why.unknown",
};

export interface DeepLinkChooserProps {
  ask: DeepLinkAsk;
  onClose: () => void;
  /** A candidate was picked: the pane opens and the caller closes the chooser its own way. */
  onPick: (ref: PaneRef) => void;
  /** A compact frame: the kit Sheet instead of the centered Dialog. */
  compact: boolean;
  testId?: string;
}

export function DeepLinkChooser({ ask, onClose, onPick, compact, testId = "deeplink-chooser" }: DeepLinkChooserProps) {
  const { t } = useT();
  const nameOf = (id: string): string => {
    const host = hosts.get(id);
    return host ? hostLabelOf(host, t("explorer4.localHost")) : id;
  };
  const description = t(WHY[ask.reason], { host: ask.matched.map(nameOf).join(", ") });
  const open = (ref: PaneRef): void => {
    hosts.get(ref.host)?.show(ref.key);
    onPick(ref);
  };
  const body = (
    <>
      {ask.candidates.length > 0 && (
        <div className="grid gap-1" role="list" aria-label={t("link.chooseHost")} data-testid="deeplink-candidates">
          {ask.candidates.map((ref) => (
            <Row
              key={ref.host}
              data-host={ref.host}
              data-pane={ref.key}
              label={nameOf(ref.host)}
              meta={t("link.hostOnline")}
              onPick={() => open(ref)}
              testId="deeplink-candidate"
            />
          ))}
        </div>
      )}
    </>
  );
  const shared = {
    open: true,
    onOpenChange: (open: boolean) => { if (!open) onClose(); },
    title: t("link.chooseHost"),
    description,
    size: "sm" as const,
    closeOnBackdrop: true,
    hints: [{ keys: "esc", label: t("kit.dialog.hint.cancel") }],
    testId,
  };
  return compact ? <Sheet {...shared}>{body}</Sheet> : <Dialog {...shared}>{body}</Dialog>;
}
