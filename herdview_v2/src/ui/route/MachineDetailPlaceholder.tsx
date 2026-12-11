"use client";

import { usePathname } from "next/navigation";
import { parseRoute } from "../../lib/client/route.ts";
import { ViewPlaceholder } from "./ViewPlaceholder.tsx";

/** `/machines/<id>`: the id comes from the URL in the browser, so one static document serves every id. */
export function MachineDetailPlaceholder() {
  const machineId = parseRoute("#" + usePathname())?.machineId;
  return <ViewPlaceholder view="machines" detail={machineId} />;
}
