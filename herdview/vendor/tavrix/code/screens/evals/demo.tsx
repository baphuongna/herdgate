"use client";

import { useSyncExternalStore } from "react";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { EvalsScreen } from "./index";

/*
 * Upstream's preview: the screen with its sample prompt, versions and 25 test cases on the 1440 × 900 canvas;
 * nothing plays by itself (Run eval steps through the cases when clicked). the upstream site's stage toolbar switches
 * Sample data / Loading / Empty; the local catalog has no such toolbar, so the same states open from the URL:
 * ?state=loading or ?state=empty. Sidebar items open the catalog page of the screen they stand for.
 */
const noSubscribe = () => () => {};
const readQuery = () => window.location.search;

export default function EvalsScreenDemo() {
  const navigate = useScreenNavigate();
  const query = new URLSearchParams(useSyncExternalStore(noSubscribe, readQuery, () => ""));
  const state = query.get("state");
  return (
    <ScreenStage>
      <EvalsScreen loading={state === "loading"} empty={state === "empty"} onNavigate={navigate} />
    </ScreenStage>
  );
}
