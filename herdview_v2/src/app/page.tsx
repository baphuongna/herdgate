import { PROTOCOL_VERSION } from "@/lib/protocol/envelope.ts";

export default function Page() {
  return (
    <main className="p-8 text-2xl">
      herdview_v2 <small className="text-sm opacity-60">protocol v{PROTOCOL_VERSION}</small>
    </main>
  );
}
