import { InsightsScreen } from "../../components/insights/InsightsScreen.tsx";
import { ViewMount } from "../../ui/route/ViewMount.tsx";

// The route is final (D7); the screen is client-rendered (D14) under ViewMount and gets no function props.
export default function Page() {
  return (
    <ViewMount view="insights">
      <InsightsScreen />
    </ViewMount>
  );
}
