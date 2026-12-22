/** The command (a bash tool call) or the text of one model call, by the turn's prompt and how far the turn has got. */
export function script(text: string, step: number, ctx: { root: string; cli: string }): { command?: string; text?: string };
