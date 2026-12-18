export type TranscriptPhase = "idle" | "loading" | "ready" | "unavailable" | "failed" | "retrying";

/** Only an explicit retry changes an established failure to the retrying phase. */
export function readStarted(previous: TranscriptPhase, manual: boolean): TranscriptPhase {
  if (manual) return "retrying";
  return previous === "idle" ? "loading" : previous;
}

/** A failed manual attempt is distinct from an automatically unavailable session. */
export function readFailed(manual: boolean, code: unknown): TranscriptPhase {
  return !manual && code === "transcript_unavailable" ? "unavailable" : "failed";
}
