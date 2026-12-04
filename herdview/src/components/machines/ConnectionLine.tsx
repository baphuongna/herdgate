import { Fragment } from "react";
import { Globe, Laptop, Network, Plug } from "lucide-react";
import { Badge, type BadgeTone } from "@tavrix/components/badge/index";
import "@tavrix/components/badge/index.css";
import "@/styles/s6.css";
import { connectionLine, connectionPath, type ActiveHost, type HostHealth } from "@/lib/client/machines";
import { useT, type MessageKey } from "@/lib/i18n";
import type { SessionState } from "@/lib/client/session";

/**
 * D07/D11: one line for the current connection — state first, then the path it takes. It reports
 * only what the session knows: the transport it opened, the Gate it authenticated to, and the scope
 * the adapter hello granted. A relay/direct distinction is *not* reported by this stack (see S6
 * report), so the word here is the path we can prove, never a guess.
 *
 * UX7 (§2.7, G63): the model joins its facts with ` · `; the view never prints that character — a
 * hairline between two spans carries the same "these are separate facts" reading.
 */
const TONE: Record<HostHealth, BadgeTone> = { online: "success", offline: "neutral", checking: "info", unknown: "warning" };
/** The health word is a label beside its mark, so it goes through i18n (§9.1). */
const HEALTH_KEY: Record<HostHealth, MessageKey> = { online: "machines.health.online", offline: "machines.health.offline", checking: "machines.health.checking", unknown: "unverified" };

/** A model string whose facts were joined with ` · `, drawn as hairline-separated parts. */
export function Parts({ text, className }: { text: string; className?: string }) {
  const parts = text.split(" · ").filter((part) => part.length > 0);
  return (
    <span className={className ? `hv-s6-parts ${className}` : "hv-s6-parts"}>
      {parts.map((part, index) => (
        <Fragment key={`${index}:${part}`}><span>{part}</span></Fragment>
      ))}
    </span>
  );
}

export function ConnectionLine({ active, state, name }: { active: ActiveHost; state: Pick<SessionState, "status" | "detail" | "hello">; name?: string }) {
  const { t } = useT();
  const line = connectionLine(active, state);
  const path = connectionPath(active);
  const Icon = path.kind === "gate" ? Globe : path.kind === "local" ? Laptop : Plug;
  return (
    <div className="hv-s6-line" role="status" aria-label={t("machines.connectionAria")}>
      <Badge size="sm" tone={TONE[line.health]} dot>{t(HEALTH_KEY[line.health])}</Badge>
      <Icon size={14} aria-hidden="true" />
      {name && <strong className="hv-s6-line-name">{name}</strong>}
      <span className="hv-s6-line-label"><Parts text={line.label} /></span>
      <span className="hv-s6-line-detail"><Parts text={line.detail} /></span>
    </div>
  );
}

/** E11: the path as its own mark, for a host row: local bridge, Cloud Gate, or nothing known. */
export function ConnectionPathMark({ active }: { active: ActiveHost }) {
  const path = connectionPath(active);
  if (path.kind === "none") return null;
  const Icon = path.kind === "gate" ? Globe : path.kind === "local" ? Laptop : Network;
  return (
    <span className="hv-s6-path" data-path={path.kind} title={path.detail}>
      <Icon size={13} aria-hidden="true" />
      <span>{path.label}</span>
      <span className="sr-only">{path.detail}</span>
    </span>
  );
}
