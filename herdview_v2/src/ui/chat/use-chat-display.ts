/*
 * learn-04: the chat display level as live state (Settings › Appearance writes it; the chat view re-renders).
 */
import { usePrefState } from "@/ui/settings/shared";
import { CHAT_DISPLAY_DEFAULT, CHAT_DISPLAY_PREF, chatDisplayOf, type ChatDisplay } from "@/lib/client/chat-display";

export function useChatDisplay(): ChatDisplay {
  const [raw] = usePrefState<string>(CHAT_DISPLAY_PREF, CHAT_DISPLAY_DEFAULT);
  return chatDisplayOf(raw);
}
