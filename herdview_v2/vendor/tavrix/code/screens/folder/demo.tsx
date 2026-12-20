"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { FolderScreen } from "./index";

/*
 * Upstream's preview: the Q3 Campaign folder on the 1440 × 900 screen canvas; nothing plays by itself. The Files
 * screen's folder cards open /screens/folder?folder=<name>, and the breadcrumb, back link and sidebar open the
 * screen they stand for. the upstream site's stage toolbar switches Data (Sample · Loading · Empty); the local catalog
 * has no such toolbar, so the same states open from the URL: ?state=loading or ?state=empty. The query is read with
 * useSearchParams so moving between folders (sidebar projects) updates the page in place, keeping uploads, like
 * upstream; reading it needs a Suspense boundary on the statically rendered catalog page.
 */
export default function FolderScreenDemo() {
  return (
    <Suspense fallback={null}>
      <FolderPreview />
    </Suspense>
  );
}

function FolderPreview() {
  const navigate = useScreenNavigate();
  const query = useSearchParams();
  const state = query.get("state");
  return (
    <ScreenStage>
      <FolderScreen
        folder={query.get("folder") ?? undefined}
        loading={state === "loading"}
        empty={state === "empty"}
        onNavigate={navigate}
      />
    </ScreenStage>
  );
}
