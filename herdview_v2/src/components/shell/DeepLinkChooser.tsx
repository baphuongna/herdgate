"use client";

/*
 * Deep-link chooser (ticket 11, matrix `deeplink`): a pane link the fleet cannot resolve by itself (a legacy link
 * with two possible hosts, a fingerprint that matches two, a host still connecting) must ASK, never guess. The
 * resolution rules are `followDeepLink` / `resolveDeepLink` (back-layers.ts, D01); this component is only the
 * question. It never pairs, never opens a host, and a pick opens the pane on that host only. A confirmed link needs
 * no question: the Workbench follows it on its own, so this file reacts to `ask` and nothing else.
 */
import { Button } from "@tavrix/components/button";
import { Dialog } from "@tavrix/components/dialog";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { followDeepLink, parseDeepLink, paneLink, type DeepLinkAsk } from "@/lib/client/back-layers";
import { hostLabelOf, hosts, type PaneRef } from "@/lib/client/hosts";
import { useT, type MessageKey } from "@/lib/i18n";

const WHY: Readonly<Record<DeepLinkAsk["reason"], MessageKey>> = {
  legacy: "link.why.legacy",
  ambiguous: "link.why.ambiguous",
  connecting: "link.why.connecting",
  offline: "link.why.offline",
  inventory: "link.why.inventory",
  "unknown-host": "link.why.unknown",
};

/** Theo dõi hash của URL: link mơ hồ thì giữ câu hỏi, đổi hash thì bỏ câu hỏi cũ và theo link mới. */
function useDeepLinkAsk(): [DeepLinkAsk | null, (ask: DeepLinkAsk | null) => void] {
  const [ask, setAsk] = useState<DeepLinkAsk | null>(null);
  useEffect(() => {
    const follow = (): (() => void) => {
      const link = parseDeepLink(window.location.hash);
      if (!link || link.kind === "settings") return () => {};
      return followDeepLink(link, { onResult: (result) => setAsk(result.kind === "ask" ? result : null) });
    };
    let stop = follow();
    const onHash = (): void => { stop(); setAsk(null); stop = follow(); };
    window.addEventListener("hashchange", onHash);
    return () => { window.removeEventListener("hashchange", onHash); stop(); };
  }, []);
  return [ask, setAsk];
}

function AskBody({ ask, onPick }: { ask: DeepLinkAsk; onPick: (ref: PaneRef) => void }) {
  const { t } = useT();
  const nameOf = (id: string): string => {
    const host = hosts.get(id);
    return host ? hostLabelOf(host, t("explorer4.localHost")) : id;
  };
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p>{t(WHY[ask.reason], { host: ask.matched.map(nameOf).join(", ") })}</p>
      <ul className="flex flex-col gap-1">
        {ask.candidates.map((ref) => (
          <li key={`${ref.host}:${ref.key}`}>
            <Button variant="secondary" size="sm" className="w-full justify-start pointer-coarse:min-h-11" onClick={() => onPick(ref)}>{nameOf(ref.host)}</Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DeepLinkChooser() {
  const { t } = useT();
  const router = useRouter();
  const [ask, setAsk] = useDeepLinkAsk();
  const pick = (ref: PaneRef): void => {
    setAsk(null);
    hosts.setActive(ref.host);
    router.push(`/w${paneLink(ref)}`);
  };

  return (
    <Dialog
      open={ask !== null}
      onOpenChange={(next) => { if (!next) setAsk(null); }}
      title={t("link.chooseHost")}
      size="sm"
      closeLabel={t("common.close")}
      data-testid={TESTID.shell.linkChooser}
    >
      {ask ? <AskBody ask={ask} onPick={pick} /> : null}
    </Dialog>
  );
}
