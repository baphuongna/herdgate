/* Adapted from Affect UI (blocks/invoice-credit-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import "./index.css";
import "./demo.css";

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";

/*
 * Invoice & Credit Note – an invoice and its credit note stacked like paper.
 * The chosen sheet comes forward, the other tucks behind it; credit lines can be
 * picked and edited, then issued. Everything switches instantly with reduced motion.
 */

export type Party = {
  name?: string;
  lines: string[];
};

export type InvoiceLine = {
  id: string;
  name: string;
  qty: number;
  rate: number;
  tax: number;
  group?: string;
};

export type InvoiceCreditProps = {
  seller?: Party;
  buyer?: Party;
  invoiceNo?: string;
  creditNo?: string;
  invoiceDate?: string;
  dueDate?: string;
  period?: string;
  lines?: InvoiceLine[];
  currency?: string;
  onIssue?: (credits: Record<string, number>, total: number) => void;
  className?: string;
};

type View = "invoice" | "credit";

const VIEWS: View[] = ["invoice", "credit"];

const DEFAULT_LINES: InvoiceLine[] = [
  { id: "plan", name: "Growth plan", qty: 1, rate: 1250, tax: 0.2 },
  { id: "seats", name: "Extra seats", qty: 12, rate: 40, tax: 0.2 },
  { id: "api", name: "API calls (per 1k)", qty: 18420, rate: 0.42, tax: 0.2, group: "Metered usage" },
];

const round2 = (n: number) => Math.round(n * 100) / 100;
const num = (n: number) => (Number.isFinite(n) ? n : 0);
const lineTotal = (line: InvoiceLine) => num(round2(line.qty * line.rate));
const hasParty = (party: Party) => !!(party.name || party.lines.length);

const integerFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const percentFormat = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 2 });
const moneyFormat = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const preciseFormat = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });

type Currency = { format: (n: number) => string; precise: (n: number) => string; symbol: string; code: string };

function currencyOf(currency: string): Currency {
  if (/^[A-Z]{3}$/.test(currency)) {
    try {
      const format = new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
        currencyDisplay: "narrowSymbol",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      const precise = new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
        currencyDisplay: "narrowSymbol",
        minimumFractionDigits: 2,
        maximumFractionDigits: 4,
      });
      return {
        format: (n) => format.format(n),
        precise: (n) => precise.format(n),
        symbol: format.formatToParts(0).find((part) => part.type === "currency")?.value ?? currency,
        code: currency,
      };
    } catch {
      // Fall through to a symbol-prefixed number.
    }
  }
  return {
    format: (n) => `${currency}${moneyFormat.format(n)}`,
    precise: (n) => `${currency}${preciseFormat.format(n)}`,
    symbol: currency,
    code: currency === "$" ? "USD" : "",
  };
}

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

function Brand({ name }: { name?: string }) {
  return (
    <span className="ui-ivc__brand" title={name || undefined}>
      <span className="ui-ivc__logo" aria-hidden="true" />
      {name && <span className="ui-ivc__brand-name">{name}</span>}
    </span>
  );
}

function PartyBlock({ title, party }: { title: string; party: Party }) {
  return (
    <div className="ui-ivc__party">
      <p className="ui-ivc__label">{title}</p>
      {party.name && <p className="ui-ivc__party-name">{party.name}</p>}
      {party.lines.map((line, i) => <p key={i}>{line}</p>)}
    </div>
  );
}

function Terms({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <div className="ui-ivc__terms">
      <p className="ui-ivc__label">Terms</p>
      <dl>
        {rows
          .filter(([, value]) => value !== "" && value != null)
          .map(([key, value]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>
    </div>
  );
}

function GroupRow({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      {title && (
        <tr className="ui-ivc__group">
          <td colSpan={5}>{title}</td>
        </tr>
      )}
      {children}
    </>
  );
}

function Totals({ rows, total, note }: { rows: [string, ReactNode][]; total: [string, ReactNode]; note?: [string, ReactNode] }) {
  return (
    <div className="ui-ivc__totals">
      {rows.map(([label, value]) => (
        <div key={label}>
          <span>{label}</span>
          <span>{value}</span>
        </div>
      ))}
      <div className="ui-ivc__total">
        <span>{total[0]}</span>
        <b>{total[1]}</b>
      </div>
      {note && (
        <div className="ui-ivc__note">
          <span>{note[0]}</span>
          <span>{note[1]}</span>
        </div>
      )}
    </div>
  );
}

function Amount({
  value,
  max,
  symbol,
  disabled,
  label,
  onChange,
}: {
  value: number;
  max: number;
  symbol: string;
  disabled: boolean;
  label: string;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? moneyFormat.format(value);
  return (
    <label className="ui-ivc__amount" data-disabled={disabled || undefined}>
      <span>{symbol}</span>
      <span className="ui-ivc__amount-num" data-value={shown}>
        <input
          size={1}
          inputMode="decimal"
          aria-label={label}
          disabled={disabled}
          value={shown}
          onFocus={() => setDraft(String(value))}
          onChange={(event) => setDraft(event.target.value.replace(/[^\d.-]/g, ""))}
          onBlur={() => {
            onChange(Math.max(Math.min(0, max), Math.min(Math.max(0, max), round2(parseFloat(draft ?? "") || 0))));
            setDraft(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
            if (event.key === "Escape" && draft !== String(value)) {
              event.preventDefault();
              event.stopPropagation();
              setDraft(String(value));
            }
          }}
        />
      </span>
    </label>
  );
}

export function InvoiceCredit({
  seller = { name: "Lumen Labs, Inc.", lines: ["48 Harbour Street", "Bristol", "BS1 4RN", "United Kingdom"] },
  buyer = { name: "Northwind Logistics GmbH", lines: ["Speicherstraße 12", "Hamburg", "20457", "Germany"] },
  invoiceNo = "INV-2041",
  creditNo = "CN-0117",
  invoiceDate = "1 Oct 2026",
  dueDate = "31 Oct 2026",
  period = "1 Sep – 30 Sep 2026",
  lines = DEFAULT_LINES,
  currency = "$",
  onIssue,
  className,
}: InvoiceCreditProps) {
  const [view, setView] = useState<View>("invoice");
  const uid = useId();
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const stack = useRef<HTMLDivElement>(null);
  const refocus = useRef(false);

  const go = (next: View, focus = false) => {
    setView(next);
    if (focus) tabs.current[VIEWS.indexOf(next)]?.focus();
  };

  const onTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = VIEWS.indexOf(view);
    const count = VIEWS.length;
    const next =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? (current + 1) % count
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? (current - 1 + count) % count
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? count - 1
              : -1;
    if (next < 0) return;
    event.preventDefault();
    go(VIEWS[next], true);
  };

  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [amounts, setAmounts] = useState<Record<string, number>>({});
  const [issued, setIssued] = useState(false);
  const isPicked = (line: InvoiceLine) => picked[line.id] ?? true;
  const amountOf = (line: InvoiceLine) => amounts[line.id] ?? lineTotal(line);

  const c = currencyOf(currency);
  const money = (n: number, negativeIsMinus = false) =>
    Number.isFinite(n) ? `${(negativeIsMinus ? n > 0 : n < 0) ? "-" : ""}${c.format(Math.abs(n))}` : "—";
  const precise = (n: number) => (Number.isFinite(n) ? `${n < 0 ? "-" : ""}${c.precise(Math.abs(n))}` : "—");

  const subtotal = lines.reduce((sum, line) => sum + lineTotal(line), 0);
  const tax = lines.reduce((sum, line) => sum + lineTotal(line) * num(line.tax), 0);
  const total = subtotal + tax;
  const creditSubtotal = lines.reduce((sum, line) => sum + (isPicked(line) ? amountOf(line) : 0), 0);
  const creditTax = lines.reduce((sum, line) => sum + (isPicked(line) ? amountOf(line) * num(line.tax) : 0), 0);
  const creditTotal = creditSubtotal + creditTax;

  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    stack.current?.querySelector("button")?.focus();
  }, [issued]);

  const issue = () => {
    refocus.current = true;
    setIssued(true);
    onIssue?.(
      Object.fromEntries(lines.filter(isPicked).map((line) => [line.id, amountOf(line)])),
      round2(creditTotal),
    );
  };

  const groups = [...new Set(lines.map((line) => line.group ?? ""))];
  const wide = lines.some((line) => precise(line.rate).length + money(round2(line.qty * line.rate)).length > 20);

  return (
    <section className={["ui-ivc", className].filter(Boolean).join(" ")} data-view={view}>
      <div className="ui-ivc__bar">
        <div className="ui-ivc__seg" role="tablist" aria-label="Document" onKeyDown={onTabKeyDown}>
          <span className="ui-ivc__seg-thumb" aria-hidden="true" />
          <button
            ref={(node) => { tabs.current[0] = node; }}
            type="button"
            role="tab"
            id={`${uid}-tab-invoice`}
            aria-selected={view === "invoice"}
            aria-controls={`${uid}-invoice`}
            tabIndex={view === "invoice" ? 0 : -1}
            onClick={() => setView("invoice")}
          >
            Invoice
          </button>
          <button
            ref={(node) => { tabs.current[1] = node; }}
            type="button"
            role="tab"
            id={`${uid}-tab-credit`}
            aria-selected={view === "credit"}
            aria-controls={`${uid}-credit`}
            tabIndex={view === "credit" ? 0 : -1}
            onClick={() => setView("credit")}
          >
            Credit note
          </button>
        </div>
        <div className="ui-ivc__actions">
          <button type="button" className="ui-ivc__btn" title="Demo – connect your own PDF export" aria-description="Demo – connect your own PDF export">
            <Icon d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14" />
            PDF
          </button>
          {view === "invoice" && (
            <button type="button" className="ui-ivc__btn" onClick={() => go("credit", true)}>
              <Icon d="M9 14 4.5 9.5 9 5M4.5 9.5h10a5 5 0 0 1 0 10H12" />
              Credit invoice
            </button>
          )}
        </div>
      </div>

      <div className="ui-ivc__stack">
        <article
          className="ui-ivc__sheet"
          data-doc="invoice"
          id={`${uid}-invoice`}
          role="tabpanel"
          aria-labelledby={`${uid}-tab-invoice`}
          aria-hidden={view !== "invoice"}
          inert={view !== "invoice" || undefined}
        >
          <header className="ui-ivc__head">
            <div>
              <p className="ui-ivc__big">{money(total)}</p>
              <p className="ui-ivc__due">
                {dueDate && <span>Due {dueDate}</span>}
                <a href="#pay" onClick={(event) => event.preventDefault()}>Pay online</a>
              </p>
            </div>
            <Brand name={seller.name} />
          </header>
          {(hasParty(seller) || hasParty(buyer)) && (
            <div className="ui-ivc__parties">
              {hasParty(seller) && <PartyBlock title="From" party={seller} />}
              {hasParty(buyer) && <PartyBlock title="To" party={buyer} />}
            </div>
          )}
          <Terms
            rows={[
              ["Invoice no", <span className="ui-ivc__ref" key="no">{invoiceNo}</span>],
              ["Invoice date", invoiceDate],
              ["Due date", dueDate],
              ["Billing period", period],
            ]}
          />
          <table className="ui-ivc__table" data-wide={wide || undefined}>
            <thead>
              <tr>
                <th>Name</th>
                <th>Qty</th>
                <th className="ui-ivc__num">Rate</th>
                <th className="ui-ivc__num">Tax</th>
                <th className="ui-ivc__num">Price</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <GroupRow key={group || "base"} title={group}>
                  {lines
                    .filter((line) => (line.group ?? "") === group)
                    .map((line) => (
                      <tr key={line.id} data-indent={group ? "" : undefined}>
                        <td className="ui-ivc__name">{line.name}</td>
                        <td>{Number.isFinite(line.qty) ? integerFormat.format(line.qty) : "—"}</td>
                        <td className="ui-ivc__num">{precise(line.rate)}</td>
                        <td className="ui-ivc__num">{Number.isFinite(line.tax) ? percentFormat.format(line.tax) : "—"}</td>
                        <td className="ui-ivc__num">{money(round2(line.qty * line.rate))}</td>
                      </tr>
                    ))}
                </GroupRow>
              ))}
              {lines.length === 0 && (
                <tr className="ui-ivc__empty"><td colSpan={5}>No lines on this invoice</td></tr>
              )}
            </tbody>
          </table>
          <Totals
            rows={[["Subtotal", money(subtotal)], ["Tax", money(tax)]]}
            total={["Total", money(total)]}
          />
        </article>

        <article
          className="ui-ivc__sheet"
          data-doc="credit"
          id={`${uid}-credit`}
          role="tabpanel"
          aria-labelledby={`${uid}-tab-credit`}
          aria-hidden={view !== "credit"}
          inert={view !== "credit" || undefined}
        >
          <header className="ui-ivc__head">
            <div>
              <p className="ui-ivc__big">Credit note</p>
              <p className="ui-ivc__due">
                {money(creditTotal)}
                {" credited"}
                {invoiceDate ? ` on ${invoiceDate}` : ""}
                {issued && <span className="ui-ivc__badge">Issued</span>}
              </p>
            </div>
            <Brand name={seller.name} />
          </header>
          <Terms
            rows={[
              ["Credit note no", <span className="ui-ivc__ref" key="no">{creditNo}</span>],
              ["Related invoice", <button type="button" className="ui-ivc__ref" key="related" onClick={() => go("invoice", true)}>{invoiceNo}</button>],
              ["Billing period", period],
              ["Date of issue", invoiceDate],
            ]}
          />
          <div className="ui-ivc__tray">
            <p className="ui-ivc__tray-title">Lines to credit</p>
            <div className="ui-ivc__card">
              <div className="ui-ivc__crow ui-ivc__crow--head">
                <span />
                <span>Name</span>
                <span className="ui-ivc__num">Total</span>
                <span className="ui-ivc__num">Credit amount</span>
              </div>
              {lines.length === 0 && <p className="ui-ivc__none">No lines to credit</p>}
              {lines.map((line) => {
                const maximum = lineTotal(line);
                const checked = isPicked(line);
                return (
                  <div key={line.id} className="ui-ivc__crow" data-off={checked ? undefined : ""}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      aria-label={`Credit ${line.name}`}
                      className="ui-ivc__check"
                      disabled={issued}
                      onClick={() => setPicked((current) => ({ ...current, [line.id]: !current[line.id] }))}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 12.5 4 4 8-9" /></svg>
                    </button>
                    <span className="ui-ivc__cname" title={line.name}>{line.name}</span>
                    <span className="ui-ivc__num">{money(maximum)}</span>
                    <span className="ui-ivc__num">
                      <Amount
                        value={amountOf(line)}
                        max={maximum}
                        symbol={c.symbol}
                        disabled={!checked || issued}
                        label={`Credit amount for ${line.name}`}
                        onChange={(value) => setAmounts((current) => ({ ...current, [line.id]: value }))}
                      />
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
          <Totals
            rows={[["Subtotal", money(creditSubtotal)], ["Tax", money(creditTax)]]}
            total={["Adjustment total", money(creditTotal, true)]}
            note={["Applied to invoice", `${money(creditTotal, true)}${c.code ? ` ${c.code}` : ""}`]}
          />
          <div className="ui-ivc__issue" ref={stack}>
            {issued ? (
              <button
                type="button"
                className="ui-ivc__btn"
                onClick={() => { refocus.current = true; setIssued(false); }}
              >
                Edit credit note
              </button>
            ) : (
              <button type="button" className="ui-ivc__primary" disabled={creditTotal <= 0} onClick={issue}>
                Issue credit note
              </button>
            )}
          </div>
        </article>
      </div>
    </section>
  );
}

const FRAME = 760;

export default function InvoiceCreditDemo({ thumbnail }: { thumbnail?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ scale: number; card: boolean } | null>(null);

  useLayoutEffect(() => {
    const el = root.current;
    const host = el?.closest("[data-catalog-stage]") as HTMLElement | null;
    if (!el || !host) return;
    const measure = () => {
      const width = host.clientWidth;
      if (thumbnail || width < FRAME) return setFit({ scale: (width - 48) / FRAME, card: true });
      setFit({ scale: Math.min(0.82, (width - 140) / FRAME), card: false });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, [thumbnail]);

  const frameStyle: CSSProperties | undefined = fit
    ? fit.card
      ? { width: FRAME, transform: `scale(${fit.scale})` }
      : { width: FRAME, zoom: fit.scale }
    : undefined;

  return (
    <div ref={root} className="invoice-demo" data-fit={fit ? (fit.card ? "card" : "stage") : undefined}>
      <div className="invoice-demo__frame" style={frameStyle}>
        <InvoiceCredit />
      </div>
    </div>
  );
}
