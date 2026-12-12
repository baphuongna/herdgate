import { ViewMount } from "../../ui/route/ViewMount.tsx";
import { AgentsScreen } from "../../components/agents/AgentsScreen.tsx";

// Screen 4: a static server file; the screen is a client component with no function props (D7).
export default function Page() {
  return (
    <ViewMount view="agents">
      <AgentsScreen />
    </ViewMount>
  );
}
