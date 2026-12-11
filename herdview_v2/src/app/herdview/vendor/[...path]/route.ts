// The Catalog's source route (ticket 10). v1's `/herdview/vendor/` was served by server/static.ts (and a Vite middleware in
// dev); ticket 02 deleted that file, so the route lives here. The URL is unchanged: src/lib/catalog.ts asks for it as before.
// Request-time on purpose: the images are 40 MB of text, not worth copying into the build. The containment check is
// `resolveVendorFile` (src/lib/vendor-source.ts, unit-tested); this file only maps its answer to a Response.
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { resolveVendorFile } from "@/lib/vendor-source";

export const dynamic = "force-dynamic";

/** The vendored images sit beside the v1 app, outside this one (D2: read in place, never copied). */
const vendorRoot = (): string => process.env["HERDVIEW_V2_VENDOR"] ?? resolve(process.cwd(), "../herdview/vendor");

const TEXT = { "content-type": "text/plain; charset=utf-8", "x-content-type-options": "nosniff" } as const;
const REASON: Record<number, string> = { 400: "bad path", 403: "forbidden", 404: "not found", 410: "vendor source is not packaged" };

export async function GET(request: Request): Promise<Response> {
  const found = resolveVendorFile(vendorRoot(), new URL(request.url).pathname);
  if (found.status !== 200) {
    return new Response(REASON[found.status], { status: found.status, headers: found.status === 410 ? { ...TEXT, "x-herdview-source": "not-packaged" } : TEXT });
  }
  try {
    return new Response(await readFile(found.file), { status: 200, headers: TEXT });
  } catch {
    return new Response(REASON[404], { status: 404, headers: TEXT });
  }
}
