/*
 * A notification the page cannot show itself (learn-orca-paseo-3 ticket 02, target 7): Android Chrome lets only a
 * service worker post one, so the page asks the worker to show the note with the same `data` a push carries —
 * a click then takes the push's own door (`sw.js` `notificationclick` → `hv-push-open`). Pure: the options and
 * the target are built here, shown by the caller.
 */

export interface WorkerNote {
  readonly title: string;
  readonly body: string;
  readonly tag: string;
  /** The host's id and the pane's key (`tui:w1:p1`), as `openNotifiedPaneAt` reads them. */
  readonly host?: string;
  readonly pane?: string;
}

/** The deep link a click opens when no window of this origin is open (the push handler builds the same one). */
export function noteTarget(note: WorkerNote): string {
  if (!note.host || !note.pane) return "/";
  return `/#host=${encodeURIComponent(note.host)}&pane=${encodeURIComponent(note.pane)}`;
}

/** `showNotification`'s options for the note (`renotify` is in the spec, not yet in TypeScript's DOM library). */
export type WorkerNoteOptions = NotificationOptions & { readonly renotify?: boolean };

export function workerNote(note: WorkerNote): WorkerNoteOptions {
  return {
    body: note.body.slice(0, 300),
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    tag: note.tag,
    renotify: Boolean(note.pane),
    data: { url: noteTarget(note), host: note.host ?? "", pane: note.pane ?? "" },
  };
}

/** Ask the worker to show the note; `true` when it did. No worker (Firefox desktop has none registered) → false. */
export async function showFromWorker(note: WorkerNote): Promise<boolean> {
  const container = typeof navigator === "undefined" ? undefined : navigator.serviceWorker;
  if (!container) return false;
  const registration = await container.getRegistration();
  if (!registration) return false;
  await registration.showNotification(note.title, workerNote(note));
  return true;
}
