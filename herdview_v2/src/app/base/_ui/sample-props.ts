// Three catalog items have a required prop that no zero-argument render can invent (ticket 03 found them throwing:
// "undefined" read off `options`, `steps`, `avatars`). The vendor source stays as it is; the preview hands them a
// small sample instead, so every item of the catalog is looked at, not only the ones that need nothing.
// Images are data: URIs because the app's CSP allows `img-src 'self' data:` and nothing remote.

const portrait = (fill: string): string =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${fill}"/><circle cx="32" cy="26" r="11" fill="#ffffff" fill-opacity=".8"/><rect x="14" y="42" width="36" height="22" rx="11" fill="#ffffff" fill-opacity=".8"/></svg>`)}`;

export const SAMPLE_PROPS: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  "components/smart-recommendation": {
    options: [
      { id: "incremental", label: "Incremental sync", reason: "Only changed files move, so a large repository stays fast.", signal: 3 },
      { id: "full", label: "Full sync", reason: "Copies everything: slower, and the simplest to reason about.", signal: 1 },
    ],
  },
  "components/progress-tracker": {
    steps: [
      { id: "pair", label: "Pair a machine", done: true },
      { id: "open", label: "Open a pane" },
      { id: "agent", label: "Start an agent" },
    ],
  },
  "illustrations/team-invite": {
    avatars: [
      { src: portrait("#4fb0fe"), name: "First teammate" },
      { src: portrait("#7dcf9f"), name: "Second teammate" },
      { src: portrait("#b98af0"), name: "Invited teammate" },
    ],
  },
};
