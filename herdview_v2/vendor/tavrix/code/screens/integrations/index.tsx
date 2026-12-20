/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Button } from "../../components/button";
import { TextField } from "../../components/text-field";
import {
  AppShell,
  EmptyState,
  Icon,
  Loading,
  Plug01Icon as ShellPlugIcon,
  SearchField,
  ShellPopover,
  Skeleton,
  Spinner,
  Tabs,
  useToast,
  type AppShellProps,
} from "../app-shell";
import { ArrowRight01Icon, PlusSignIcon, Search01Icon, Tick02Icon } from "../app-shell/icons";
import { sampleSections, type IntegrationApp, type IntegrationSection } from "./apps";
import { CheckmarkBadge01Icon } from "./icons";

export { sampleApps, sampleSections, type IntegrationApp, type IntegrationSection } from "./apps";

/*
 * Integrations – a directory of the tools a workspace connects to, inside the App Shell: All · Connected · Available
 * tabs, a search over name, vendor and description, and a Request popover that asks which tool to add next. Apps sit
 * in titled sections as two columns of rows (logo, name with an "Official" badge, one-line description, a + that
 * connects after a short wait and turns into a dark ✓ that disconnects). Each section shows its first apps and folds
 * the rest behind a "Stripe, Zapier and 2 more" button; filtering or searching shows everything. `loading` shows
 * skeleton rows, `empty` an empty directory.
 */

/** The shell exports its own icons untyped */
const PlugIcon = ShellPlugIcon;

const NO_SECTIONS: IntegrationSection[] = [];
const FILTERS = ["All", "Connected", "Available"];
/** Skeleton rows per section, and the widths of their name and description bars */
const SKELETON_ROWS = [6, 4];
const SKELETON_NAME = [88, 112, 72, 96, 120, 80];
const SKELETON_DESC = [200, 168, 216, 184, 152, 192];
/** How long connecting takes before the row turns connected */
const CONNECT_MS = 900;

export type IntegrationsScreenProps = Omit<AppShellProps, "children"> & {
  /** Sections of apps (default: Popular, Google, Communication) */
  sections?: IntegrationSection[];
  /** Skeleton rows in place of the sections */
  loading?: boolean;
  /** An empty directory */
  empty?: boolean;
};

const appsOf = (sections: IntegrationSection[]) => sections.flatMap((section) => [...section.items, ...section.more]);

export function IntegrationsScreen({ sections = sampleSections, loading, empty, ...shell }: IntegrationsScreenProps) {
  const all = empty ? NO_SECTIONS : sections;
  const [filter, setFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [connected, setConnected] = useState(() => new Set(appsOf(all).filter((app) => app.connected).map((app) => app.id)));
  /* When the app list changes (e.g. `empty` turns off), apps new to the list start from their own `connected` flag;
     apps already listed keep what was toggled */
  const [listed, setListed] = useState(all);
  if (listed !== all) {
    const known = new Set(appsOf(listed).map((app) => app.id));
    setListed(all);
    setConnected(
      (prev) => new Set(appsOf(all).filter((app) => (known.has(app.id) ? prev.has(app.id) : app.connected)).map((app) => app.id)),
    );
  }
  const [busy, setBusy] = useState(() => new Set<string>());
  const [expanded, setExpanded] = useState(() => new Set<string>());
  const [requestOpen, setRequestOpen] = useState(false);
  const [request, setRequest] = useState("");
  const anchor = useRef<HTMLSpanElement>(null);
  const [toast, showToast] = useToast();

  /** Closes the Request popover; focus goes back to its button unless it already moved elsewhere */
  const closeRequest = () => {
    setRequestOpen(false);
    const el = anchor.current;
    if (el && (el.contains(document.activeElement) || document.activeElement === document.body)) el.querySelector("button")?.focus();
  };

  const toggle = (app: IntegrationApp) => {
    if (busy.has(app.id)) return;
    if (connected.has(app.id)) {
      setConnected((prev) => new Set([...prev].filter((id) => id !== app.id)));
      showToast(`${app.name} disconnected`);
      return;
    }
    setBusy((prev) => new Set(prev).add(app.id));
    window.setTimeout(() => {
      setBusy((prev) => new Set([...prev].filter((id) => id !== app.id)));
      setConnected((prev) => new Set(prev).add(app.id));
      showToast(`${app.name} connected`);
    }, CONNECT_MS);
  };

  const needle = query.trim().toLowerCase();
  const matches = (app: IntegrationApp) =>
    (filter === "All" || (filter === "Connected") === connected.has(app.id)) &&
    (!needle || `${app.name} ${app.vendor} ${app.description}`.toLowerCase().includes(needle));
  const filtering = filter !== "All" || !!needle;
  const visible = all
    .map((section) => {
      const open = filtering || expanded.has(section.title);
      return { ...section, items: (open ? [...section.items, ...section.more] : section.items).filter(matches), more: open ? [] : section.more };
    })
    .filter((section) => section.items.length > 0);

  const submitRequest = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!request.trim()) return;
    closeRequest();
    setRequest("");
    showToast("Request sent – thanks!");
  };

  return (
    <AppShell active="Integrations" {...shell}>
      <div className="ui-as-integrations">
        <h1 className="ui-as-page-title">Integrations</h1>
        <p className="ui-as-page-sub">Connect the tools your team already uses and work with them right in the chat.</p>
        <div className="ui-as-toolbar ui-as-integrations__bar">
          <Tabs items={FILTERS} value={filter} onChange={setFilter} />
          <div className="ui-as-toolbar__right">
            <SearchField placeholder="Search integrations" width={254} value={query} onChange={setQuery} />
            <span className="ui-as-anchor" ref={anchor}>
              <Button size="sm" icon={<Icon icon={PlusSignIcon} size={15} />} aria-expanded={requestOpen} onClick={() => setRequestOpen((open) => !open)}>
                Request
              </Button>
              <ShellPopover open={requestOpen} onClose={closeRequest} align="end" className="ui-as-menu ui-as-request">
                <form onSubmit={submitRequest}>
                  <b>Request an integration</b>
                  <span>Which tool should we add next?</span>
                  <TextField
                    className="ui-as-request__field"
                    autoFocus
                    value={request}
                    placeholder="e.g. Pipedrive"
                    aria-label="Tool name"
                    onChange={(event) => setRequest(event.target.value)}
                  />
                  <Button size="sm" type="submit" disabled={!request.trim()}>
                    Send request
                  </Button>
                </form>
              </ShellPopover>
            </span>
          </div>
        </div>
        {loading ? (
          <Loading label="Loading integrations">
            {SKELETON_ROWS.map((rows, s) => (
              <section key={s} className="ui-as-int-section">
                <span className="ui-as-int-skel-title">
                  <Skeleton width={s ? 96 : 128} height={12} />
                </span>
                <div className="ui-as-int-grid">
                  {Array.from({ length: rows }, (_, i) => (
                    <div key={i} className="ui-as-int-row" data-skel="">
                      <Skeleton width={30} height={30} radius={8} />
                      <span className="ui-as-int-row__text ui-as-int-skel-text">
                        <Skeleton width={SKELETON_NAME[i]} height={10} />
                        <Skeleton width={SKELETON_DESC[i]} height={8} />
                      </span>
                      <Skeleton width={28} height={28} radius={8} />
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </Loading>
        ) : (
          // Keyed by filter and search, so the sections rise in again whenever either changes
          <div key={`${filter}|${needle}`}>
            {visible.length === 0 && (
              <div className="ui-as-rise ui-as-int-empty">
                {needle ? (
                  <EmptyState
                    icon={Search01Icon}
                    title="No integrations found"
                    text={`Nothing matches “${query}” – try another name, or ask us to add it.`}
                    action={
                      <Button variant="secondary" size="sm" onClick={() => setQuery("")}>
                        Clear search
                      </Button>
                    }
                  />
                ) : all.every((section) => section.items.length + section.more.length === 0) ? (
                  <EmptyState
                    icon={PlugIcon}
                    title="No integrations yet"
                    text="The tools you can connect show up here – ask for the one your team uses."
                    action={
                      <Button variant="secondary" size="sm" icon={<Icon icon={PlusSignIcon} size={15} />} onClick={() => setRequestOpen(true)}>
                        Request integration
                      </Button>
                    }
                  />
                ) : filter === "Connected" ? (
                  <EmptyState
                    icon={PlugIcon}
                    title="Nothing connected yet"
                    text="Connect a tool from All and it shows up here."
                    action={
                      <Button variant="secondary" size="sm" onClick={() => setFilter("All")}>
                        Browse integrations
                      </Button>
                    }
                  />
                ) : (
                  <EmptyState icon={CheckmarkBadge01Icon} title="Everything is connected" text="Every tool in the directory is connected already." />
                )}
              </div>
            )}
            {visible.map((section, index) => (
              <section key={section.title} className="ui-as-int-section ui-as-rise" style={{ "--i": index } as CSSProperties}>
                <h2 className="ui-as-int-section__title">{section.title}</h2>
                <div className="ui-as-int-grid">
                  {section.items.map((app, i) => (
                    <IntegrationRow
                      key={app.id}
                      app={app}
                      fresh={i >= 6}
                      state={busy.has(app.id) ? "busy" : connected.has(app.id) ? "on" : "off"}
                      onToggle={() => toggle(app)}
                    />
                  ))}
                </div>
                {section.more.length > 0 && (
                  <button type="button" className="ui-as-int-more" onClick={() => setExpanded((prev) => new Set(prev).add(section.title))}>
                    <span className="ui-as-int-more__logos" aria-hidden="true">
                      {section.more.slice(0, 3).map((app) => (
                        <AppLogo key={app.id} app={app} />
                      ))}
                    </span>
                    <MoreNames apps={section.more} />
                    <Icon icon={ArrowRight01Icon} size={14} />
                  </button>
                )}
              </section>
            ))}
          </div>
        )}
      </div>
      {toast}
    </AppShell>
  );
}

/** "Stripe", "Stripe and Zapier", "Stripe, Zapier and 2 more" */
function MoreNames({ apps }: { apps: IntegrationApp[] }) {
  if (apps.length === 1) return apps[0].name;
  if (apps.length === 2) return `${apps[0].name} and ${apps[1].name}`;
  return (
    <>
      {apps[0].name}
      {", "}
      {apps[1].name}
      {" and "}
      {new Intl.NumberFormat("en-US").format(apps.length - 2)}
      {" more"}
    </>
  );
}

/** The first character (grapheme) of a name, upper-cased – the logo of an app without one */
function initial(name: string) {
  const text = name.trim();
  const first =
    typeof Intl.Segmenter === "function" ? new Intl.Segmenter().segment(text)[Symbol.iterator]().next().value?.segment : Array.from(text)[0];
  return (first ?? "?").toUpperCase();
}

function AppLogo({ app }: { app: IntegrationApp }) {
  return (
    <span className="ui-as-int-logo" style={app.tile ? { background: app.tile, boxShadow: "none" } : undefined}>
      {app.logo ?? (
        <b className="ui-as-int-logo__letter" data-tile={app.tile ? "" : undefined}>
          {initial(app.name)}
        </b>
      )}
    </span>
  );
}

function IntegrationRow({
  app,
  state,
  onToggle,
  fresh,
}: {
  app: IntegrationApp;
  state: "on" | "off" | "busy";
  onToggle: () => void;
  /** Rows unfolded from "more" rise in */
  fresh: boolean;
}) {
  return (
    <div className={fresh ? "ui-as-int-row ui-as-rise" : "ui-as-int-row"}>
      <AppLogo app={app} />
      <span className="ui-as-int-row__text">
        <span className="ui-as-int-row__name">
          <span className="ui-as-int-row__label" title={app.name}>
            {app.name}
          </span>
          {app.essential && (
            <span className="ui-as-int-row__badge" title="Official">
              <Icon icon={CheckmarkBadge01Icon} size={14} />
            </span>
          )}
        </span>
        {app.description && (
          <span className="ui-as-int-row__desc" title={app.description}>
            {app.description}
          </span>
        )}
      </span>
      <button
        type="button"
        className="ui-as-int-add"
        data-state={state}
        aria-label={state === "on" ? `Disconnect ${app.name}` : `Connect ${app.name}`}
        title={state === "on" ? "Connected – click to disconnect" : "Connect"}
        onClick={onToggle}
      >
        {/* Keyed by state, so the icon pops in again when it changes */}
        {state === "busy" ? <Spinner size={14} /> : <Icon key={state} icon={state === "on" ? Tick02Icon : PlusSignIcon} size={15} />}
      </button>
    </div>
  );
}
