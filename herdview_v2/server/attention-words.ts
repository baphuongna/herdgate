/*
 * What a notification is called on the wire (learn-orca-paseo-3 ticket 03), in the device's language: the push has
 * no page to translate it, so the server carries the few words it needs. The in-app chip is worded by the page.
 */

export type Lang = "en" | "vi";

const WORDS = {
  en: {
    waiting: "Waiting for you",
    finished: "Finished",
    waitingFallback: "Open the pane to answer.",
    finishedFallback: "Finished working.",
    endedFallback: "The pane closed while working.",
  },
  vi: {
    waiting: "Cần bạn",
    finished: "Đã xong",
    waitingFallback: "Mở pane để trả lời.",
    finishedFallback: "Đã làm xong.",
    endedFallback: "Pane đã đóng khi đang chạy.",
  },
} as const;

/** The title of a notification by reason. */
export function titleOf(reason: "waiting" | "finished", lang: Lang): string {
  return WORDS[lang][reason];
}

/** The body when the agent's words gave nothing. */
export function fallbackOf(words: "waiting" | "finished" | "ended", lang: Lang): string {
  return WORDS[lang][`${words}Fallback`];
}
