/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "../../components/button";
import { ChatComposer } from "../../components/chat-composer";
import { Switch } from "../../components/switch";
import {
  AppShell,
  ArtifactChips,
  CheckListIcon,
  CurrencyIcon,
  EmptyState,
  Icon,
  Loading,
  PaintBoardIcon,
  ShellMenu,
  Skeleton,
  fileGlyph,
  rovingKey,
  useWorkArea,
  type AppShellProps,
  type HugeIcon,
  type ShellArtifact,
  type WireBlock,
  type ShellChat,
  type WorkspaceSource,
} from "../app-shell";
import {
  Activity01Icon,
  Calendar03Icon,
  Delete02Icon,
  Image01Icon,
  MoreHorizontalIcon,
  PencilEdit02Icon,
  PinIcon,
  Share08Icon,
} from "../app-shell/icons";
import { ChatMessages, sampleChats, useChat } from "./chat";
import {
  AiBrain01Icon,
  BubbleChatAddIcon,
  CheckmarkCircle02Icon,
  FacebookIcon,
  InstagramIcon,
  Location01Icon,
  Megaphone01Icon,
  ShirtIcon,
  ShoppingBag01Icon,
  SparklesIcon,
  Target02Icon,
  TiktokIcon,
  UserGroupIcon,
} from "./icons";

/*
 * AI Chat / Agents – a chat with the orchestrator next to the brief it fills in. The thread shows the answer so
 * far (worked for 3m 38s, the agents working), a composer routed to the Orchestrator, and replies that think, then
 * stream in. The work area holds the Brief: Brief (product, selling angle, audience, channels, palette, formats,
 * details, files, Generate ads), Assets (the ads once generated) and Activity.
 */

const chats: ShellChat[] = [{ id: "c-creative", title: "Generate on-brand creative" }, ...sampleChats];

const agents: { label: string; icon: HugeIcon }[] = [
  { label: "Campaign manager", icon: Megaphone01Icon },
  { label: "Brand research", icon: Target02Icon },
  { label: "Creative pipeline", icon: PaintBoardIcon },
  { label: "Audience research", icon: UserGroupIcon },
  { label: "Creative direction", icon: AiBrain01Icon },
];

const angles = [
  { label: "Desire-driven", note: "The first warm evening", signal: 3 },
  { label: "Problem–solution", note: "Heat, itchy fabrics", signal: 2 },
  { label: "Social proof", note: "412 sold, top reviews", signal: 1 },
];

const palette = [
  { name: "Sand", hex: "#e3d9b8" },
  { name: "Olive", hex: "#e8b000" },
  { name: "Off-white", hex: "#f5f2e9" },
  { name: "Ink", hex: "#1f2328" },
];

const formats = [
  { label: "Feed", ratio: "1 / 1" },
  { label: "Story", ratio: "9 / 16" },
  { label: "Banner", ratio: "16 / 9" },
];

const briefTabs = ["Brief", "Assets", "Activity"] as const;
type BriefTab = (typeof briefTabs)[number];

const ads = [
  { title: "The first warm evening", format: "Feed", channel: "Instagram", ratio: "1 / 1", bg: "#e3d9b8", ink: "#1f2328" },
  { title: "Made for July", format: "Story", channel: "TikTok", ratio: "1 / 1", bg: "#e8b000", ink: "#f5f2e9" },
  { title: "Linen, finally", format: "Feed", channel: "Instagram", ratio: "1 / 1", bg: "#f5f2e9", ink: "#1f2328" },
  { title: "412 people can't be wrong", format: "Story", channel: "Instagram", ratio: "1 / 1", bg: "#1f2328", ink: "#f5f2e9" },
  { title: "Breathe out", format: "Banner", channel: "Facebook", ratio: "1 / 1", bg: "#e6c24d", ink: "#1f2328" },
  { title: "Summer, unbuttoned", format: "Feed", channel: "TikTok", ratio: "1 / 1", bg: "#a3a77f", ink: "#1f2328" },
];

const audience = ["Women 25–34", "Urban", "Warm climates", "Linen & natural fabrics"];

const channels = [
  { label: "Instagram", note: "Feed and Stories", icon: InstagramIcon, on: true },
  { label: "TikTok", note: "Story format only", icon: TiktokIcon, on: true },
  { label: "Facebook", note: "Feed and Banner", icon: FacebookIcon, on: false },
];

const details = [
  { label: "Launch", value: "Mon, Jun 2", icon: Calendar03Icon },
  { label: "Budget", value: "$2,400 / week", icon: CurrencyIcon },
  { label: "Markets", value: "US, UK, AU", icon: Location01Icon },
];

const CHAT_TITLE = "Generate on-brand creative";
const BRIEF_TITLE = "Summer launch";
const product = { name: "Linen Overshirt", price: 89, sold: 412, tag: "Bestseller" };
const files = ["brand-guide.md", "launch-budget.csv", "product-photos"];

const productShot = (dx: number): WireBlock[] => [
  { x: 0, y: 0, w: 120, h: 80, r: 6, tone: "soft" },
  { x: 38 + dx, y: 14, w: 44, h: 54, r: 8, tone: "mid" },
  { x: 52 + dx, y: 14, w: 16, h: 10, r: 3, tone: "ink" },
];

/* The files in the brief, opened as artifacts in the work area */
const artifacts: Record<string, ShellArtifact> = {
  "brand-guide.md": {
    updated: "Updated 3d ago",
    doc: {
      title: "Brand guide – summer",
      paragraphs: [
        "Warm, unhurried and a little sun-faded. We show the moment first and the product second; the copy talks like a friend who knows fabric.",
      ],
      bullets: [
        "Sand, olive, off-white and ink – nothing neon",
        "Real people outdoors, late light, no studio white",
        "Short lines; one idea per ad",
      ],
    },
  },
  "launch-budget.csv": {
    updated: "Updated yesterday",
    table: [
      ["Channel", "Weekly", "Weeks", "Total"],
      ["Instagram", "1,200", "4", "=B2*C2"],
      ["TikTok", "800", "4", "=B3*C3"],
      ["Facebook", "400", "2", "=B4*C4"],
      ["Total", "=SUM(B2:B4)", "", "=SUM(D2:D4)"],
    ],
    sheet: {
      styles: {
        "4:0": { bold: true },
        "1:3": { format: "currency" },
        "2:3": { format: "currency" },
        "3:3": { format: "currency" },
        "4:3": { format: "currency", bold: true },
      },
    },
  },
  /* Sizes in bytes and ISO dates, as upstream passes them (the shell formats both) */
  "product-photos": {
    updated: "3 items",
    files: [
      { name: "overshirt-front.png", size: 412e3, modified: "2026-11-04T10:12:00Z" },
      { name: "overshirt-back.png", size: 398e3, modified: "2026-11-04T10:14:00Z" },
      { name: "overshirt-detail.png", size: 276e3, modified: "2026-11-04T10:20:00Z" },
    ],
  },
  "overshirt-front.png": { updated: "2 days ago", image: productShot(0) },
  "overshirt-back.png": { updated: "2 days ago", image: productShot(-12) },
  "overshirt-detail.png": { updated: "2 days ago", image: productShot(12) },
};
const noArtifacts: Record<string, ShellArtifact> = {};

/* New-tab suggestions: the brief's files, marked with their file glyph */
const sources: WorkspaceSource[] = files.map((name) => ({
  id: name,
  title: name,
  source: BRIEF_TITLE,
  mark: fileGlyph(name),
  artifact: name,
}));

const numberFormat = new Intl.NumberFormat("en-US");
const money = (value: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(value) ? 0 : 2 }).format(value);
const plural = (n: number, one: string, many: string) => `${numberFormat.format(n)} ${n === 1 ? one : many}`;

/* Skeleton widths while loading */
const skel = {
  answer: [["72%"], ["97%", "58%"], ["94%", "36%"]],
  agents: [106, 92, 104, 112, 113],
  angles: [
    [96, 128],
    [118, 112],
    [84, 120],
  ],
  audience: [72, 34, 84, 132],
  channels: [
    [64, 104],
    [46, 98],
    [64, 100],
  ],
  swatches: [29, 29, 53, 22],
  formats: [
    { label: 28, w: 24, h: 24 },
    { label: 30, w: 14, h: 24 },
    { label: 40, w: 36, h: 20 },
  ],
  details: [
    [46, 72],
    [48, 90],
    [52, 70],
  ],
  files: [84, 100, 86],
  activity: [
    [150, 56],
    [190, 60],
    [176, 60],
    [150, 64],
    [160, 64],
  ],
};

/** A skeleton bar centred in one line of text */
function Line({ width, bar = 10, height }: { width: number | string; bar?: number; height?: number }) {
  return (
    <em className="ui-acs-line" style={height ? { height } : undefined}>
      <Skeleton width={width} height={bar} />
    </em>
  );
}

function BriefSection({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="ui-as-brief__section">
      <span className="ui-as-brief__label">{label}</span>
      {children}
    </section>
  );
}

function Signal({ value }: { value: number }) {
  const on = Math.min(3, Math.max(0, Math.round(value) || 0));
  return (
    <span className="ui-as-brief__signal" aria-label={`Signal ${on} of 3`}>
      {[1, 2, 3].map((i) => (
        <i key={i} data-on={i <= on || undefined} />
      ))}
    </span>
  );
}

/* What the orchestrator answers: about the angle when the message names one, otherwise a note for the brief */
const replyFor = (angle: string) => (text: string) => ({
  steps: [
    { kind: "step" as const, label: "Reading the brief" },
    { kind: "step" as const, label: "Checking 412 orders of the Linen Overshirt" },
    { kind: "step" as const, label: "Lining up the creative pipeline" },
  ],
  paragraphs: /angle|desire|problem|proof/i.test(text)
    ? [
        `Good call. I'll go with ${angle.toLowerCase()} – it fits the bestseller and the summer launch.`,
        "Copy will lead with the moment, the product follows; every ad ends on the same offer.",
        "Hit Generate ads in the brief when you're ready – six ads take about two minutes.",
      ]
    : [
        `Noted: “${text}”. I've added it to the brief for the creative pipeline.`,
        `The angle stays ${angle.toLowerCase()}; Brand research is checking that the copy stays on brand.`,
        "Anything else before I generate the ads?",
      ],
});

export type AgentChatScreenProps = Omit<AppShellProps, "children"> & {
  /** Skeletons in place of the thread and the brief */
  loading?: boolean;
  /** No chats and no brief yet */
  empty?: boolean;
};

export function AgentChatScreen({ loading = false, empty: emptyProp = false, ...props }: AgentChatScreenProps) {
  const empty = emptyProp && !loading;
  const [angle, setAngle] = useState(angles[0]?.label ?? "");
  const [tab, setTab] = useState<BriefTab>(briefTabs[0]);
  const [pinned, setPinned] = useState(false);
  const [generated, setGenerated] = useState<"no" | "busy" | "yes">("no");
  const threadRef = useRef<HTMLDivElement>(null);
  const briefRef = useRef<HTMLDivElement>(null);
  /* The brief's file chips open artifacts in the work area, which is created from the brief */
  const openArtifact = useRef<(name: string, from?: string) => void>(() => {});
  const chat = useChat(replyFor(angle));

  /* Generate ads: busy for 1.6s, then the Assets tab with the ads (focus to it unless focus is somewhere) */
  const generate = () => {
    if (generated === "busy") return;
    setGenerated("busy");
    window.setTimeout(() => {
      setGenerated("yes");
      setTab("Assets");
      window.setTimeout(() => {
        const active = document.activeElement;
        if (!active || active === document.body) {
          briefRef.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus({ preventScroll: true });
        }
      });
    }, 1600);
  };

  const [channelsOn, setChannelsOn] = useState(() => new Set(channels.filter((c) => c.on).map((c) => c.label)));
  const toggleChannel = (label: string) =>
    setChannelsOn((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });

  const adCount = plural(ads.length, "ad", "ads");

  const brief = (
    <div ref={briefRef} className="ui-as-brief">
      <div className="ui-as-brief__seg" role="tablist" aria-label="Brief sections" onKeyDown={(e) => rovingKey(e, [...briefTabs], tab, setTab)}>
        {briefTabs.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} tabIndex={tab === t ? 0 : -1} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>

      {tab === "Brief" && loading && (
        <Loading key="brief-skel" label="Loading brief" className="ui-as-brief__panel ui-acs-brief">
          <div className="ui-as-brief__product" data-skel="">
            <Skeleton width={40} height={40} radius={10} />
            <span className="ui-as-brief__pinfo">
              <Line width={104} height={20} />
              <Line width={150} bar={8} />
            </span>
            <Skeleton width={72} height={20} radius={999} />
          </div>
          <BriefSection label="Selling angle">
            <div className="ui-as-brief__card">
              {skel.angles.map(([name, note], i) => (
                <div key={i} className="ui-as-brief__option" data-skel="">
                  <Skeleton width={14} height={14} radius="50%" />
                  <span className="ui-as-brief__name">
                    <Line width={name} height={18} />
                    <Line width={note} bar={8} height={17} />
                  </span>
                  <Skeleton width={13} height={11} radius={2} />
                </div>
              ))}
            </div>
          </BriefSection>
          <BriefSection label="Audience">
            <div className="ui-as-brief__card">
              <div className="ui-as-brief__pills">
                {skel.audience.map((w, i) => (
                  <span key={i} data-skel="">
                    <Line width={w} bar={8} />
                  </span>
                ))}
              </div>
            </div>
          </BriefSection>
          <BriefSection label="Channels">
            <div className="ui-as-brief__card">
              {skel.channels.map(([name, note], i) => (
                <div key={i} className="ui-as-brief__channel" data-skel="">
                  <Skeleton width={16} height={16} radius={4} />
                  <span className="ui-as-brief__name">
                    <Line width={name} height={18} />
                    <Line width={note} bar={8} height={17} />
                  </span>
                  <Skeleton width={26} height={16} radius={999} />
                </div>
              ))}
            </div>
          </BriefSection>
          <section className="ui-as-brief__section ui-as-brief__card ui-as-brief__section--split">
            <div>
              <span className="ui-as-brief__label">Palette</span>
              <div className="ui-as-brief__swatches" data-skel="">
                {skel.swatches.map((w, i) => (
                  <span key={i}>
                    <Skeleton width={22} height={22} radius="50%" />
                    <Line width={w} bar={8} height={16} />
                  </span>
                ))}
              </div>
            </div>
            <div>
              <span className="ui-as-brief__label">Formats</span>
              <div className="ui-as-brief__formats" data-skel="">
                {skel.formats.map((f, i) => (
                  <span key={i}>
                    <Skeleton width={f.w} height={f.h} radius={4} />
                    <Line width={f.label} bar={8} height={16} />
                  </span>
                ))}
              </div>
            </div>
          </section>
          <BriefSection label="Details">
            <div className="ui-as-brief__card">
              <dl className="ui-as-brief__details">
                {skel.details.map(([label, value], i) => (
                  <div key={i} data-skel="">
                    <dt>
                      <Skeleton width={14} height={14} radius={4} />
                      <Line width={label} />
                    </dt>
                    <dd>
                      <Line width={value} />
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </BriefSection>
          <BriefSection label="Files">
            <div className="ui-acs-files">
              {skel.files.map((w, i) => (
                <span key={i} className="ui-acs-file" data-skel="">
                  <Skeleton width={14} height={14} radius={4} />
                  <Skeleton width={w} height={8} />
                </span>
              ))}
            </div>
          </BriefSection>
          <div className="ui-as-brief__go">
            <span className="ui-as-brief__tags" data-skel="">
              <Skeleton width={46} height={24} radius={999} />
              <Skeleton width={54} height={24} radius={999} />
            </span>
            <Button size="sm" disabled>
              Generate ads
            </Button>
          </div>
        </Loading>
      )}

      {empty && (
        <div key={`empty-${tab}`} className="ui-as-brief__panel">
          {tab === "Brief" ? (
            <EmptyState
              bare
              icon={CheckListIcon}
              title="No brief yet"
              text="Tell the orchestrator what to make – it fills in the angle, palette and formats here."
            />
          ) : tab === "Assets" ? (
            <EmptyState bare icon={Image01Icon} title="No assets yet" text="Ads you generate from the brief show up here." />
          ) : (
            <EmptyState bare icon={Activity01Icon} title="No activity yet" text="What the agents do for this brief shows up here." />
          )}
        </div>
      )}

      {tab === "Brief" && !loading && !empty && (
        <div key="brief" className="ui-as-brief__panel">
          {product.name && (
            <div className="ui-as-brief__product">
              <span className="ui-as-brief__thumb">
                <Icon icon={ShirtIcon} size={18} />
              </span>
              <span className="ui-as-brief__pinfo">
                <b title={product.name}>{product.name}</b>
                <span>
                  {[
                    Number.isFinite(product.price) && money(product.price),
                    Number.isFinite(product.sold) && `${numberFormat.format(product.sold)} sold this month`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              {product.tag && <span className="ui-as-brief__chip">{product.tag}</span>}
            </div>
          )}
          {angles.length > 0 && (
            <section className="ui-as-brief__section">
              <span className="ui-as-brief__label" id="ui-as-brief-angle">
                Selling angle
              </span>
              <div
                className="ui-as-brief__card"
                role="radiogroup"
                aria-labelledby="ui-as-brief-angle"
                onKeyDown={(e) =>
                  rovingKey(
                    e,
                    angles.map((a) => a.label),
                    angle,
                    setAngle,
                  )
                }
              >
                {angles.map((a, i) => (
                  <button
                    key={i}
                    type="button"
                    role="radio"
                    aria-checked={angle === a.label}
                    tabIndex={angle === a.label || !angles.some((x) => x.label === angle) ? 0 : -1}
                    className="ui-as-brief__option"
                    onClick={() => setAngle(a.label)}
                  >
                    <span className="ui-as-brief__radio" aria-hidden="true" />
                    <span className="ui-as-brief__name">
                      <span title={a.label}>{a.label}</span>
                      {a.note && <small title={a.note}>{a.note}</small>}
                    </span>
                    <Signal value={a.signal} />
                  </button>
                ))}
              </div>
            </section>
          )}
          {audience.length > 0 && (
            <section className="ui-as-brief__section">
              <span className="ui-as-brief__label">Audience</span>
              <div className="ui-as-brief__card">
                <div className="ui-as-brief__pills">
                  {audience.map((a, i) => (
                    <span key={i} title={a}>
                      {a}
                    </span>
                  ))}
                </div>
              </div>
            </section>
          )}
          {channels.length > 0 && (
            <section className="ui-as-brief__section">
              <span className="ui-as-brief__label">Channels</span>
              <div className="ui-as-brief__card">
                {channels.map((c, i) => (
                  <div key={i} className="ui-as-brief__channel">
                    <Icon icon={c.icon} size={16} />
                    <Switch
                      className="ui-as-brief__toggle"
                      placement="end"
                      size="sm"
                      label={
                        <span className="ui-as-brief__name">
                          <span title={c.label}>{c.label}</span>
                          {c.note && <small title={c.note}>{c.note}</small>}
                        </span>
                      }
                      checked={channelsOn.has(c.label)}
                      onChange={() => toggleChannel(c.label)}
                    />
                  </div>
                ))}
              </div>
            </section>
          )}
          {(palette.length > 0 || formats.length > 0) && (
            <section className="ui-as-brief__section ui-as-brief__card ui-as-brief__section--split">
              {palette.length > 0 && (
                <div>
                  <span className="ui-as-brief__label">Palette</span>
                  <div className="ui-as-brief__swatches">
                    {palette.map((p, i) => (
                      <span key={i}>
                        <i style={{ background: p.hex }} />
                        {p.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {formats.length > 0 && (
                <div>
                  <span className="ui-as-brief__label">Formats</span>
                  <div className="ui-as-brief__formats">
                    {formats.map((f, i) => {
                      const [w, h] = f.ratio.split("/").map(Number);
                      return (
                        <span key={i}>
                          <i style={{ aspectRatio: f.ratio, ...(w > h && { width: 36, height: "auto" }) }} />
                          {f.label}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          )}
          {details.length > 0 && (
            <section className="ui-as-brief__section">
              <span className="ui-as-brief__label">Details</span>
              <div className="ui-as-brief__card">
                <dl className="ui-as-brief__details">
                  {details.map((d, i) => (
                    <div key={i}>
                      <dt>
                        <Icon icon={d.icon} size={14} />
                        {d.label}
                      </dt>
                      <dd>{d.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </section>
          )}
          {files.length > 0 && (
            <section className="ui-as-brief__section">
              <span className="ui-as-brief__label">Files</span>
              <ArtifactChips names={files} onOpen={(name) => openArtifact.current(name, BRIEF_TITLE)} />
            </section>
          )}
          {!product.name && [angles, audience, channels, palette, formats, details].every((list) => list.length === 0) && (
            <p className="ui-as-brief__none">Nothing in this brief yet.</p>
          )}
          <div className="ui-as-brief__go">
            <span className="ui-as-brief__tags">
              {ads.length > 0 && <span>{adCount}</span>}
              <span>~2 min</span>
            </span>
            <Button size="sm" onClick={generate} disabled={generated === "busy"}>
              {generated === "busy" ? "Generating…" : generated === "yes" ? "Generate again" : "Generate ads"}
            </Button>
          </div>
        </div>
      )}

      {tab === "Assets" && loading && (
        <Loading key="assets-skel" label="Loading assets" className="ui-as-brief__panel ui-as-brief__assets ui-acs-brief">
          <div className="ui-as-empty" data-bare="" data-skel="">
            <span className="ui-as-empty__icon">
              <Skeleton width={18} height={18} radius={4} />
            </span>
            <b className="ui-as-empty__title">
              <Line width={96} />
            </b>
            <p className="ui-as-empty__text">
              <Line width={212} />
              <Line width={132} />
            </p>
          </div>
        </Loading>
      )}

      {tab === "Assets" && !loading && !empty && (
        <div key="assets" className="ui-as-brief__panel ui-as-brief__assets">
          {generated === "yes" && ads.length > 0 ? (
            <>
              <span className="ui-as-brief__label" title={angle}>
                {[adCount, angle].filter(Boolean).join(" · ")}
              </span>
              <div className="ui-as-ads">
                {ads.map((ad, i) => (
                  <figure key={i} className="ui-as-ad ui-as-rise" style={{ "--i": i, "--ad": ad.bg, "--ad-ink": ad.ink } as CSSProperties}>
                    <span className="ui-as-ad__art" style={{ aspectRatio: ad.ratio }}>
                      <Icon icon={ShirtIcon} size={22} />
                      <b title={ad.title}>{ad.title}</b>
                    </span>
                    <figcaption>
                      <b title={ad.format}>{ad.format}</b>
                      <span title={ad.channel}>{ad.channel}</span>
                    </figcaption>
                  </figure>
                ))}
              </div>
            </>
          ) : (
            <EmptyState
              bare
              icon={Image01Icon}
              title={generated === "busy" ? "Generating your ads…" : generated === "yes" ? "No ads came back" : "No assets yet"}
              text={
                generated === "busy"
                  ? "The creative pipeline is on it – this takes a moment."
                  : generated === "yes"
                    ? "The pipeline returned nothing – try another angle."
                    : "Fill in the brief and generate ads – they show up here."
              }
              action={
                generated === "no" ? (
                  <Button size="sm" variant="secondary" onClick={generate}>
                    Generate ads
                  </Button>
                ) : undefined
              }
            />
          )}
        </div>
      )}

      {tab === "Activity" && loading && (
        <Loading key="activity-skel" label="Loading activity" className="ui-as-brief__panel ui-acs-brief">
          <ol className="ui-as-activity">
            {skel.activity.map(([text, time], i) => (
              <li key={i} data-skel="">
                <Skeleton width={27} height={27} radius="50%" />
                <span className="ui-as-activity__text">
                  <Line width={text} />
                  <Line width={time} bar={8} />
                </span>
              </li>
            ))}
          </ol>
        </Loading>
      )}

      {tab === "Activity" && !loading && !empty && (
        <ol key="activity" className="ui-as-brief__panel ui-as-activity">
          {[
            ...(generated === "yes" ? [{ icon: SparklesIcon, text: [`${adCount} generated`, angle].filter(Boolean).join(" · "), time: "Just now" }] : []),
            ...(angle ? [{ icon: CheckmarkCircle02Icon, text: `Angle set to ${angle}`, time: "2 min ago" }] : []),
            { icon: Target02Icon, text: "Brand research checked the palette", time: "3 min ago" },
            ...(product.name ? [{ icon: ShoppingBag01Icon, text: `${product.name} picked as bestseller`, time: "4 min ago" }] : []),
            { icon: Megaphone01Icon, text: "Shopify import started", time: "6 min ago" },
            { icon: CheckListIcon, text: `Brief “${BRIEF_TITLE}” created`, time: "7 min ago" },
          ].map((item, i) => (
            <li key={i} className="ui-as-rise" style={{ "--i": i } as CSSProperties}>
              <span className="ui-as-activity__icon">
                <Icon icon={item.icon} size={14} />
              </span>
              <span className="ui-as-activity__text">
                {item.text}
                <small>{item.time}</small>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );

  const workArea = useWorkArea({
    tabs: [{ id: "brief", title: (!loading && !empty && BRIEF_TITLE) || "Brief", icon: CheckListIcon, content: brief }],
    artifacts: empty ? noArtifacts : artifacts,
    newTab: { sources: loading || empty ? [] : sources },
  });
  useLayoutEffect(() => {
    openArtifact.current = workArea.open;
  });

  return (
    <AppShell
      active={empty ? undefined : CHAT_TITLE}
      chats={empty ? [] : chats}
      workArea={workArea}
      panelTitle="Brief"
      panelWidth={{ default: 380, min: 320, max: 520 }}
      {...props}
    >
      <div className="ui-as-chat">
        <section className="ui-as-chat__main">
          <header className="ui-as-chat__bar">
            <span className="ui-as-chat__crumbs">
              <button type="button" className="ui-as-chat__home" onClick={() => props.onNavigate?.("New chat")}>
                <Icon icon={PencilEdit02Icon} size={15} />
                Home
              </button>
              {loading ? (
                <>
                  <i>/</i> <Skeleton width={148} height={10} />
                </>
              ) : (
                !empty && (
                  <>
                    <i>/</i> <b title={CHAT_TITLE}>{CHAT_TITLE}</b>
                  </>
                )
              )}
              {!empty && (
                <ShellMenu
                  items={[
                    { label: pinned ? "Unpin chat" : "Pin chat", icon: PinIcon, onSelect: () => setPinned((p) => !p) },
                    { label: "Rename", icon: PencilEdit02Icon },
                    { label: "Share", icon: Share08Icon },
                    { label: "Delete chat", icon: Delete02Icon, danger: true },
                  ]}
                  trigger={({ open, toggle }) => (
                    <button
                      type="button"
                      className="ui-as-icon-btn"
                      aria-label="Chat options"
                      aria-haspopup="menu"
                      aria-expanded={open}
                      onClick={toggle}
                    >
                      <Icon icon={MoreHorizontalIcon} size={15} />
                    </button>
                  )}
                />
              )}
            </span>
          </header>
          <div ref={threadRef} className="ui-as-chat__thread">
            {loading ? (
              <Loading label="Loading chat" className="ui-as-chat__column">
                <p className="ui-as-chat__user" data-skel="">
                  <Line width={88} />
                </p>
                <div className="ui-as-chat__answer" data-skel="">
                  <p className="ui-acs-p">
                    <Line width={skel.answer[0][0]} />
                  </p>
                  <span className="ui-as-chat__worked">
                    <Skeleton width={15} height={15} radius={3} />
                    <Skeleton width={112} height={8} />
                  </span>
                  {skel.answer.slice(1).map((widths, i) => (
                    <p key={i} className="ui-acs-p">
                      {widths.map((w, j) => (
                        <Line key={j} width={w} />
                      ))}
                    </p>
                  ))}
                  <span className="ui-as-chat__label">
                    <Line width={92} bar={8} />
                  </span>
                  <div className="ui-as-chat__agents">
                    {skel.agents.map((w, i) => (
                      <span key={i} className="ui-as-chat__agent">
                        <Skeleton width={14} height={14} radius={4} />
                        <Skeleton width={w} height={10} />
                      </span>
                    ))}
                  </div>
                </div>
              </Loading>
            ) : empty ? (
              <div className="ui-as-center">
                <EmptyState
                  bare
                  icon={BubbleChatAddIcon}
                  title="No chats yet"
                  text="Start a chat with the orchestrator – it writes the brief and lines up the agents for you."
                  action={
                    <Button variant="secondary" size="sm" icon={<Icon icon={PencilEdit02Icon} size={15} />} onClick={() => props.onNavigate?.("New chat")}>
                      Start a chat
                    </Button>
                  }
                />
              </div>
            ) : (
              <div className="ui-as-chat__column">
                <p className="ui-as-chat__user">Desire-driven</p>
                <div className="ui-as-chat__answer">
                  <p>I&apos;ll pull your bestseller first, then line up the creative generation.</p>
                  <span className="ui-as-chat__worked">
                    <span className="ui-as-chat__mark" aria-hidden="true">
                      {Array.from({ length: 9 }, (_, i) => (
                        <i key={i} />
                      ))}
                    </span>
                    Worked for 3m 38s
                  </span>
                  <p>
                    Your bestseller is the Linen Overshirt (the only product synced so far – Shopify is still importing, so treat that ranking as
                    provisional).
                  </p>
                  <p>
                    Before I brief and generate the ads, I need one thing I can&apos;t infer, because it drives the whole copy structure: how should
                    we sell this shirt?
                  </p>
                  {agents.length > 0 && (
                    <>
                      <span className="ui-as-chat__label">Agents working</span>
                      <div className="ui-as-chat__agents">
                        {agents.map((a, i) => (
                          <span key={i} className="ui-as-chat__agent" data-active={i === 0 || undefined}>
                            <Icon icon={a.icon} size={14} />
                            <span title={a.label}>{a.label}</span>
                          </span>
                        ))}
                      </div>
                    </>
                  )}
                </div>
                <ChatMessages messages={chat.messages} scroller={threadRef} onDone={chat.finish} />
              </div>
            )}
          </div>
          <div className="ui-as-chat__composer">
            <span className="ui-as-chat__route">
              <span className="ui-as-chat__avatar">
                <Icon icon={AiBrain01Icon} size={12} />
              </span>
              <b>Orchestrator</b> Routes each request
            </span>
            <ChatComposer
              placeholder="Ask anything or @ to add context"
              dictation="Draft a short update for the team about this week's progress"
              onSend={(text) => {
                if (!loading && !empty && !chat.busy) chat.send(text);
              }}
              tray={false}
            />
          </div>
        </section>
      </div>
    </AppShell>
  );
}
