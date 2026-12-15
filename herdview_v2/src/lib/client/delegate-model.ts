/*
 * The delegate form as a plain model — zero React, no rpc (ticket 12: Paseo's form law, `paseo/docs/forms.md:31-58`).
 * `openDelegateForm({ parent, defaults })` builds one instance per open, the commands change it, `close` ends it.
 *
 * Why it exists. The state was ten `useState` calls in `DelegateDialog` (`:39-48`) with no reset on open, so a reopen
 * showed the previous mode, model, thinking, branch, space and keep; only the brief was cleared, and only after a
 * successful send (`:73`). `parent` was re-read from the live fleet on every render (`:50-51,61,95`), so the pane the
 * workflow started from was whatever was focused when Submit was pressed, not the pane the form was opened for.
 *
 * Late inputs, neither of which touches what the user typed or picked:
 *   - `applyParent(form, { terminalId })` — the opened pane's Herdr terminal id, which the host inventory answers with
 *     after the dialog is already on screen. It is the last piece `ready` waits for.
 *   - `applyOptions(form, { models, thinking })` — the option lists, when a roster supplies them. A pick that the late
 *     list does not name stays picked and keeps the label captured at the pick.
 */
import type { DelegateMode } from "../protocol/subagents.ts";
import { DELEGATE_MODES, THINKING_LEVELS } from "../protocol/subagents.ts";
import type { Terminal } from "../model.ts";

/** A branch or base the plugin accepts: `BRANCH` in `subagents.ts`, the same rule at the form. */
const BRANCH = /^[a-zA-Z0-9][a-zA-Z0-9_./-]{0,119}$/;

/** One entry of a picker, with the label to draw for it. */
export interface DelegateOption {
  readonly value: string;
  readonly label: string;
}

/** The pane the form was opened for, captured then: identity and name. */
export interface DelegateParent {
  readonly key: string;
  readonly paneId: string;
  readonly label: string;
  readonly workspaceId: string | null;
  readonly tabId: string | null;
  /** Herdr's terminal id of that pane; null until the host inventory answers (`applyParent`). */
  readonly terminalId: string | null;
}

export interface DelegateDefaults {
  readonly mode?: DelegateMode;
  readonly model?: string;
  readonly thinking?: string;
  readonly models?: readonly DelegateOption[];
  readonly thinkingLevels?: readonly string[];
}

export interface DelegateSnapshot {
  readonly parent: Terminal | null;
  readonly defaults?: DelegateDefaults;
}

/** How far the inputs the form needs have got: `idle` nothing read, `pending` read asked, `complete` answered. */
export type DelegateResolution = "idle" | "pending" | "complete";

export interface DelegateState {
  readonly parent: DelegateParent | null;
  readonly mode: DelegateMode;
  readonly brief: string;
  readonly worktree: boolean;
  readonly branch: string;
  readonly base: string;
  readonly space: boolean;
  readonly keep: boolean;
  /** The model id sent to the plugin. */
  readonly model: string;
  /** The label of the model as it was picked or typed: a later option list cannot blank it. */
  readonly modelLabel: string;
  readonly thinking: string;
  /** The label of the thinking level as it was picked: a later option list cannot blank it. */
  readonly thinkingLabel: string;
  readonly options: { readonly models: readonly DelegateOption[]; readonly thinking: readonly DelegateOption[] };
  readonly resolution: DelegateResolution;
  /** A submit is in flight: the button is disabled from the first press (`L9`). */
  readonly busy: boolean;
}

/** What `submit` hands the caller: the `agents.delegate` params, and nothing else. */
export interface DelegateRequest {
  readonly parent: { readonly pane: string; readonly workspace: string; readonly terminal: string; readonly tab: string };
  readonly mode: DelegateMode;
  readonly text: string;
  readonly branch?: string;
  readonly base?: string;
  readonly space?: boolean;
  readonly keep?: boolean;
  readonly model?: string;
  readonly thinking?: string;
}

export interface DelegateForm {
  getState(): DelegateState;
  subscribe(listener: () => void): () => void;
  /** Set by `close`: every command is a no-op afterwards and no listener is called again. */
  closed: boolean;
  /** @internal the commands in this file are its only callers; the component reads state and dispatches. */
  publish(next: Partial<DelegateState>): void;
}

const thinkingOptions = (levels: readonly string[]): readonly DelegateOption[] =>
  levels.map((level) => ({ value: level, label: level }));

export function openDelegateForm({ parent, defaults = {} }: DelegateSnapshot): DelegateForm {
  let state: DelegateState = {
    parent: parent === null ? null : {
      key: parent.key,
      paneId: parent.id,
      label: parent.label,
      workspaceId: parent.workspaceId ?? null,
      tabId: parent.tabId ?? null,
      terminalId: null,
    },
    mode: defaults.mode ?? DELEGATE_MODES[0],
    brief: "",
    worktree: false,
    branch: "",
    base: "",
    space: false,
    keep: false,
    model: defaults.model ?? "",
    modelLabel: defaults.model ?? "",
    thinking: defaults.thinking ?? "",
    thinkingLabel: defaults.thinking ?? "",
    options: { models: defaults.models ?? [], thinking: thinkingOptions(defaults.thinkingLevels ?? THINKING_LEVELS) },
    resolution: "idle",
    busy: false,
  };
  const subscribers = new Set<() => void>();
  // A new object every time, never a mutation: the snapshot is what `useSyncExternalStore` compares.
  const emit = (next: Partial<DelegateState>): void => {
    if (form.closed) return;
    state = { ...state, ...next };
    for (const subscriber of subscribers) subscriber();
  };
  const form: DelegateForm = {
    getState: () => state,
    subscribe(subscriber) { subscribers.add(subscriber); return () => { subscribers.delete(subscriber); }; },
    closed: false,
    publish: emit,
  };
  return form;
}

/* ---------- Commands ---------- */

export function setMode(form: DelegateForm, mode: DelegateMode): void {
  form.publish({ mode });
}

/** The model id, free text: the label is the text, and the pick is what the option list may not name later. */
export function setModel(form: DelegateForm, model: string, label = model): void {
  form.publish({ model, modelLabel: label });
}

export function setThinking(form: DelegateForm, thinking: string, label = thinking): void {
  form.publish({ thinking, thinkingLabel: label });
}

export function toggleWorktree(form: DelegateForm, on: boolean): void {
  form.publish({ worktree: on });
}

export function setBranch(form: DelegateForm, branch: string): void {
  form.publish({ branch });
}

export function setBase(form: DelegateForm, base: string): void {
  form.publish({ base });
}

export function toggleSpace(form: DelegateForm, on: boolean): void {
  form.publish({ space: on });
}

export function toggleKeep(form: DelegateForm, on: boolean): void {
  form.publish({ keep: on });
}

export function setBrief(form: DelegateForm, brief: string): void {
  form.publish({ brief });
}

/** The opened pane's terminal id arrived from the host inventory. The pick is not touched. */
export function applyParent(form: DelegateForm, terminalId: string | null): void {
  const { parent } = form.getState();
  if (!parent) { form.publish({ resolution: terminalId === null ? "idle" : "complete" }); return; }
  form.publish({ parent: { ...parent, terminalId }, resolution: terminalId === null ? "pending" : "complete" });
}

/** The option lists arrived. A pick the new list does not name stays picked, with the label captured at the pick. */
export function applyOptions(form: DelegateForm, options: { models?: readonly DelegateOption[]; thinking?: readonly DelegateOption[] }): void {
  const { options: current } = form.getState();
  form.publish({ options: { models: options.models ?? current.models, thinking: options.thinking ?? current.thinking } });
}

/**
 * Start the workflow. Returns the params to send, or null when the form cannot submit — the same conditions the
 * button is disabled on, checked again because a disabled button is a rendering of a rule, not the rule.
 */
export function submit(form: DelegateForm): DelegateRequest | null {
  const state = form.getState();
  if (!canSubmit(state)) return null;
  const { parent, mode, brief, worktree, branch, base, space, keep, model, thinking } = state;
  const target = parent!;
  form.publish({ busy: true });
  return {
    parent: { pane: target.paneId, workspace: target.workspaceId!, terminal: target.terminalId!, tab: target.tabId! },
    mode,
    text: brief,
    ...(worktree && branch ? { branch } : {}),
    ...(worktree && base ? { base } : {}),
    ...(space ? { space: true } : {}),
    ...(keep ? { keep: true } : {}),
    ...(model.trim() ? { model: model.trim() } : {}),
    ...(thinking ? { thinking } : {}),
  };
}

/** The workflow started: nothing in flight, and the brief spent. */
export function settle(form: DelegateForm): void {
  form.publish({ busy: false, brief: "" });
}

/** The workflow did not start: nothing in flight, and everything typed is still there. */
export function failed(form: DelegateForm): void {
  form.publish({ busy: false });
}

export function close(form: DelegateForm): void {
  form.closed = true;
}

/* ---------- Derived state, recomputed from the snapshot ---------- */

/**
 * The opened pane is known well enough to delegate from: its Herdr terminal id is the one input the form waits for,
 * and `resolution` is that wait as a value.
 */
export const ready = (state: DelegateState): boolean =>
  state.resolution === "complete" && state.parent !== null
  && state.parent.workspaceId !== null && state.parent.tabId !== null && state.parent.terminalId !== null;

export const branchProblem = (state: DelegateState): boolean =>
  state.worktree && !BRANCH.test(state.branch);

export const baseProblem = (state: DelegateState): boolean =>
  state.worktree && state.base !== "" && !BRANCH.test(state.base);

/**
 * Why submit cannot happen yet, as one word of UI state: no pane opened the form; the pane is on herdr-core, whose
 * inventory has no Herdr terminal id (no wait will end); or the Herdr id is still on its way. `null` once ready.
 */
export const holdUp = (state: DelegateState): "no-parent" | "core-host" | "pending" | null => {
  if (state.parent === null) return "no-parent";
  if (state.parent.key.startsWith("hc:")) return "core-host";
  return ready(state) ? null : "pending";
};

export const canSubmit = (state: DelegateState): boolean =>
  !state.busy && ready(state) && state.brief.trim() !== "" && !branchProblem(state) && !baseProblem(state);

/** The thinking levels to draw: the list of the moment, plus the picked one when a later list drops it. */
export function thinkingOptionsOf(state: DelegateState): readonly DelegateOption[] {
  const { thinking, options } = state;
  if (thinking === "" || options.thinking.some((entry) => entry.value === thinking)) return options.thinking;
  return [...options.thinking, { value: thinking, label: state.thinkingLabel || thinking }];
}

/** The model ids to draw, under the same rule; empty means there is no list and the field is free text. */
export function modelOptionsOf(state: DelegateState): readonly DelegateOption[] {
  const { model, options } = state;
  if (model === "" || options.models.some((entry) => entry.value === model)) return options.models;
  return [...options.models, { value: model, label: state.modelLabel || model }];
}
