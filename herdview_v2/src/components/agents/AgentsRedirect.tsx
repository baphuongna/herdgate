"use client";

/*
 * Legacy `/agents` redirect (ticket 02):
 *   - Redirects `/agents` to `/needs-you`, preserving query string and hash (e.g. `#host=…&pane=…` deep links).
 *   - Works in both Next server mode and static Gateway export (where server redirects do not run).
 */
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function AgentsRedirect() {
  const router = useRouter();
  useEffect(() => {
    const search = window.location.search ?? "";
    const hash = window.location.hash ?? "";
    router.replace(`/needs-you${search}${hash}`);
  }, [router]);
  return null;
}
