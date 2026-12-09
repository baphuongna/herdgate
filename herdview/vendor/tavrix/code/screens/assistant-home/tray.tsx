/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import { useState, type ComponentType } from "react";
import { ShellMenu, Skeleton, defaultProjects } from "../app-shell";
import { FolderOpenIcon_t as FolderOpenIcon } from "../app-shell/icons";
import { ClickUpLogo, FolderGlyph, GmailLogo, SlackLogo } from "./logos";

/*
 * The composer's tray on the start page: "Work in a folder" (pick one of the projects, again to clear) and
 * "Connect apps" (tick apps on and off). While loading, the apps link keeps its place with gray logos.
 */

const APPS: { name: string; Logo: ComponentType }[] = [
  { name: "Gmail", Logo: GmailLogo },
  { name: "Slack", Logo: SlackLogo },
  { name: "ClickUp", Logo: ClickUpLogo },
];

const toggle = (list: string[], name: string) =>
  list.includes(name) ? list.filter((n) => n !== name) : [...list, name];

export function ComposerTray({ loading }: { loading?: boolean }) {
  const [folder, setFolder] = useState<string | null>(null);
  const [apps, setApps] = useState(["Gmail"]);
  return (
    <div className="ui-as-composer__tray">
      {defaultProjects.length > 0 && (
        <ShellMenu
          title="Work in a folder"
          items={defaultProjects.map((name) => ({
            label: name,
            icon: FolderOpenIcon,
            checked: folder === name,
            onSelect: () => setFolder(folder === name ? null : name),
          }))}
          trigger={({ open, toggle: toggleMenu }) => (
            <button
              type="button"
              className="ui-as-tray-link"
              aria-haspopup="menu"
              aria-expanded={open}
              onClick={toggleMenu}
            >
              <FolderGlyph />
              <span title={folder ?? undefined}>{folder ?? "Work in a folder"}</span>
            </button>
          )}
        />
      )}
      {loading ? (
        <span
          className="ui-as-tray-link ui-as-tray-link--apps ui-ahs-apps"
          data-skel=""
          role="status"
          aria-busy="true"
          aria-label="Loading apps"
        >
          Connect apps
          <span className="ui-as-apps">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} width={13} height={13} radius="50%" />
            ))}
          </span>
        </span>
      ) : (
        <ShellMenu
          align="end"
          title="Apps"
          items={APPS.map(({ name, Logo }) => ({
            label: name,
            logo: <Logo />,
            checked: apps.includes(name),
            onSelect: () => setApps((list) => toggle(list, name)),
          }))}
          trigger={({ open, toggle: toggleMenu }) => (
            <button
              type="button"
              className="ui-as-tray-link ui-as-tray-link--apps"
              aria-haspopup="menu"
              aria-expanded={open}
              onClick={toggleMenu}
            >
              Connect apps
              <span className="ui-as-apps" aria-hidden="true">
                <GmailLogo />
                <SlackLogo />
                <ClickUpLogo />
              </span>
            </button>
          )}
        />
      )}
    </div>
  );
}
