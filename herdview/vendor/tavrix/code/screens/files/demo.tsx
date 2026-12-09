"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { FilesScreen } from "./index";

/*
 * Upstream's preview: the Files page on the 1440 × 900 screen canvas with sample data; nothing plays by itself.
 * Folder cards (created ones too) open the Folder screen (/screens/folder?folder=<name>); sidebar items open the
 * catalog page of the screen they stand for. the upstream site's stage toolbar
 * switches Data (Sample · Loading · Empty); the local catalog has no such toolbar, so the same states open from the
 * URL: ?state=loading or ?state=empty.
 * The query is read with useSearchParams (inside Suspense, which the statically rendered catalog page needs), so
 * router.push and history.pushState/replaceState switch the state in place without a remount.
 */
export default function FilesScreenDemo() {
  return (
    <Suspense fallback={null}>
      <FilesPreview />
    </Suspense>
  );
}

function FilesPreview() {
  const navigate = useScreenNavigate();
  const router = useRouter();
  const state = useSearchParams().get("state");
  return (
    <ScreenStage>
      <FilesScreen
        loading={state === "loading"}
        empty={state === "empty"}
        onNavigate={navigate}
        onOpenFolder={(name) => router.push(`/screens/folder?${new URLSearchParams({ folder: name })}`)}
      />
    </ScreenStage>
  );
}
