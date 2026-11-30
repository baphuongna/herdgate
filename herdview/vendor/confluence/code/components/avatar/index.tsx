/* Adapted from Affect UI (components/avatar-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import {
  Children,
  cloneElement,
  isValidElement,
  useState,
  type ComponentPropsWithRef,
  type CSSProperties,
  type ReactElement,
} from "react";

/*
 * Avatar – a single self-contained file, clean style.
 * A person's picture, falling back to their initials on a soft color of their own; workspaces as rounded squares; an
 * agent as its own pixel mark that twinkles while it works; a status dot; and AvatarGroup, which overlaps them and
 * ends in +N.
 */

export type AvatarSize = 20 | 24 | 32 | 40;

export type AvatarProps = Omit<ComponentPropsWithRef<"span">, "children"> & {
  /** Who it is – the initials, the accessible name and the color come from it */
  name?: string;
  /** The picture; while it loads, and when it fails, the initials show instead */
  src?: string;
  /** 20, 24, 32 or 40 pixels */
  size?: AvatarSize;
  /** circle: people · square: a rounded square for workspaces, teams and agents */
  shape?: "circle" | "square";
  /** A dot on the corner: online green, away amber, busy red – also read out after the name */
  status?: "online" | "away" | "busy";
  /** person: picture or initials · agent: the agent's pixel mark, never initials */
  kind?: "person" | "agent";
  /** What the color and an agent's pattern are made from, e.g. a user or agent id – the name when left out */
  seed?: string;
  /** agent: the mark's color – blue when left out */
  color?: string;
  /** agent: the mark twinkles in a wave while the agent works */
  working?: boolean;
};

export function Avatar({
  name,
  src,
  size = 32,
  shape,
  status,
  kind = "person",
  seed,
  color,
  working,
  className,
  style,
  ...rest
}: AvatarProps) {
  // The picture that failed or finished loading – kept per src, so a new src tries again
  const [failed, setFailed] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<string | null>(null);

  const agent = kind === "agent";
  const scale = SIZES.includes(size) ? size : 32;
  const form = shape === "circle" || shape === "square" ? shape : agent ? "square" : "circle";
  const key = (seed ?? name ?? "").trim();
  const showImage = !!src && failed !== src;
  const ready = showImage && loaded === src;
  const who = name?.trim();
  // "Mara Lindqvist, online" – an aria-label of your own wins; with no name at all it is left to the text beside it
  const label = rest["aria-label"] ?? (who ? (status && STATUS_LABEL[status] ? `${who}, ${STATUS_LABEL[status]}` : who) : undefined);

  return (
    <>
      <span
        className={["ui-avtc", className].filter(Boolean).join(" ")}
        data-size={scale}
        data-shape={form}
        data-kind={agent ? "agent" : "person"}
        data-hue={agent || !key ? undefined : hueOf(key)}
        data-ready={ready ? "" : undefined}
        data-working={agent && working ? "" : undefined}
        role={label ? "img" : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : true}
        style={agent && color ? ({ "--ui-avtc-mark": color, ...style } as CSSProperties) : style}
        {...rest}
      >
        <span className="ui-avtc__face">
          {agent ? <Mark cells={pattern(key || "agent")} /> : <Initials name={name ?? ""} />}
          {showImage && (
            <img
              className="ui-avtc__img"
              src={src}
              alt=""
              loading="lazy"
              decoding="async"
              draggable={false}
              onLoad={() => setLoaded(src)}
              onError={() => setFailed(src)}
              // A cached picture can finish before React listens – take it as loaded right away
              ref={(el) => {
                if (el?.complete && el.naturalWidth > 0) setLoaded(src);
              }}
            />
          )}
        </span>
        {status && STATUS_LABEL[status] && <span className="ui-avtc__status" data-status={status} aria-hidden="true" />}
      </span>
    </>
  );
}

export type AvatarGroupProps = ComponentPropsWithRef<"div"> & {
  /** How many avatars show before the rest becomes +N */
  max?: number;
  /** The size of every avatar in the group and of the +N */
  size?: AvatarSize;
  /** How many there are in all, when you pass only the first few – +N counts from it */
  total?: number;
};

/** Avatars that overlap, each cut out of the one before by a ring in the background color, ending in +N */
export function AvatarGroup({ max = 4, size = 32, total, className, children, ...rest }: AvatarGroupProps) {
  const items = Children.toArray(children).filter(isValidElement) as ReactElement<AvatarProps>[];
  const scale = SIZES.includes(size) ? size : 32;
  const limit = Math.max(1, Math.floor(Number.isFinite(max) ? max : 4));
  const all = Math.max(items.length, Math.floor(Number.isFinite(total) ? (total as number) : 0));
  const shown = items.slice(0, limit);
  const more = all - shown.length;
  const last = shown[shown.length - 1]?.props.shape ?? (shown[shown.length - 1]?.props.kind === "agent" ? "square" : "circle");

  return (
    <>
      <div role="group" className={["ui-avtc__group", className].filter(Boolean).join(" ")} data-size={scale} {...rest}>
        {shown.map((item) => (item.type === Avatar ? cloneElement(item, { size: scale }) : item))}
        {more > 0 && (
          <span className="ui-avtc__more" data-shape={last} role="img" aria-label={`${new Intl.NumberFormat().format(more)} more`}>
            {more > 99 ? "99+" : `+${more}`}
          </span>
        )}
      </div>
    </>
  );
}

const SIZES: number[] = [20, 24, 32, 40];
const STATUS_LABEL: Record<string, string> = { online: "online", away: "away", busy: "busy" };

/** One of eight soft colors, always the same for the same name or id */
const hueOf = (key: string) => {
  let h = 7;
  for (const c of key) h = (h * 31 + c.codePointAt(0)!) >>> 0;
  return String(h % 8);
};

/* ---------- Initials ---------- */

type Segmenter = { segment: (text: string) => Iterable<{ segment: string }> };
let segmenter: Segmenter | null | undefined;
/** Whole characters – "é", "👩🏽‍💻" and flags stay one – with Intl.Segmenter where it exists */
const graphemes = (text: string): string[] => {
  if (segmenter === undefined) {
    const S = (Intl as unknown as { Segmenter?: new (locale?: string, options?: { granularity: string }) => Segmenter }).Segmenter;
    segmenter = S ? new S(undefined, { granularity: "grapheme" }) : null;
  }
  return segmenter ? Array.from(segmenter.segment(text), (s) => s.segment) : Array.from(text);
};
const LETTER = /[\p{L}\p{N}]/u;
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
/** "III", "Jr." and the like close a name but don't make an initial – "Christopher Montgomery III" is CM */
const SUFFIX = /^(jr|sr|ii|iii|iv|vi|phd|md|esq)\.?$/i;

/** Initials from the first and last word: "Mara Lindqvist" → ML, "Cher" → C, "🦊 Fox Team" → 🦊, "(Ana) Ruiz" → AR */
function initialsOf(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "";
  const lead = graphemes(words[0])[0];
  if (lead && EMOJI.test(lead) && !LETTER.test(lead)) return lead;
  // Each word's first letter or digit, skipping quotes, brackets and other marks in front of it
  const firsts = words
    .filter((w, i, all) => !(i > 0 && i === all.length - 1 && SUFFIX.test(w)))
    .map((w) => graphemes(w).find((g) => LETTER.test(g)))
    .filter((g): g is string => !!g);
  if (!firsts.length) return lead ?? "";
  const pair = firsts.length > 1 ? firsts[0] + firsts[firsts.length - 1] : firsts[0];
  return pair.toLocaleUpperCase();
}

function Initials({ name }: { name: string }) {
  const text = initialsOf(name);
  return (
    <span className="ui-avtc__initials" dir="auto" aria-hidden="true">
      {text || (
        // No name: a person outline – Hugeicons Free (MIT, © Hugeicons, hugeicons.com)
        <svg className="ui-avtc__anon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 21C19.713 17.269 16.729 14.315 12.995 14.066L12 14C11.645 14.01 11.313 14.023 11.001 14.038C7.3 14.219 4.284 17.306 4 21" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      )}
    </span>
  );
}

/* ---------- The agent's pixel mark ---------- */

/** Twinkle order of the mark – a diagonal wave from the top left */
const WAVE = [0, 120, 240, 120, 240, 360, 240, 360, 480];

/** An agent's own 3×3 pattern, mirrored left to right, from its id – never fewer than five squares */
const pattern = (id: string) => {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  for (let k = 0; k < 64; k++) {
    const bits = (h >> (k % 26)) & 63;
    const cells = [0, 1, 2].flatMap((r) => {
      const a = (bits >> (r * 2)) & 1;
      const b = (bits >> (r * 2 + 1)) & 1;
      return [a, b, a];
    });
    if (cells.filter(Boolean).length >= 5) return cells;
    h = (h * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
};

function Mark({ cells }: { cells: number[] }) {
  return (
    <span className="ui-avtc__mark" aria-hidden="true">
      {cells.map((on, i) => (
        <i key={i} data-on={on ? "" : undefined} style={tailwindStyle({ animationDelay: `${WAVE[i]}ms` })} />
      ))}
    </span>
  );
}

// Only runtime values are set inline; Tailwind owns the declarations.
function tailwindStyle(style: import("react").CSSProperties | undefined): import("react").CSSProperties | undefined {
  if (!style) return style;
  const bindings: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(style)) {
    if (value == null) continue;
    switch (key) {
      case "animationDelay": bindings["--aui-tw-animation-delay"] = value; break;
      default: bindings[key] = value;
    }
  }
  return bindings as import("react").CSSProperties;
}
