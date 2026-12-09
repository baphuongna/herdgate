/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
import { ChatsIcon, type ShellNavItem } from "../app-shell";
import { Globe02Icon } from "../app-shell/icons";
import { Target02Icon } from "../crm/icons";
import { DashboardSquare01Icon, FlashIcon } from "./icons";

/*
 * The AI Search screens (Prompt Explorer, Regions) share this shell setup upstream: a "Northwind" workspace on the
 * Pro plan with five menu items and no project groups. Kept in its own file so the screens can share it.
 */
export const aiSearchNav: ShellNavItem[] = [
  { label: "Overview", icon: DashboardSquare01Icon },
  { label: "Answer Engine Insights", icon: FlashIcon },
  { label: "My Website", icon: Globe02Icon },
  { label: "Conversations", icon: ChatsIcon },
  { label: "Actions", icon: Target02Icon },
];

export const aiSearchWorkspace = "Northwind";
export const aiSearchWorkspaceMeta = "Pro plan";
