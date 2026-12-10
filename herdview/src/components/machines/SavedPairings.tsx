/*
 * The saved pairings of one Gate, drawn the way `screens/integrations` draws a directory
 * (`vendor/tavrix/code/screens/integrations/index.tsx:29–36`): a title over a hairline, All ·
 * Connected · Available tabs, a search over the words a person remembers, and one two-column row per
 * item whose single control connects it.
 *
 * What it replaces, and what it keeps: the Gate tab used to list pairings in a native `<select>` of
 * `name (roomId, deviceId)` with two buttons under it — a control that cannot carry the host, the scope
 * and the device of a pairing at once, and that reads as a form rather than as a list of connections.
 * The flow behind it is untouched: the code field, the room list, the scope, the Remember
 * confirmation and the pairing stepper all stay in `ConnectionDialog`; only the picker changed.
 *
 * Honesty rules this file holds to: a row connects only through its own control (never on mount, never
 * by being drawn); "Connected" means the pairing whose device is the live one, not "saved"; Forget still
 * routes through the dialog's confirmation (D08); a pairing saved before its host's name was kept says
 * so instead of inventing one.
 */
import { useMemo } from "react";
import { Check, Globe, Plug, Trash2 } from "lucide-react";
import { Row, RowAction, SectionHeader, Segmented, Empty } from "@/components/kit";
import { pairingConnected, pairingsOf, type LivePairing, type PairingFilter, type SavedPairing } from "@/lib/client/machine-directories";

export type { LivePairing, PairingFilter, SavedPairing } from "@/lib/client/machine-directories";
export { PAIRING_FILTERS, pairingsOf } from "@/lib/client/machine-directories";

export interface SavedPairingsLabels {
  title: string;
  all: string;
  connected: string;
  available: string;
  search: string;
  empty: string;
  emptyText: string;
  noneConnected: string;
  noneConnectedText: string;
  noneAvailable: string;
  noneAvailableText: string;
  noMatch: string;
  noMatchText: string;
  clearSearch: string;
  connect: string;
  disconnect: string;
  forget: string;
  /** The second line of a pairing saved before its host's name was kept. */
  hostUnknown: string;
  /** "N shown" while a tab or a search hides rows; `{n}` is the count. */
  shown: string;
}

export interface SavedPairingsProps {
  /** Every pairing this browser or the machine holds for the Gate in the field. */
  pairings: readonly SavedPairing[];
  /** The pairing in use, when the live connection is one of this Gate's. */
  live: LivePairing | null;
  /** The Gate's hostname: the search matches it, and the title names it. */
  gateHost: string;
  filter: PairingFilter;
  onFilterChange: (filter: PairingFilter) => void;
  query: string;
  onQueryChange: (query: string) => void;
  /** Connects one pairing; the caller loads its secret at click time. */
  onConnect: (pairing: SavedPairing) => void;
  /** Asks first (D08): the caller owns the confirmation. */
  onForget: (pairing: SavedPairing) => void;
  labels: SavedPairingsLabels;
  testId?: string;
}

export function SavedPairings(props: SavedPairingsProps) {
  const { pairings, live, gateHost, filter, onFilterChange, query, onQueryChange, onConnect, onForget, labels } = props;
  const shown = useMemo(() => pairingsOf({ pairings, filter, query, live, gateHost }), [pairings, filter, query, live, gateHost]);
  const filtering = filter !== "all" || query.trim() !== "";

  // One empty state per reason, in this order: a search that matched nothing, a Gate with no pairing at
  // all, then a tab that is empty. A Gate whose pairings are only filtered out never reads "no pairings".
  const reason = query.trim() !== ""
    ? { message: labels.noMatch, text: labels.noMatchText }
    : pairings.length === 0
      ? { message: labels.empty, text: labels.emptyText }
      : filter === "connected"
        ? { message: labels.noneConnected, text: labels.noneConnectedText }
        : { message: labels.noneAvailable, text: labels.noneAvailableText };

  return (
    <section className="hv-pairs" aria-label={labels.title} data-testid={props.testId}>
      <SectionHeader as="h3" label={labels.title} count={pairings.length} />
      <div className="hv-pairs__bar">
        <Segmented<PairingFilter>
          label={labels.title}
          options={[
            { value: "all", label: labels.all },
            { value: "connected", label: labels.connected },
            { value: "available", label: labels.available },
          ]}
          value={filter}
          onChange={onFilterChange}
          testId="s6-pairs-tabs"
        />
        <input
          type="search"
          className="hv-pairs__search"
          value={query}
          placeholder={labels.search}
          aria-label={labels.search}
          data-testid="s6-pairs-search"
          onChange={(event) => onQueryChange(event.currentTarget.value)}
        />
      </div>
      {shown.length === 0 ? (
        <Empty
          message={reason.message}
          text={reason.text}
          {...(query.trim() !== ""
            ? { action: <button type="button" className="hv-s6-link" onClick={() => onQueryChange("")}>{labels.clearSearch}</button> }
            : {})}
          testId="s6-pairs-empty"
        />
      ) : (
        <>
          {filtering && <p className="hv-pairs__count" data-testid="s6-pairs-count">{labels.shown.replace("{n}", String(shown.length))}</p>}
          <ul className="hv-pairs__list" data-testid="s6-pairs-list">
            {shown.map((pairing) => {
              const connected = pairingConnected(pairing, live);
              const host = pairing.roomName || labels.hostUnknown;
              return (
                <li key={pairing.id} className="hv-pairs__item" data-connected={connected ? "" : undefined}>
                  <Row
                    label={host}
                    // The second reading names the device and its grant; the host's name and the Gate are
                    // searchable fields, and the row's accessible name already carries the host — so the
                    // meta does not repeat them (a hidden node pattern, never an invisible string).
                    meta={[pairing.name, pairing.scope].filter(Boolean).join(" · ")}
                    state={connected ? "running" : "idle"}
                    onPick={() => onConnect(pairing)}
                    actions={
                      <>
                        <RowAction
                          label={connected ? labels.disconnect : labels.connect}
                          icon={connected ? <Check size={13} aria-hidden="true" /> : <Plug size={13} aria-hidden="true" />}
                          onSelect={() => onConnect(pairing)}
                          testId={`s6-pair-connect-${pairing.id}`}
                        />
                        <RowAction
                          label={labels.forget}
                          icon={<Trash2 size={13} aria-hidden="true" />}
                          onSelect={() => onForget(pairing)}
                          danger
                          testId={`s6-pair-forget-${pairing.id}`}
                        />
                      </>
                    }
                    testId="s6-pair-row"
                    data-pairing-id={pairing.id}
                  />
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

/** The Gate this list belongs to: its host, and the endpoint underneath for the one who needs it. */
export function GateLine({ gate, gateHost }: { gate: string; gateHost: string }) {
  return (
    <p className="hv-pairs__gate">
      <Globe size={13} aria-hidden="true" />
      <span className="hv-pairs__gate-host">{gateHost}</span>
      <span className="hv-pairs__gate-url" title={gate}>{gate}</span>
    </p>
  );
}
