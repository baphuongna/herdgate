import { ViewMount } from "../../ui/route/ViewMount.tsx";
import { NeedsYouScreen } from "../../components/agents/NeedsYouScreen.tsx";

// Ticket 02 (sketch A): Needs you view — phone tab and desktop centre page reached from the sidebar header.
export default function Page() {
  return (
    <ViewMount view="agents">
      <NeedsYouScreen />
    </ViewMount>
  );
}
