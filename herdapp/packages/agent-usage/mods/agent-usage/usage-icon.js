import { image, svg } from "gpui-kit";
import { theme } from "herdr";
import { AGENTS } from "./usage-agents.js";

// The agents' own icons, in full color, from the app's home.
// "other": the models that are neither agent's own vendor's (issue #38), a glyph of this mod's.
const ICON = { ...Object.fromEntries(AGENTS.map((a) => [a.id, a.icon])), other: "mods/agent-usage/other.svg" };
// A one-color glyph (Copilot's, `fill="currentColor"`) is tinted with the theme's text color: as
// an image it would draw black, unseen on a dark theme.
const TINT = new Set(AGENTS.filter((a) => a.tint).map((a) => a.id));
// `foreground` is the theme's text color as the draw read it (theme()): read here for each icon
// otherwise (33 µs a call in Herdr's engine, measured), which a row of icons paid once each.
export function agentIcon(agent, size, foreground = theme().foreground) {
  const provider = agent?.startsWith("cli:") || agent?.startsWith("q:") || agent?.startsWith("pi:") ? agent.split(":")[1] : agent;
  const icon = Object.hasOwn(ICON, provider) ? provider : "other";
  return (TINT.has(icon) ? svg(ICON[icon]).text_color(foreground) : image(ICON[icon])).w(size).h(size).flex_none();
}
