import { useEffect, useState } from "react";
import { apiFetch } from "./api-request-id.ts";
import { HERDGATE_FORK } from "./fork.ts";

export interface SavedHerdrMachine { id: string; label: string; enabled: boolean }
type Catalog = { state: "loading" | "unavailable" } | { state: "ready"; machines: SavedHerdrMachine[] };
const REFRESH_MS = 15_000;

/** These rows are display-only; they must never be added to the active MachineSessions roster. */
export function useHerdrMachineCatalog(): Catalog {
  const [catalog, setCatalog] = useState<Catalog>({ state: "loading" });
  useEffect(() => {
    if (!HERDGATE_FORK) return;
    let timer: ReturnType<typeof setTimeout>;
    let request: AbortController | undefined;
    let live = true;
    const refresh = async () => {
      if (document.visibilityState !== "hidden") {
        request = new AbortController();
        const timeout = setTimeout(() => request?.abort(), 7_000);
        try {
          const response = await apiFetch("/api/herdgate/machine-catalog", { cache: "no-store", signal: request.signal });
          if (!response.ok) throw new Error("Saved machines unavailable");
          const { machines } = await response.json() as { machines?: unknown };
          if (!Array.isArray(machines) || !machines.every((row: unknown): row is SavedHerdrMachine => {
            if (!row || typeof row !== "object") return false;
            const { id, label, enabled } = row as Partial<SavedHerdrMachine>;
            return typeof id === "string" && typeof label === "string" && typeof enabled === "boolean";
          })) throw new Error("Invalid machine catalog");
          if (live) setCatalog({ state: "ready", machines });
        } catch { if (live) setCatalog({ state: "unavailable" }); }
        finally { clearTimeout(timeout); request = undefined; }
      }
      if (live) timer = setTimeout(() => void refresh(), REFRESH_MS);
    };
    void refresh();
    return () => { live = false; clearTimeout(timer); request?.abort(); };
  }, []);
  return catalog;
}
