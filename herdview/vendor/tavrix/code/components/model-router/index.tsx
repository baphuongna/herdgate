/* Rebuilt from the affectUI Model Router preview DOM, CSS and animation code. */
"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import "./index.css";

export type RouterModel = {
  id: string;
  name: string;
  provider?: string;
  logo?: ReactNode;
  color?: string;
  p95: number;
  cost: number;
};

export type RouterStrategy = {
  id: string;
  label: string;
  shares: Record<string, number>;
};

export type RouterPolicy = {
  strategy: string;
  fallback: { enabled: boolean; from: string; to: string };
};

export type ModelRouterProps = {
  models: RouterModel[];
  strategies: RouterStrategy[];
  live: RouterPolicy;
  version?: number;
  environment?: string;
  onDeploy?: (policy: RouterPolicy) => void | Promise<void>;
  onChange?: (policy: RouterPolicy) => void;
  title?: string;
  className?: string;
};

const PALETTE = [
  "var(--aui-red, #f04438)",
  "var(--aui-amber, #e8b000)",
  "var(--aui-green, #5fc88a)",
  "var(--aui-blue, #0190fe)",
  "var(--aui-purple, #8b5cf6)",
  "var(--aui-pink, #ec4899)",
];

const positive = (n: number | undefined) =>
  typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0;
const money = (n: number) =>
  `$${n >= 1 ? n.toFixed(2) : n >= 0.1 ? n.toFixed(3) : n.toFixed(4)}`;

const normalizedPolicy = (
  policy: RouterPolicy,
  models: RouterModel[],
): RouterPolicy => {
  const ids = models.map((m) => m.id);
  const from = ids.includes(policy.fallback.from)
    ? policy.fallback.from
    : (ids.find((id) => id !== policy.fallback.to) ?? ids[0] ?? "");
  const to =
    ids.includes(policy.fallback.to) && policy.fallback.to !== from
      ? policy.fallback.to
      : (ids.find((id) => id !== from) ?? from);
  return { ...policy, fallback: { ...policy.fallback, from, to } };
};

const reducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const sharesFor = (models: RouterModel[], shares?: Record<string, number>) => {
  const weights = models.map((m) => positive(shares?.[m.id]));
  const total = weights.reduce((sum, n) => sum + n, 0);
  return Object.fromEntries(
    models.map((m, i) => [
      m.id,
      total ? weights[i] / total : 1 / Math.max(1, models.length),
    ]),
  ) as Record<string, number>;
};

const blendedCost = (models: RouterModel[], shares: Record<string, number>) =>
  models.reduce((sum, m) => sum + shares[m.id] * positive(m.cost), 0);

const samePolicy = (a: RouterPolicy, b: RouterPolicy) =>
  a.strategy === b.strategy &&
  a.fallback.enabled === b.fallback.enabled &&
  a.fallback.from === b.fallback.from &&
  a.fallback.to === b.fallback.to;

function Chevron() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function Check() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 13l4 4L19 7" />
    </svg>
  );
}

function Arrow() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 12h16M14 6l6 6-6 6" />
    </svg>
  );
}

function Spinner() {
  return (
    <svg
      className="ui-mrc__spinner"
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeOpacity="0.3" strokeWidth="2.5" />
      <path d="M12 3.5A8.5 8.5 0 0 1 20.5 12" stroke="currentColor" strokeLinecap="round" strokeWidth="2.5" />
    </svg>
  );
}

function Roll({ text }: { text: string }) {
  const [frames, setFrames] = useState([{ t: text, k: 0, out: false }]);
  const key = useRef(0);
  const last = useRef(text);

  useLayoutEffect(() => {
    if (text === last.current) return;
    last.current = text;
    if (reducedMotion()) {
      setFrames([{ t: text, k: ++key.current, out: false }]);
      return;
    }
    setFrames((frames) => [
      ...frames.filter((frame) => !frame.out).map((frame) => ({ ...frame, out: true })),
      { t: text, k: ++key.current, out: false },
    ]);
  }, [text]);

  useEffect(() => {
    if (!frames.some((frame) => frame.out)) return;
    const timer = window.setTimeout(
      () => setFrames((frames) => frames.filter((frame) => !frame.out)),
      460,
    );
    return () => window.clearTimeout(timer);
  }, [frames]);

  return (
    <span className="ui-mrc__roll">
      {frames.map((frame) => (
        <span
          key={frame.k}
          data-out={frame.out ? "" : undefined}
          data-in={frame.k > 0 && !frame.out ? "" : undefined}
          aria-hidden={frame.out || undefined}
        >
          {frame.t}
        </span>
      ))}
    </span>
  );
}

const GAP = 30;
const TOP = 26;
const MAX_H = 186;
const STEPS = 36;
const SPEED = 3.6;

type Streak = { i: number; t0: number; len: number; dur: number; g: SVGGElement };

function Flow({
  models,
  shares,
  color,
  hover,
  setHover,
}: {
  models: RouterModel[];
  shares: Record<string, number>;
  color: (model: RouterModel, i: number) => string;
  hover: string | null;
  setHover: (id: string | null) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const node = box.current;
    if (!node) return;
    const observer = new ResizeObserver(() => setWidth(node.clientWidth));
    observer.observe(node);
    setWidth(node.clientWidth);
    return () => observer.disconnect();
  }, []);

  const height = TOP + Math.max(1, models.length) * GAP;
  const center = TOP + ((models.length - 1) * GAP) / 2;
  const endX = Math.max(90, width - Math.min(MAX_H, Math.max(118, width * 0.44)));
  const bendX = Math.round(4 + (endX - 4) * 0.26);
  const curve = Math.min(64, (endX - bendX) * 0.4);
  const paths = models.map((_, i) => {
    const y = TOP + i * GAP;
    return `M4 ${center}H${bendX}C${bendX + curve * 0.55} ${center} ${bendX + curve * 0.45} ${y} ${bendX + curve} ${y}H${endX}`;
  });
  const lanes = useRef<(SVGPathElement | null)[]>([]);
  const streaks = useRef<(SVGGElement | null)[]>([]);
  const latest = useRef({ shares, models, hover });
  latest.current = { shares, models, hover };

  useEffect(() => {
    if (!width || reducedMotion()) return;
    const alive: Streak[] = [];
    const seeds = models.map(() => Math.random());
    let started = performance.now();
    let frame = 0;
    const free = () => streaks.current.find((g) => g && !alive.some((s) => s.g === g)) ?? null;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - started) / 1000);
      started = now;
      const { shares: next, models: all, hover: active } = latest.current;
      all.forEach((model, i) => {
        for (
          seeds[i] = (seeds[i] ?? 0) + dt * SPEED * (next[model.id] ?? 0);
          seeds[i] >= 1;
          seeds[i]--
        ) {
          const lane = lanes.current[i];
          const g = free();
          const len = lane?.getTotalLength() ?? 0;
          if (!len || !g || !lane) continue;
          const d = lane.getAttribute("d") ?? "";
          g.querySelectorAll("path").forEach((path, j) => {
            const dash = (STEPS * (j + 1)) / 12;
            path.setAttribute("d", d);
            path.style.strokeDasharray = `${dash} ${len + 72}`;
          });
          g.style.stroke = color(model, i);
          g.style.color = color(model, i);
          alive.push({
            i,
            t0: now + Math.random() * 160,
            len,
            dur: (len + STEPS) * (7 + Math.random() * 2),
            g,
          });
        }
      });
      for (let n = alive.length - 1; n >= 0; n--) {
        const streak = alive[n];
        if (now - streak.t0 > streak.dur) {
          streak.g.style.opacity = "0";
          alive.splice(n, 1);
          continue;
        }
        if (now < streak.t0) continue;
        const at = ((now - streak.t0) / streak.dur) * (streak.len + STEPS) - STEPS / 2;
        streak.g.querySelectorAll("path").forEach((path, j) => {
          const dash = (STEPS * (j + 1)) / 12;
          path.style.strokeDashoffset = String(-(at - dash / 2));
        });
        streak.g.style.opacity = active && active !== all[streak.i]?.id ? "0.15" : "1";
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // The animation reads models/shares/hover from latest.current each frame.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, models.length]);

  return (
    <div
      ref={box}
      className="ui-mrc__flow"
      style={{ height: height + 8 }}
      data-hover={hover ? "" : undefined}
    >
      {width ? (
        <svg
          width={width}
          height={height + 8}
          viewBox={`0 0 ${width} ${height + 8}`}
          aria-hidden="true"
        >
          {models.map((model, i) => (
            <g
              key={model.id}
              className="ui-mrc__route"
              style={{ "--ui-mrc-c": color(model, i) } as CSSProperties}
              data-on={hover === model.id ? "" : undefined}
            >
              <path
                d={paths[i]}
                className="ui-mrc__band"
                style={{ strokeWidth: 2 + (shares[model.id] ?? 0) * 16 }}
              />
              <path
                ref={(node) => {
                  lanes.current[i] = node;
                }}
                d={paths[i]}
                className="ui-mrc__line"
              />
              <circle cx={endX} cy={TOP + i * GAP} r="3.5" className="ui-mrc__end" />
            </g>
          ))}
          {Array.from({ length: 18 }, (_, i) => (
            <g
              key={i}
              ref={(node) => {
                streaks.current[i] = node;
              }}
              className="ui-mrc__streak"
              style={{ opacity: 0 }}
            >
              {Array.from({ length: 12 }, (_, j) => (
                <path key={j} />
              ))}
            </g>
          ))}
          <circle cx={4} cy={center} r="3.5" className="ui-mrc__port" />
        </svg>
      ) : null}
      <ul className="ui-mrc__ends" style={{ left: endX + 10 }}>
        {models.map((model, i) => (
          <li
            key={model.id}
            style={{ top: TOP + i * GAP - 11 }}
            data-on={hover === model.id ? "" : undefined}
            onPointerEnter={() => setHover(model.id)}
            onPointerLeave={() => setHover(null)}
          >
            <span className="ui-mrc__logo">
              {model.logo ?? (
                <i className="ui-mrc__dot" style={{ background: color(model, i) }} />
              )}
            </span>
            <span className="ui-mrc__end-name" dir="auto" title={model.name}>
              {model.name}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ModelPick({
  label,
  models,
  color,
  value,
  disabled,
  onChange,
}: {
  label: string;
  models: RouterModel[];
  color: (model: RouterModel, i: number) => string;
  value: string;
  disabled: boolean;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(0);
  const wrap = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const menuId = `ui-mrc-pick${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const index = Math.max(0, models.findIndex((m) => m.id === value));
  const current = models[index];

  useEffect(() => {
    if (open) items.current[focused]?.focus();
  }, [open, focused]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  if (!current) return null;
  return (
    <span ref={wrap} className="ui-mrc__pick">
      <button
        ref={button}
        type="button"
        className="ui-mrc__pick-btn"
        aria-label={`${label}: ${current.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        disabled={disabled}
        onClick={() => {
          setFocused(index);
          setOpen((open) => !open);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setFocused(index);
            setOpen(true);
          }
        }}
      >
        <span className="ui-mrc__pick-logo">
          {current.logo ?? (
            <i className="ui-mrc__dot" style={{ background: color(current, index) }} />
          )}
        </span>
        <span className="ui-mrc__pick-name">{current.name}</span>
        <Chevron />
      </button>
      {open ? (
        <span
          id={menuId}
          role="menu"
          aria-label={label}
          className="ui-mrc__menu"
          onKeyDown={(event: KeyboardEvent<HTMLSpanElement>) => {
            if (event.key === "Escape") return close();
            const step =
              event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
            if (step) {
              event.preventDefault();
              setFocused((focused) => (focused + step + models.length) % models.length);
            } else if (event.key === "Home" || event.key === "End") {
              event.preventDefault();
              setFocused(event.key === "Home" ? 0 : models.length - 1);
            } else if (event.key === "Tab") setOpen(false);
          }}
        >
          <span className="ui-mrc__menu-label" aria-hidden="true">
            {label}
          </span>
          {models.map((model, i) => (
            <button
              key={model.id}
              ref={(node) => {
                items.current[i] = node;
              }}
              type="button"
              role="menuitemradio"
              aria-checked={model.id === value}
              tabIndex={i === focused ? 0 : -1}
              className="ui-mrc__item"
              onClick={() => {
                onChange(model.id);
                close();
              }}
              onPointerMove={() => setFocused(i)}
            >
              <span className="ui-mrc__pick-logo">
                {model.logo ?? (
                  <i className="ui-mrc__dot" style={{ background: color(model, i) }} />
                )}
              </span>
              <span className="ui-mrc__item-name">{model.name}</span>
              <em>{money(positive(model.cost))}</em>
              <span className="ui-mrc__item-check">
                {model.id === value ? <Check /> : null}
              </span>
            </button>
          ))}
        </span>
      ) : null}
    </span>
  );
}

export function ModelRouter({
  models,
  strategies,
  live,
  version = 1,
  environment,
  onDeploy,
  onChange,
  title = "Model router",
  className,
}: ModelRouterProps) {
  const color = (model: RouterModel, i: number) => model.color ?? PALETTE[i % PALETTE.length];
  const [current, setCurrent] = useState(() => ({
    policy: normalizedPolicy(live, models),
    version,
  }));
  const [policy, setPolicy] = useState(() => normalizedPolicy(live, models));
  const [deploying, setDeploying] = useState(false);
  const [deployed, setDeployed] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const deployButton = useRef<HTMLButtonElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  const draft = strategies.find((s) => s.id === policy.strategy) ?? strategies[0];
  const active = strategies.find((s) => s.id === current.policy.strategy) ?? strategies[0];
  const draftShares = useMemo(() => sharesFor(models, draft?.shares), [models, draft]);
  const activeShares = useMemo(() => sharesFor(models, active?.shares), [models, active]);
  const nextCost = blendedCost(models, draftShares);
  const liveCost = blendedCost(models, activeShares);
  const delta = liveCost ? Math.round(((nextCost - liveCost) / liveCost) * 100) : 0;
  const dirty = !samePolicy(policy, current.policy);

  const update = (next: RouterPolicy) => {
    setPolicy(next);
    setDeployed(false);
    onChange?.(next);
  };

  const deploy = async () => {
    if (!dirty || deploying) return;
    setDeploying(true);
    try {
      await Promise.all([
        onDeploy?.(policy),
        new Promise((resolve) => window.setTimeout(resolve, reducedMotion() ? 0 : 900)),
      ]);
      setCurrent((prev) => ({ policy, version: prev.version + 1 }));
      setDeployed(true);
    } finally {
      setDeploying(false);
    }
  };

  const moveTab = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + strategies.length) % strategies.length;
    tabs.current[next]?.focus();
    update({ ...policy, strategy: strategies[next].id });
  };

  return (
    <section className={["ui-mrc", className].filter(Boolean).join(" ")} aria-label={title}>
      <div className="ui-mrc__head">
        <b className="ui-mrc__title">{title}</b>
        {environment ? (
          <span className="ui-mrc__env" title={`Live on ${environment}`}>
            <i aria-hidden="true" />
            <span>{environment}</span>
          </span>
        ) : null}
      </div>

      <div className="ui-mrc__summary">
        <div className="ui-mrc__cost">
          <p className="ui-mrc__label">
            Blended cost
            {delta === 0 || !dirty ? (
              <span className="ui-mrc__quiet">{dirty ? "Same as live" : "Live policy"}</span>
            ) : (
              <span className="ui-mrc__delta" data-up={delta > 0 ? "" : undefined}>
                <Roll text={`${delta > 0 ? "+" : "−"}${Math.abs(delta)}%`} /> vs live
              </span>
            )}
          </p>
          <p className="ui-mrc__price">
            <b><Roll text={money(nextCost)} /></b>
            <span>/ 1K tokens</span>
          </p>
        </div>
        <div className="ui-mrc__tabs" role="radiogroup" aria-label="Strategy">
          {strategies.map((strategy, i) => {
            const on = strategy.id === draft?.id;
            return (
              <button
                key={strategy.id}
                ref={(node) => {
                  tabs.current[i] = node;
                }}
                type="button"
                role="radio"
                aria-checked={on}
                tabIndex={on ? 0 : -1}
                className="ui-mrc__tab"
                onClick={() => update({ ...policy, strategy: strategy.id })}
                onKeyDown={(event) => moveTab(event, i)}
              >
                <span title={strategy.label}>{strategy.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {models.length ? (
        <Flow models={models} shares={draftShares} color={color} hover={hover} setHover={setHover} />
      ) : (
        <p className="ui-mrc__empty">No models to route to</p>
      )}

      {models.length ? (
        <table className="ui-mrc__routes" data-hover={hover ? "" : undefined}>
          <thead>
            <tr>
              <th scope="col">Routes</th>
              <th scope="col">Share</th>
              <th scope="col" className="ui-mrc__lat">p95</th>
              <th scope="col">$ / 1K</th>
            </tr>
          </thead>
          <tbody>
            {models.map((model, i) => {
              const share = Math.round(draftShares[model.id] * 100);
              return (
                <tr
                  key={model.id}
                  style={{ "--ui-mrc-c": color(model, i) } as CSSProperties}
                  data-on={hover === model.id ? "" : undefined}
                  onPointerEnter={() => setHover(model.id)}
                  onPointerLeave={() => setHover(null)}
                >
                  <th scope="row">
                    <span className="ui-mrc__model">
                      <span className="ui-mrc__logo">
                        {model.logo ?? <i className="ui-mrc__dot" />}
                      </span>
                      <span
                        className="ui-mrc__name"
                        dir="auto"
                        title={model.provider ? `${model.name} · ${model.provider}` : model.name}
                      >
                        {model.name}
                      </span>
                    </span>
                  </th>
                  <td>
                    <span className="ui-mrc__share">
                      <span className="ui-mrc__bar" aria-hidden="true">
                        <i style={{ width: `${draftShares[model.id] * 100}%` }} />
                      </span>
                      <Roll text={`${share}%`} />
                    </span>
                  </td>
                  <td className="ui-mrc__lat">{positive(model.p95).toFixed(2)} s</td>
                  <td>{money(positive(model.cost))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : null}

      {models.length > 1 ? (
        <div className="ui-mrc__fallback" data-off={policy.fallback.enabled ? undefined : ""}>
          <button
            type="button"
            role="switch"
            aria-checked={policy.fallback.enabled}
            aria-label="Fallback"
            className="ui-mrc__switch"
            onClick={() =>
              update({
                ...policy,
                fallback: { ...policy.fallback, enabled: !policy.fallback.enabled },
              })
            }
          >
            <i aria-hidden="true" />
          </button>
          <b>Fallback</b>
          <span className="ui-mrc__rule">
            <ModelPick
              label="If this model fails"
              models={models}
              color={color}
              value={policy.fallback.from}
              disabled={!policy.fallback.enabled}
              onChange={(id) =>
                update({
                  ...policy,
                  fallback: {
                    ...policy.fallback,
                    from: id,
                    to: id === policy.fallback.to ? policy.fallback.from : policy.fallback.to,
                  },
                })
              }
            />
            <span className="ui-mrc__arrow" aria-hidden="true"><Arrow /></span>
            <ModelPick
              label="Retry on"
              models={models}
              color={color}
              value={policy.fallback.to}
              disabled={!policy.fallback.enabled}
              onChange={(id) =>
                update({
                  ...policy,
                  fallback: {
                    ...policy.fallback,
                    to: id,
                    from: id === policy.fallback.from ? policy.fallback.to : policy.fallback.from,
                  },
                })
              }
            />
          </span>
        </div>
      ) : null}

      <div className="ui-mrc__foot">
        <p className="ui-mrc__status" aria-live="polite">
          <i
            data-state={deploying ? "busy" : dirty ? "dirty" : "live"}
            aria-hidden="true"
          />
          <span>
            Policy v{current.version}
            {deploying
              ? " · Deploying…"
              : dirty
                ? " · Unsaved changes"
                : environment
                  ? ` · ${deployed ? "Deployed to" : "Live on"} ${environment}`
                  : " · Live"}
          </span>
        </p>
        {dirty && !deploying ? (
          <button
            type="button"
            className="ui-mrc__ghost"
            onClick={() => {
              update(current.policy);
              deployButton.current?.focus();
            }}
          >
            Revert
          </button>
        ) : null}
        <button
          ref={deployButton}
          type="button"
          className="ui-mrc__deploy"
          aria-disabled={!dirty || deploying}
          onClick={deploy}
        >
          {deploying ? <Spinner /> : deployed && !dirty ? <Check /> : null}
          {deploying ? "Deploying" : deployed && !dirty ? "Deployed" : "Deploy policy"}
        </button>
      </div>
    </section>
  );
}

export default ModelRouter;
