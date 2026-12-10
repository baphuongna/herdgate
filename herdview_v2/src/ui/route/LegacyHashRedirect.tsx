"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { pathOfHash } from "./route-path.ts";

/**
 * D8: an old link (`#/agents`, `#/machines/<id>`) keeps working. It is a hash, so the server never sees it: this
 * client-side redirect runs on arrival and on a later `hashchange`, replaces the entry (back does not bounce
 * through the old URL) and keeps the query. `#pane=…` and `#settings/…` are not views: `pathOfHash` answers null
 * and they stay exactly where they are.
 */
export function LegacyHashRedirect(): null {
  const router = useRouter();
  useEffect(() => {
    const follow = (): void => {
      const path = pathOfHash(window.location.hash);
      if (path !== null) router.replace(path + window.location.search);
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, [router]);
  return null;
}
