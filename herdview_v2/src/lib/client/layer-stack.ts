/*
 * The layer stack (learn-orca-paseo-4 ticket 03, round 2): one layer open at a time, made unrepresentable
 * otherwise. Round 1 measured the phone (390 × 844): the palette opened over the still-open drawer, New over the
 * drawer — two layers, two Back presses. Paseo keeps one overlay target at a time (`01-learn` §1); this is the
 * same rule, written for the shell's own layers.
 *
 * A member registers with `open(target, close)` while its owner is open; a second registration closes the first
 * one through the callback its owner gave (the owner's state flips, its effect releases the member). Repeating
 * the current target only refreshes the callback. `back()` closes the open layer. Every change bumps `revision`
 * so a hook can re-render without comparing callbacks. Pure: no DOM, no React, no history — `useBackLayer`
 * (lib/client/back-layers.ts) binds it to the owners and `useLayerHistory` holds the one history entry.
 */

export type LayerTarget = "drawer" | "right-panel" | "chat-sheet" | "pane-menu" | "palette" | "new" | "reading" | "two-hosts" | "settings" | "quick-edit";

export interface LayerStackState {
  readonly target: LayerTarget | null;
  readonly revision: number;
}

export interface LayerMember {
  /** The owner closed (or was closed): the member is gone; a stale release (one already replaced) is a no-op. */
  release(): void;
}

export interface LayerStack {
  readonly state: LayerStackState;
  subscribe(listener: () => void): () => void;
  /** Opens `target`; a different open layer is closed first. */
  open(target: LayerTarget, close: () => void): LayerMember;
  /** Closes the open layer through its owner; true when there was one. */
  back(): boolean;
}

export function createLayerStack(): LayerStack {
  const closers = new Map<LayerTarget, () => void>();
  const watchers = new Set<() => void>();
  let state: LayerStackState = { target: null, revision: 0 };
  const put = (target: LayerTarget | null): void => {
    state = { target, revision: state.revision + 1 };
    for (const notify of watchers) notify();
  };
  return {
    get state() {
      return state;
    },
    subscribe(notify) {
      watchers.add(notify);
      return () => { watchers.delete(notify); };
    },
    open(target, close) {
      const before = state.target;
      if (before !== null && before !== target) closers.get(before)?.();
      closers.set(target, close);
      if (before !== target) put(target);
      return {
        release: () => {
          // A replaced member (another target opened since) releases nothing: the stack already moved on.
          if (closers.get(target) !== close) return;
          closers.delete(target);
          if (state.target === target) put(null);
        },
      };
    },
    back() {
      const open = state.target;
      if (open === null) return false;
      closers.get(open)?.();
      return true;
    },
  };
}
