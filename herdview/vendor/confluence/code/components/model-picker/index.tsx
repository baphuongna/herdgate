/* Model Picker – rebuilt from the upstream Clean preview's DOM, CSS and motion. */
"use client";

import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";

export type PickerModel = {
  id: string;
  name: string;
  description?: string;
  icon?: ReactNode;
  /** Strengths 1–5; cost 5 is the most expensive. Leave all three out for a router like Auto */
  speed?: number;
  quality?: number;
  cost?: number;
  latencyMs?: number;
  pricePerM?: number;
};
export type PickerEffort = "low" | "medium" | "high";

export type ModelPickerProps = {
  models?: PickerModel[];
  value?: string;
  defaultValue?: string;
  onChange?: (id: string) => void;
  thinking?: boolean;
  defaultThinking?: boolean;
  onThinkingChange?: (on: boolean) => void;
  webSearch?: boolean;
  defaultWebSearch?: boolean;
  onWebSearchChange?: (on: boolean) => void;
  effort?: PickerEffort;
  defaultEffort?: PickerEffort;
  onEffortChange?: (effort: PickerEffort) => void;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  align?: "start" | "end";
  side?: "bottom" | "top";
  className?: string;
};

const EFFORTS: { id: PickerEffort; label: string }[] = [
  { id: "low", label: "Low" },
  { id: "medium", label: "Medium" },
  { id: "high", label: "High" },
];
const MULTIPLIER: Record<PickerEffort, number> = { low: 1.6, medium: 2.5, high: 4 };
const METERS = [
  { key: "speed", label: "Speed" },
  { key: "quality", label: "Quality" },
  { key: "cost", label: "Cost" },
] as const;

const easeOut = (t: number) => 1 - (1 - t) ** 4;
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const steps5 = (value: number) => Number.isFinite(value) ? Math.max(0, Math.min(5, Math.round(value))) : 0;
const pad2 = (value: number) => String(value).padStart(2, "0");
const duration = (ms: number) => {
  const seconds = Math.max(0, ms) / 1e3;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${pad2(Math.floor(seconds % 60))}s`;
  return `${Math.floor(minutes / 60)}h ${pad2(minutes % 60)}m`;
};
const money = (value: number, price: number) => {
  if (price > 0 && price < 0.01) return `<$0.01`;
  const digits = Number.isInteger(price) ? 0 : 2;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
};
const optional = (value: number | undefined) => value !== undefined && Number.isFinite(value) ? value : undefined;
const initial = (name: string) => (name.match(/[\p{L}\p{N}]/u)?.[0] ?? "").toUpperCase();

function useTween(target: Record<string, number>, ms: number) {
  const [values, setValues] = useState(target);
  const previous = useRef(target);
  const key = JSON.stringify(target);
  useEffect(() => {
    const end = JSON.parse(key) as Record<string, number>;
    const start = { ...previous.current };
    if (reduced() || Object.keys(end).every((k) => start[k] === end[k])) {
      previous.current = end;
      setValues(end);
      return;
    }
    const t0 = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - t0) / ms);
      const eased = easeOut(progress);
      const next: Record<string, number> = {};
      for (const k in end) next[k] = (start[k] ?? end[k]) + (end[k] - (start[k] ?? end[k])) * eased;
      previous.current = next;
      setValues(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [key, ms]);
  return values;
}

function Swap({ id, children }: { id: string; children: ReactNode }) {
  const last = useRef({ id, node: children });
  const [shown, setShown] = useState(id);
  const [outgoing, setOutgoing] = useState<{ id: string; node: ReactNode } | null>(null);
  if (shown !== id) {
    setShown(id);
    setOutgoing(last.current);
  }
  last.current = { id, node: children };
  useEffect(() => {
    if (!outgoing) return;
    const timer = window.setTimeout(() => setOutgoing(null), 260);
    return () => window.clearTimeout(timer);
  }, [outgoing]);
  return (
    <span className="ui-mdpc__swap">
      {outgoing && <span className="ui-mdpc__swap-item" data-out="" aria-hidden="true" key={`out-${outgoing.id}`}>{outgoing.node}</span>}
      <span className="ui-mdpc__swap-item" dir="auto" key={id}>{children}</span>
    </span>
  );
}

const STROKE = { stroke: "currentColor", strokeWidth: 1.2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const Chevron = () => (
  <svg className="ui-mdpc__chevron" width="16" height="16" viewBox="0 0 12 12" fill="none" aria-hidden="true">
    <path d="m3 4.5 3 3 3-3" {...STROKE} />
  </svg>
);
const Check = () => (
  <svg className="ui-mdpc__check" width="16" height="16" viewBox="0 0 14 14" fill="none" aria-hidden="true">
    <path d="m3.4 7.3 2.4 2.4 4.8-5.2" {...STROKE} strokeWidth={1.3} />
  </svg>
);
const Bulb = () => (
  <svg width="16" height="16" viewBox="0 0 14 14" fill="none" aria-hidden="true">
    <path d="M5.3 10.6h3.4M5.8 12.3h2.4M7 1.7a3.9 3.9 0 0 0-2.3 7c.4.3.6.7.6 1.1v.1h3.4v-.1c0-.4.2-.8.6-1.1A3.9 3.9 0 0 0 7 1.7Z" {...STROKE} />
  </svg>
);
const Globe = () => (
  <svg width="16" height="16" viewBox="0 0 14 14" fill="none" aria-hidden="true">
    <circle cx="7" cy="7" r="5.3" {...STROKE} />
    <path d="M1.9 7h10.2M7 1.7c1.4 1.5 2 3.3 2 5.3s-.6 3.8-2 5.3c-1.4-1.5-2-3.3-2-5.3s.6-3.8 2-5.3Z" {...STROKE} />
  </svg>
);
const Glyph = ({ model }: { model: PickerModel }) => (
  <span className="ui-mdpc__glyph" aria-hidden="true">{model.icon ?? initial(model.name)}</span>
);

type OptionProps = {
  model: PickerModel;
  index: number;
  optionId: string;
  selected: boolean;
  active: boolean;
  lit: boolean;
  onPoint: (index: number) => void;
  onPick: (index: number) => void;
};

const Option = memo(function Option({ model, index, optionId, selected, active, lit, onPoint, onPick }: OptionProps) {
  const hasBars = model.speed !== undefined || model.quality !== undefined || model.cost !== undefined;
  return (
    <div
      id={optionId}
      role="option"
      aria-selected={selected}
      aria-label={`${model.name}${model.description ? `, ${model.description}` : ""}${hasBars ? `. Speed ${steps5(model.speed ?? 0)}, quality ${steps5(model.quality ?? 0)}, cost ${steps5(model.cost ?? 0)} of 5` : ""}`}
      className="ui-mdpc__option"
      data-active={active ? "" : undefined}
      data-lit={lit ? "" : undefined}
      onPointerEnter={(event: ReactPointerEvent<HTMLDivElement>) => { if (event.pointerType === "mouse") onPoint(index); }}
      onClick={() => onPick(index)}
    >
      <Glyph model={model} />
      <span className="ui-mdpc__text">
        <span className="ui-mdpc__title">
          <span className="ui-mdpc__title-name" dir="auto" title={model.name}>{model.name}</span>
          {selected && <Check />}
        </span>
        {model.description && <span className="ui-mdpc__desc" dir="auto" title={model.description}>{model.description}</span>}
      </span>
      {hasBars ? (
        <span className="ui-mdpc__bars" aria-hidden="true">
          {METERS.map((meter, column) => {
            const count = steps5(model[meter.key] ?? 0);
            return (
              <span className="ui-mdpc__meter" key={meter.key} style={{ "--c": column } as CSSProperties}>
                {[0, 1, 2, 3, 4].map((segment) => (
                  <span
                    className="ui-mdpc__seg"
                    key={segment}
                    data-on={segment < count ? "" : undefined}
                    style={{ "--s": segment } as CSSProperties}
                  />
                ))}
              </span>
            );
          })}
        </span>
      ) : <span className="ui-mdpc__varies" aria-hidden="true">Varies</span>}
    </div>
  );
});

export function ModelPicker({
  models,
  value,
  defaultValue,
  onChange,
  thinking,
  defaultThinking = false,
  onThinkingChange,
  webSearch,
  defaultWebSearch = false,
  onWebSearchChange,
  effort,
  defaultEffort = "medium",
  onEffortChange,
  open,
  defaultOpen = false,
  onOpenChange,
  align = "start",
  side = "bottom",
  className,
}: ModelPickerProps) {
  const list = models ?? [];
  const uid = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionsRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const segmentedRef = useRef<HTMLDivElement>(null);
  const [chosenId, setChosenId] = useState(defaultValue ?? list[0]?.id);
  const [thinkingOn, setThinkingOn] = useState(defaultThinking);
  const [webOn, setWebOn] = useState(defaultWebSearch);
  const [effortLevel, setEffortLevel] = useState<PickerEffort>(defaultEffort);
  const [expanded, setExpanded] = useState(defaultOpen);
  const chosenIndex = Math.max(0, list.findIndex((model) => model.id === chosenId));
  const chosenModel = list[chosenIndex];
  const [activeIndex, setActiveIndex] = useState(chosenIndex);
  const [pointing, setPointing] = useState(false);
  const [swapId, setSwapId] = useState<string | null>(null);
  const shownModel = list[pointing ? activeIndex : chosenIndex] ?? chosenModel;
  const isOpen = open ?? expanded;
  const isThinking = thinking ?? thinkingOn;
  const isWeb = webSearch ?? webOn;
  const level = effort ?? effortLevel;

  const setOpen = (next: boolean, focus?: "list" | "trigger") => {
    if (next !== isOpen) {
      if (next) {
        setActiveIndex(chosenIndex);
        setPointing(false);
      } else setSwapId(null);
      setExpanded(next);
      onOpenChange?.(next);
    }
    if (focus === "list") requestAnimationFrame(() => optionsRef.current?.focus({ preventScroll: true }));
    if (focus === "trigger") triggerRef.current?.focus({ preventScroll: true });
  };
  const wasOpen = useRef(isOpen);
  useEffect(() => {
    if (isOpen && !wasOpen.current) {
      setActiveIndex(chosenIndex);
      setPointing(false);
    }
    wasOpen.current = isOpen;
  }, [isOpen, chosenIndex]);

  const [shift, setShift] = useState(0);
  useLayoutEffect(() => {
    if (!isOpen) return;
    const measure = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      const width = popRef.current?.offsetWidth ?? 0;
      if (!rect || !width) return;
      const viewport = document.documentElement.clientWidth;
      const left = align === "end" ? rect.right - width : rect.left;
      setShift(left < 12 ? 12 - left : left + width > viewport - 12 ? Math.min(0, viewport - 12 - (left + width)) : 0);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [isOpen, align]);

  useEffect(() => {
    if (!isOpen) return;
    const onDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  });

  const [thumb, setThumb] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const button = segmentedRef.current?.querySelector<HTMLElement>(`[data-effort="${level}"]`);
    if (button) setThumb({ x: button.offsetLeft, w: button.offsetWidth });
  }, [level, isOpen, isThinking]);

  const inRoot = () => rootRef.current?.contains(document.activeElement) ?? false;
  const pick = (index: number) => {
    const model = list[index];
    if (!model) return;
    setChosenId(model.id);
    if (model.id !== chosenId) onChange?.(model.id);
    setOpen(false, inRoot() ? "trigger" : undefined);
  };
  const flipThinking = () => {
    setThinkingOn(!isThinking);
    onThinkingChange?.(!isThinking);
  };
  const flipWeb = () => {
    setWebOn(!isWeb);
    onWebSearchChange?.(!isWeb);
  };
  const chooseEffort = (next: PickerEffort) => {
    setEffortLevel(next);
    if (next !== level) onEffortChange?.(next);
  };
  const handlers = useRef({ point: (_index: number) => {}, pick: (_index: number) => {} });
  handlers.current.point = (index) => { setActiveIndex(index); setPointing(true); };
  handlers.current.pick = pick;
  const onPoint = useCallback((index: number) => handlers.current.point(index), []);
  const onPick = useCallback((index: number) => handlers.current.pick(index), []);

  useEffect(() => {
    const container = optionsRef.current;
    const option = container?.children[activeIndex] as HTMLElement | undefined;
    if (!isOpen || !container || !option) return;
    if (option.offsetTop < container.scrollTop) container.scrollTop = option.offsetTop;
    else if (option.offsetTop + option.offsetHeight > container.scrollTop + container.clientHeight) {
      container.scrollTop = option.offsetTop + option.offsetHeight - container.clientHeight;
    }
  }, [activeIndex, isOpen]);

  const onTriggerKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true, "list");
    }
  };
  const onListKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const count = list.length;
    if (!count) return;
    const move = (index: number) => {
      event.preventDefault();
      setActiveIndex(((index % count) + count) % count);
      setPointing(true);
    };
    if (event.key === "ArrowDown") move(activeIndex + 1);
    else if (event.key === "ArrowUp") move(activeIndex - 1);
    else if (event.key === "Home") move(0);
    else if (event.key === "End") move(count - 1);
    else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      pick(activeIndex);
    }
  };
  const onEffortKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = EFFORTS.findIndex((item) => item.id === level);
    const direction = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1
      : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!direction) return;
    event.preventDefault();
    const next = EFFORTS[(at + direction + EFFORTS.length) % EFFORTS.length];
    chooseEffort(next.id);
    rootRef.current?.querySelector<HTMLButtonElement>(`[data-effort="${next.id}"]`)?.focus();
  };
  const onRootKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && isOpen) {
      event.stopPropagation();
      setOpen(false, "trigger");
    }
  };
  const onRootBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (isOpen && event.relatedTarget && !rootRef.current?.contains(event.relatedTarget as Node)) setOpen(false);
  };

  const multiplier = isThinking ? MULTIPLIER[level] : 1;
  const latency = optional(shownModel?.latencyMs);
  const price = optional(shownModel?.pricePerM);
  const targetLatency = (latency ?? 0) * multiplier;
  const targetPrice = price ?? 0;
  const tween = useTween({ latency: targetLatency, price: targetPrice }, 560);
  const hasNumbers = latency !== undefined || price !== undefined;
  let caption: ReactNode;
  let captionId: string;
  let captionLabel: string;
  if (swapId === "search") {
    caption = isWeb ? "Looks things up on the web when it helps" : "Answers from what it already knows";
    captionId = `search-${isWeb}`;
    captionLabel = String(caption);
  } else if (!hasNumbers) {
    caption = shownModel?.description ?? shownModel?.name ?? "";
    captionId = `plain-${shownModel?.id}`;
    captionLabel = `${shownModel?.name ?? ""}: ${String(caption)}`;
  } else {
    const parts: ReactNode[] = [];
    const spoken: string[] = [];
    if (latency !== undefined) {
      parts.push(<span key="l">~<b>{duration(tween.latency ?? targetLatency)}</b> first token</span>);
      spoken.push(`about ${duration(targetLatency)} to the first token`);
    }
    if (price !== undefined) {
      parts.push(<span key="p"><b>{money(tween.price ?? targetPrice, targetPrice)}</b> / M tokens</span>);
      spoken.push(`${money(targetPrice, targetPrice)} per million tokens`);
    }
    caption = parts.flatMap((part, index) => index ? [<span className="ui-mdpc__dot" key={`d${index}`}> · </span>, part] : [part]);
    captionId = "stats";
    captionLabel = `${shownModel?.name}: ${spoken.join(", ")}`;
  }
  const activeId = list[activeIndex] ? `${uid}-opt-${activeIndex}` : undefined;

  return (
    <div
      ref={rootRef}
      className={["ui-mdpc", className].filter(Boolean).join(" ")}
      data-open={isOpen ? "" : undefined}
      data-align={align}
      data-side={side}
      onKeyDown={onRootKey}
      onBlur={onRootBlur}
    >
      <style href="ui-model-picker-clean" precedence="default">{CSS}</style>
      <button
        ref={triggerRef}
        type="button"
        className="ui-mdpc__trigger"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={`${uid}-menu`}
        aria-label={`Model: ${chosenModel?.name ?? "none"}${isThinking ? ", extended thinking" : ""}`}
        onClick={() => setOpen(!isOpen, isOpen ? undefined : "list")}
        onKeyDown={onTriggerKey}
      >
        {chosenModel && <Glyph model={chosenModel} />}
        <span className="ui-mdpc__name" title={chosenModel?.name}>
          <Swap id={chosenModel?.id ?? "none"}>{chosenModel?.name ?? "Choose a model"}</Swap>
        </span>
        <span className="ui-mdpc__flag" data-on={isThinking ? "" : undefined} aria-hidden="true"><span><Bulb /></span></span>
        <Chevron />
      </button>
      <div
        id={`${uid}-menu`}
        ref={popRef}
        className="ui-mdpc__pop"
        style={shift ? { translate: `${shift}px 0` } : undefined}
        role="dialog"
        aria-label="Model settings"
        inert={!isOpen}
      >
        <div className="ui-mdpc__card">
          <div className="ui-mdpc__head" aria-hidden="true">
            <span>Model</span>
            <span className="ui-mdpc__cols">{METERS.map((meter) => <span key={meter.key}>{meter.label}</span>)}</span>
          </div>
          {list.length === 0 && <div className="ui-mdpc__empty">No models available</div>}
          <div
            ref={optionsRef}
            className="ui-mdpc__list"
            role="listbox"
            aria-label="Model"
            tabIndex={0}
            aria-activedescendant={isOpen ? activeId : undefined}
            data-pointing={pointing ? "" : undefined}
            onKeyDown={onListKey}
            onPointerLeave={() => setPointing(false)}
          >
            {list.map((model, index) => (
              <Option
                key={model.id}
                model={model}
                index={index}
                optionId={`${uid}-opt-${index}`}
                selected={index === chosenIndex}
                active={index === activeIndex}
                lit={model.id === shownModel?.id}
                onPoint={onPoint}
                onPick={onPick}
              />
            ))}
          </div>
          <div className="ui-mdpc__settings">
            <button type="button" role="switch" aria-checked={isThinking} className="ui-mdpc__toggle" onClick={flipThinking}>
              <span className="ui-mdpc__toggle-icon"><Bulb /></span>
              <span className="ui-mdpc__toggle-label">Extended thinking</span>
              <span className="ui-mdpc__switch" aria-hidden="true" />
            </button>
            <div className="ui-mdpc__fold" data-open={isThinking ? "" : undefined} inert={!isThinking}>
              <div className="ui-mdpc__clip">
                <div className="ui-mdpc__effort">
                  <span className="ui-mdpc__effort-label" id={`${uid}-effort`}>Effort</span>
                  <div
                    ref={segmentedRef}
                    className="ui-mdpc__segmented"
                    role="radiogroup"
                    aria-labelledby={`${uid}-effort`}
                    style={thumb ? ({ "--x": `${thumb.x}px`, "--w": `${thumb.w}px` } as CSSProperties) : undefined}
                    onKeyDown={onEffortKey}
                  >
                    <span className="ui-mdpc__thumb" aria-hidden="true" />
                    {EFFORTS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        role="radio"
                        aria-checked={item.id === level}
                        tabIndex={item.id === level ? 0 : -1}
                        data-effort={item.id}
                        className="ui-mdpc__seg-btn"
                        onClick={() => chooseEffort(item.id)}
                      >{item.label}</button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isWeb}
              className="ui-mdpc__toggle"
              onClick={flipWeb}
              onPointerEnter={(event) => { if (event.pointerType === "mouse") setSwapId("search"); }}
              onPointerLeave={() => setSwapId(null)}
              onFocus={() => setSwapId("search")}
              onBlur={() => setSwapId(null)}
            >
              <span className="ui-mdpc__toggle-icon"><Globe /></span>
              <span className="ui-mdpc__toggle-label">Web search</span>
              <span className="ui-mdpc__switch" aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="ui-mdpc__foot">
          <span className="ui-mdpc__caption" aria-hidden="true"><Swap id={captionId}>{caption}</Swap></span>
          <span className="ui-mdpc__keys" aria-hidden="true"><kbd>↑↓</kbd><kbd>↵</kbd></span>
          <span className="ui-mdpc__sr" aria-live="polite">{isOpen ? captionLabel : ""}</span>
        </div>
      </div>
    </div>
  );
}

export default ModelPicker;

const CSS = `.ui-mdpc{--ui-mdpc-card: #ffffff;--ui-mdpc-strong: var(--aui-ink, #000000);--ui-mdpc-ink: var(--aui-ink, rgba(0, 0, 0, 0.88));--ui-mdpc-text: var(--aui-muted, rgba(0, 0, 0, 0.61));--ui-mdpc-muted: var(--aui-muted, rgba(0, 0, 0, 0.45));--ui-mdpc-faint: var(--aui-placeholder, rgba(0, 0, 0, 0.27));--ui-mdpc-icon: var(--aui-muted, rgba(0, 0, 0, 0.447));--ui-mdpc-line: var(--aui-border, rgba(0, 0, 0, 0.06));--ui-mdpc-line-strong: rgba(0, 0, 0, 0.1);--ui-mdpc-fill: rgba(0, 0, 0, 0.06);--ui-mdpc-wash: var(--aui-subtle, rgba(0, 0, 0, 0.03));--ui-mdpc-bar: rgba(0, 0, 0, 0.2);--ui-mdpc-bar-off: rgba(0, 0, 0, 0.06);--ui-mdpc-switch: rgba(0, 0, 0, 0.1);--ui-mdpc-knob: #ffffff;--ui-mdpc-accent: rgba(0, 96, 226, 0.765);--ui-mdpc-focus: var(--aui-focus, rgba(0, 96, 226, 0.7));--ui-mdpc-shadow-tile: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 1px 1px -1px rgba(0, 0, 0, 0.1);--ui-mdpc-shadow-pop: var(--aui-shadow-popover, 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 12px 28px -10px rgba(0, 0, 0, 0.16), 0 1px 2px 0 rgba(0, 0, 0, 0.05));--ui-mdpc-ease: cubic-bezier(0.32, 0.72, 0.24, 1);position: relative;display: inline-block;max-width: 100%;min-width: 0;font-family: var(--aui-font, "Inter", "InterVariable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif);font-size: 13px;line-height: 20px;font-weight: 400;color: var(--ui-mdpc-ink);text-align: left;-webkit-font-smoothing: antialiased}.ui-mdpc *, .ui-mdpc *::before, .ui-mdpc *::after{box-sizing: border-box}:where(.ui-mdpc) button{appearance: none;margin: 0;padding: 0;border: 0;background: none;font: inherit;color: inherit;text-align: inherit;cursor: pointer;-webkit-tap-highlight-color: transparent}.ui-mdpc button:focus-visible{outline: 2px solid var(--ui-mdpc-focus);outline-offset: 2px}.ui-mdpc svg{display: block;flex: none}.ui-mdpc b{font-weight: 500;color: var(--ui-mdpc-ink)}.ui-mdpc__sr{position: absolute;width: 1px;height: 1px;overflow: hidden;clip-path: inset(50%);white-space: nowrap}.ui-mdpc__trigger{display: inline-flex;align-items: center;gap: 6px;max-width: 100%;height: 28px;padding: 0 6px 0 6px;border-radius: calc(var(--aui-radius, 7px) - 1px);font-weight: 500;color: var(--ui-mdpc-text);white-space: nowrap;transition: background-color 160ms ease, color 160ms ease}.ui-mdpc__trigger:hover, .ui-mdpc[data-open] .ui-mdpc__trigger{background: var(--ui-mdpc-wash);color: var(--ui-mdpc-ink)}.ui-mdpc__trigger .ui-mdpc__glyph{width: 18px;height: 18px;border-radius: 5px;font-size: 10px}.ui-mdpc__trigger .ui-mdpc__glyph > svg{width: 10px;height: 10px}.ui-mdpc__name{display: grid;min-width: 0}.ui-mdpc__chevron{margin-left: -2px;color: var(--ui-mdpc-icon);transition: transform 300ms var(--ui-mdpc-ease)}.ui-mdpc[data-open] .ui-mdpc__chevron{transform: rotate(180deg)}.ui-mdpc__flag{display: grid;grid-template-columns: 0fr;margin-left: -6px;opacity: 0;color: var(--ui-mdpc-accent);transition: grid-template-columns 360ms var(--ui-mdpc-ease), margin 360ms var(--ui-mdpc-ease), opacity 220ms ease}.ui-mdpc__flag > span{min-width: 0;overflow: hidden}.ui-mdpc__flag[data-on]{grid-template-columns: 1fr;margin-left: -2px;opacity: 1;transition: grid-template-columns 360ms var(--ui-mdpc-ease), margin 360ms var(--ui-mdpc-ease), opacity 280ms ease 80ms}.ui-mdpc__glyph{display: grid;flex: none;place-items: center;width: 20px;height: 20px;overflow: hidden;border-radius: 5px;background: var(--ui-mdpc-card);box-shadow: var(--ui-mdpc-shadow-tile);font-size: 10px;font-weight: 500;line-height: 1;color: var(--ui-mdpc-strong)}.ui-mdpc__glyph > svg, .ui-mdpc__glyph > img{width: 12px;height: 12px}.ui-mdpc__pop{position: absolute;z-index: 30;top: calc(100% + 6px);left: 0;width: min(320px, calc(100vw - 32px));container-type: inline-size;border-radius: var(--aui-radius-lg, 10px);background: var(--aui-overlay, var(--ui-mdpc-card));box-shadow: var(--ui-mdpc-shadow-pop);transform-origin: top left;opacity: 0;visibility: hidden;transform: translateY(-4px) scale(0.96);transition: opacity 160ms ease, transform 220ms var(--ui-mdpc-ease), visibility 0s linear 220ms}.ui-mdpc[data-align="end"] .ui-mdpc__pop{left: auto;right: 0;transform-origin: top right}.ui-mdpc[data-side="top"] .ui-mdpc__pop{top: auto;bottom: calc(100% + 6px);transform-origin: bottom left;transform: translateY(4px) scale(0.96)}.ui-mdpc[data-side="top"][data-align="end"] .ui-mdpc__pop{transform-origin: bottom right}.ui-mdpc[data-open] .ui-mdpc__pop{opacity: 1;visibility: visible;transform: none;transition: opacity 200ms ease, transform 320ms var(--ui-mdpc-ease), visibility 0s}.ui-mdpc__card{padding: 4px}.ui-mdpc__head{display: flex;align-items: center;justify-content: space-between;gap: 12px;height: 28px;padding: 4px 8px 0;font-size: 10px;font-weight: 500;line-height: 16px;letter-spacing: 0.5px;text-transform: uppercase;color: var(--ui-mdpc-muted)}.ui-mdpc__cols{display: grid;grid-template-columns: repeat(3, 40px);gap: 8px}.ui-mdpc__cols > span{display: flex;justify-content: center;white-space: nowrap}.ui-mdpc__list{display: grid;gap: 0;border-radius: calc(var(--aui-radius-sm, 5px) + 1px);outline: none;position: relative;max-height: min(360px, 50vh);overflow-y: auto;overscroll-behavior: contain}.ui-mdpc__empty{padding: 14px 8px;font-size: 12px;line-height: 16px;color: var(--ui-mdpc-muted);text-align: center}.ui-mdpc__option{display: flex;align-items: center;gap: 10px;min-height: 44px;padding: 6px 8px;border-radius: calc(var(--aui-radius-sm, 5px) + 1px);cursor: pointer;transition: background-color 90ms ease-out, opacity 200ms ease}.ui-mdpc__list[data-pointing] .ui-mdpc__option[data-active]{background: var(--ui-mdpc-fill)}.ui-mdpc__list:focus-visible{outline: none}.ui-mdpc__list:focus-visible .ui-mdpc__option[data-active]{background: var(--ui-mdpc-fill);outline: 2px solid var(--ui-mdpc-focus);outline-offset: -2px}.ui-mdpc__list[data-pointing] .ui-mdpc__option:not([data-active]){opacity: 0.55}.ui-mdpc__text{display: grid;flex: 1;min-width: 0}.ui-mdpc__title{display: flex;align-items: center;gap: 4px;min-width: 0;font-weight: 500;color: var(--ui-mdpc-strong)}.ui-mdpc__title-name{min-width: 0;overflow: hidden;white-space: nowrap;text-overflow: ellipsis}.ui-mdpc__check{color: var(--ui-mdpc-accent);animation: ui-mdpc-pop 320ms var(--ui-mdpc-ease) both}.ui-mdpc__desc{overflow: hidden;font-size: 12px;line-height: 16px;color: var(--ui-mdpc-text);white-space: nowrap;text-overflow: ellipsis}.ui-mdpc__bars{display: grid;flex: none;grid-template-columns: repeat(3, 40px);gap: 8px}.ui-mdpc__meter{display: grid;grid-template-columns: repeat(5, 1fr);gap: 2px;height: 4px}.ui-mdpc__seg{border-radius: 1px;background: var(--ui-mdpc-bar-off);transition: background-color 180ms ease, transform 260ms var(--ui-mdpc-ease)}.ui-mdpc__seg[data-on]{background: var(--ui-mdpc-bar)}.ui-mdpc__option[data-lit] .ui-mdpc__seg[data-on]{background: var(--ui-mdpc-accent);transition-delay: calc(var(--c) * 70ms + var(--s) * 45ms);animation: ui-mdpc-fill 360ms var(--ui-mdpc-ease) both;animation-delay: calc(var(--c) * 70ms + var(--s) * 45ms)}.ui-mdpc__varies{flex: none;width: 136px;font-size: 12px;line-height: 16px;color: var(--ui-mdpc-muted);text-align: center}.ui-mdpc__settings{margin: 4px -4px 0;padding: 4px 4px 0;border-top: 0.5px solid var(--ui-mdpc-line)}.ui-mdpc__toggle{display: flex;align-items: center;gap: 10px;width: 100%;height: 32px;padding: 0 8px;border-radius: calc(var(--aui-radius-sm, 5px) + 1px);color: var(--ui-mdpc-ink);transition: background-color 90ms ease-out}.ui-mdpc__toggle:hover{background: var(--ui-mdpc-fill)}.ui-mdpc__toggle-icon{display: grid;flex: none;place-items: center;width: 20px;color: var(--ui-mdpc-icon);transition: color 200ms ease}.ui-mdpc__toggle[aria-checked="true"] .ui-mdpc__toggle-icon{color: var(--ui-mdpc-ink)}.ui-mdpc__toggle-label{flex: 1;min-width: 0;overflow: hidden;white-space: nowrap;text-overflow: ellipsis}.ui-mdpc__switch{position: relative;flex: none;width: 26px;height: 16px;border-radius: 5px;background: var(--ui-mdpc-switch);transition: background-color 220ms ease}.ui-mdpc__switch::after{content: "";position: absolute;top: 2px;left: 2px;width: 12px;height: 12px;border-radius: 3.5px;background: var(--ui-mdpc-knob);box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 2px rgba(0, 0, 0, 0.16);transition: transform 280ms var(--ui-mdpc-ease)}.ui-mdpc__toggle[aria-checked="true"] .ui-mdpc__switch{background: var(--ui-mdpc-accent)}.ui-mdpc__toggle[aria-checked="true"] .ui-mdpc__switch::after{transform: translateX(10px)}.ui-mdpc__fold{display: grid;grid-template-rows: 0fr;opacity: 0;transition: grid-template-rows 420ms var(--ui-mdpc-ease), opacity 220ms ease}.ui-mdpc__fold[data-open]{grid-template-rows: 1fr;opacity: 1;transition: grid-template-rows 420ms var(--ui-mdpc-ease), opacity 320ms ease 100ms}.ui-mdpc__clip{min-height: 0;overflow: hidden}.ui-mdpc__effort{display: flex;align-items: center;gap: 10px;padding: 2px 8px 6px 38px}.ui-mdpc__effort-label{flex: 1;min-width: 0;color: var(--ui-mdpc-text)}.ui-mdpc__segmented{position: relative;display: flex;flex: none;gap: 4px}.ui-mdpc__thumb{position: absolute;top: 0;bottom: 0;left: 0;width: var(--w, 0);border-radius: var(--aui-radius-sm, 5px);background: var(--ui-mdpc-fill);transform: translateX(var(--x, 0));transition: transform 220ms var(--ui-mdpc-ease), width 220ms var(--ui-mdpc-ease)}.ui-mdpc__seg-btn{position: relative;height: 22px;padding: 0 7px;border-radius: var(--aui-radius-sm, 5px);box-shadow: inset 0 0 0 0.5px var(--ui-mdpc-line);font-size: 12px;font-weight: 500;line-height: 16px;color: var(--ui-mdpc-text);text-align: center !important;transition: color 160ms ease, background-color 160ms ease}.ui-mdpc__seg-btn[aria-checked="true"]{color: var(--ui-mdpc-ink)}.ui-mdpc__seg-btn[aria-checked="false"]:hover{background: var(--ui-mdpc-wash);color: var(--ui-mdpc-ink)}.ui-mdpc__foot{display: flex;align-items: center;gap: 8px;min-height: 36px;padding: 6px 8px 6px 12px;border-top: 0.5px solid var(--ui-mdpc-line)}.ui-mdpc__caption{flex: 1;min-width: 0;overflow: hidden;font-size: 12px;line-height: 16px;color: var(--ui-mdpc-muted);white-space: nowrap;font-variant-numeric: tabular-nums}.ui-mdpc__dot{color: var(--ui-mdpc-faint)}.ui-mdpc__swap{display: grid;min-width: 0}.ui-mdpc__swap-item{grid-area: 1 / 1;min-width: 0;overflow: hidden;text-overflow: ellipsis;white-space: nowrap;animation: ui-mdpc-swap-in 320ms ease both}.ui-mdpc__swap-item[data-out]{animation: ui-mdpc-swap-out 220ms ease both}.ui-mdpc__caption .ui-mdpc__swap-item{display: -webkit-box;white-space: normal;text-overflow: clip;overflow-wrap: anywhere;-webkit-line-clamp: 2;-webkit-box-orient: vertical}.ui-mdpc__keys{display: flex;flex: none;gap: 2px}.ui-mdpc__keys kbd{display: grid;place-items: center;min-width: 20px;height: 20px;padding: 0 5px;border-radius: var(--aui-radius-sm, 5px);box-shadow: inset 0 0 0 0.5px var(--ui-mdpc-line-strong);font-family: inherit;font-size: 11px;font-weight: 500;line-height: 16px;color: var(--ui-mdpc-muted)}@keyframes ui-mdpc-swap-in{from{opacity: 0;filter: blur(2px)}}@keyframes ui-mdpc-swap-out{from{opacity: 1}to{opacity: 0;filter: blur(2px)}}@keyframes ui-mdpc-pop{from{opacity: 0;transform: scale(0.6)}}@keyframes ui-mdpc-fill{0%{transform: scaleY(1)}45%{transform: scaleY(1.6)}100%{transform: scaleY(1)}}@container (max-width: 300px){.ui-mdpc__option .ui-mdpc__glyph{display: none}.ui-mdpc__keys{display: none}.ui-mdpc__effort{padding-left: 8px}}@media (pointer: coarse){.ui-mdpc__trigger{height: 34px}.ui-mdpc__option{min-height: 52px}.ui-mdpc__toggle{height: 40px}.ui-mdpc__seg-btn{height: 30px;padding: 0 10px}.ui-mdpc__keys{display: none}}@media (prefers-reduced-motion: reduce){.ui-mdpc *, .ui-mdpc *::before, .ui-mdpc *::after{animation: none !important;transition: none !important}}:where(.dark, [data-theme="dark"]) .ui-mdpc{--ui-mdpc-card: #1c1c1e;--ui-mdpc-strong: var(--aui-ink, #ffffff);--ui-mdpc-ink: var(--aui-ink, rgba(255, 255, 255, 0.9));--ui-mdpc-text: var(--aui-muted, rgba(255, 255, 255, 0.62));--ui-mdpc-muted: var(--aui-muted, rgba(255, 255, 255, 0.46));--ui-mdpc-faint: var(--aui-placeholder, rgba(255, 255, 255, 0.3));--ui-mdpc-icon: var(--aui-muted, rgba(255, 255, 255, 0.5));--ui-mdpc-line: var(--aui-border, rgba(255, 255, 255, 0.08));--ui-mdpc-line-strong: rgba(255, 255, 255, 0.12);--ui-mdpc-fill: rgba(255, 255, 255, 0.08);--ui-mdpc-wash: var(--aui-subtle, rgba(255, 255, 255, 0.04));--ui-mdpc-bar: rgba(255, 255, 255, 0.24);--ui-mdpc-bar-off: rgba(255, 255, 255, 0.08);--ui-mdpc-switch: rgba(255, 255, 255, 0.14);--ui-mdpc-knob: #ffffff;--ui-mdpc-accent: var(--aui-blue, #4fb0fe);--ui-mdpc-focus: var(--aui-focus, rgba(77, 141, 255, 0.8));--ui-mdpc-shadow-tile: 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 1px 2px rgba(0, 0, 0, 0.4);--ui-mdpc-shadow-pop: var(--aui-shadow-popover, 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 12px 28px -10px rgba(0, 0, 0, 0.6), 0 1px 2px 0 rgba(0, 0, 0, 0.4))}:where(.dark, [data-theme="dark"]) .ui-mdpc__glyph{background: #2a2a2d}`;
