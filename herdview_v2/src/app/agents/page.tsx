import { ViewMount } from "../../ui/route/ViewMount.tsx";
import { KitAgentsScreen } from "../../components/agents/KitAgentsScreen.tsx";

// Screen 4: a static server file; the screen is a client component with no function props (D7).
export default function Page() {
  return (
    <ViewMount view="agents">
      <KitAgentsScreen />
    </ViewMount>
  );
}
