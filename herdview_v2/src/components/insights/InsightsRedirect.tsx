"use client";

/*
 * Legacy `/insights` redirect (kit-first ticket 03):
 *   - Redirects `/insights` to `/activity`, preserving query string and hash (e.g. `#notes`, `#milestones`, `#trends`).
 *   - Runs on the client so static Gateway exports (`out-next`) redirect identically to Next server mode.
 */
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function InsightsRedirect() {
  const router = useRouter();
  useEffect(() => {
    const search = window.location.search ?? "";
    const hash = window.location.hash ?? "";
    router.replace(`/activity${search}${hash}`);
  }, [router]);
  return null;
}
