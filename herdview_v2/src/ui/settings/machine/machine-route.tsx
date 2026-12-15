"use client";

/*
 * learn-10: which machine's page the Settings surface is showing, as one value the Machines section and the page agree on.
 *
 * It is a context rather than a prop on every section because `SettingsContent` renders its sections from one table of
 * components (`SECTIONS`), all taking no props (learn-09). The parents that own the URL — `SettingsLayer` (the hash) and
 * `SettingsScreen` (its own state) — provide it; the Machines section reads it and draws either the list or the page.
 * `open(null)` is "back to the list", the chevron's inverse.
 */
import { createContext, useContext } from "react";

export interface MachineRouteValue {
  /** The tree's node id of the machine on screen (`host:<key>` / `fleet:<…>`), or null for the list. */
  readonly machine: string | null;
  readonly open: (id: string | null) => void;
  /** Leave for another Settings section — the page's two links to the rows it does not own (quiet hours, terminal). */
  readonly goTo: (section: "alerts" | "terminal") => void;
}

const LIST: MachineRouteValue = { machine: null, open: () => {}, goTo: () => {} };
const Route = createContext<MachineRouteValue>(LIST);

export const MachineRouteProvider = Route.Provider;

/** The machine page on screen, and how to open or leave one. Outside a provider this is the list — never a crash. */
export const useMachineRoute = (): MachineRouteValue => useContext(Route);
