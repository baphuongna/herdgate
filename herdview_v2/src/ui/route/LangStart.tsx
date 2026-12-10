"use client";

import { useEffect } from "react";
import { startLangReady } from "./lang-ready.ts";

/** In the root layout: starts the stored language's load on every route, the ungated Catalog included. */
export function LangStart(): null {
  useEffect(() => {
    startLangReady();
  }, []);
  return null;
}
