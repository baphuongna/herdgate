/** Enter submits only after the IME has finished composing. */
export function shouldEnterCreate(event: { key: string; defaultPrevented: boolean; isComposing: boolean; keyCode: number }): boolean {
  return event.key === "Enter" && !event.defaultPrevented && !event.isComposing && event.keyCode !== 229;
}
