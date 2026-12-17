/*
 * learn-orca-paseo-4 ticket 05 (S5): what the Quick row shows while one saved command runs. One command at a
 * time per composer; a finished attempt is reported once; nothing starts from here — only `start` does.
 */
import type { MessageKey } from "../../lib/i18n.ts";
import type { QuickCommand } from "../../lib/protocol/quick-commands.ts";
import { runQuickCommand, type QuickRunHost, type QuickRunInput, type QuickRunResult } from "./quick-run.ts";

export interface QuickRunView {
  readonly busy: boolean;
  /** Why the last run did not go through: a message key, plus the session's own words when it gave any. */
  readonly error: { readonly key: MessageKey; readonly detail?: string } | null;
}

/** The words for a result: nothing for a send that went through. */
export function quickResultMessage(result: QuickRunResult): QuickRunView["error"] {
  if (result.ok) return null;
  if (result.reason === "refused") return { key: `quick.result.refused.${result.detail}` as MessageKey };
  const key = `quick.result.${result.reason}` as MessageKey;
  return result.message !== undefined ? { key, detail: result.message } : { key };
}

/** Runs one row at a time for one composer and reports busy and error through `notify`. */
export class QuickRunTracker {
  readonly host: QuickRunHost;
  readonly input: () => QuickRunInput;
  readonly notify: (view: QuickRunView) => void;
  #view: QuickRunView = { busy: false, error: null };
  #serial = 0;
  #running: AbortController | null = null;
  #disposed = false;

  constructor(host: QuickRunHost, input: () => QuickRunInput, notify: (view: QuickRunView) => void) {
    this.host = host;
    this.input = input;
    this.notify = notify;
  }

  get view(): QuickRunView {
    return this.#view;
  }

  /** Runs a row now. False, and nothing run, while a row is already going or after `dispose`. */
  start(command: QuickCommand): boolean {
    if (this.#disposed || this.#running) return false;
    const controller = new AbortController();
    const serial = ++this.#serial;
    this.#running = controller;
    this.#put({ busy: true, error: null });
    void runQuickCommand(this.host, command, this.input(), controller.signal).then(
      (result) => {
        if (this.#disposed || serial !== this.#serial) return;
        this.#running = null;
        this.#put({ busy: false, error: quickResultMessage(result) });
      },
      (thrown: unknown) => {
        if (this.#disposed || serial !== this.#serial) return;
        this.#running = null;
        this.#put({ busy: false, error: { key: "quick.result.failed" as MessageKey, detail: `${thrown}` } });
      },
    );
    return true;
  }

  /** Stops the run that is going: it is reported as stopped, and nothing is typed after it. */
  cancel(): void {
    this.#running?.abort();
  }

  /** Forgets the last error; a run that is going is left alone. */
  clear(): void {
    if (this.#view.error === null) return;
    this.#put({ busy: this.#view.busy, error: null });
  }

  /** The composer is gone: the run that is going stops and nothing is reported from it. */
  dispose(): void {
    this.#disposed = true;
    this.#serial += 1;
    this.#running?.abort();
    this.#running = null;
  }

  #put(view: QuickRunView): void {
    this.#view = view;
    this.notify(view);
  }
}
