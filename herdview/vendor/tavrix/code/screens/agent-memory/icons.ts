/* Icons: Hugeicons Free (MIT, © Hugeicons, hugeicons.com) – the two Agent / Memory draws inline upstream */
import type { HugeIcon } from "../app-shell/hugeicons";

const line = (d: string, key: string, cap = true): [string, Record<string, string>] => [
  "path",
  { d, stroke: "currentColor", ...(cap ? { strokeLinecap: "round" } : {}), strokeLinejoin: "round", strokeWidth: "1.5", key },
];

/** "Everywhere" – a globe on a stand */
export const EarthIcon: HugeIcon = [
  line("M12.5 19L12.5 22", "0"),
  line("M10.5 22H14.5", "1"),
  [
    "circle",
    { cx: "7", cy: "7", r: "7", transform: "matrix(-1 0 0 1 20.5 2)", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "2" },
  ],
  line(
    "M8.5 4C9.15431 4.0385 9.49236 4.35899 10.0735 4.97301C11.1231 6.08206 12.1727 6.1746 12.8724 5.80492C13.922 5.2504 13.04 4.35221 14.2719 3.86409C15.0748 3.54595 15.1868 2.68026 14.7399 2",
    "3",
    false,
  ),
  line(
    "M20 10C18.5 10 18.2338 11.2468 17 11C14.5 10.5 13.7916 11.0589 13.7916 12.2511C13.7916 13.4432 13.7916 13.4432 13.2717 14.3373C12.9335 14.9189 12.8153 15.5004 13.4894 16",
    "4",
    false,
  ),
  [
    "path",
    {
      d: "M6.5 2C4.64864 3.79995 3.5 6.3082 3.5 9.08251C3.5 14.5598 7.97715 19 13.5 19C16.2255 19 18.6962 17.9187 20.5 16.165",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "5",
    },
  ],
];

/** "About you" and "You told it" – a person */
export const UserIcon: HugeIcon = [
  line(
    "M20 21C20 18.7328 20 17.5992 19.5929 16.7097C19.1649 15.7746 18.4287 15.0144 17.5071 14.5558C16.6305 14.1196 15.5 14 13.2263 14.0051L10.7728 14C8.49999 14 7.39496 14.1069 6.52924 14.528C5.57859 14.9904 4.82688 15.7651 4.39412 16.7284C4.00001 17.6057 4.00001 18.7371 4 21",
    "0",
  ),
  line("M16 7C16 9.20914 14.2091 11 12 11C9.79086 11 8 9.20914 8 7C8 4.79086 9.79086 3 12 3C14.2091 3 16 4.79086 16 7Z", "1"),
];
