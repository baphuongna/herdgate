import { ActivityScreen } from "../../components/insights/ActivityScreen.tsx";
import { ViewMount } from "../../ui/route/ViewMount.tsx";

// Kit-first ticket 03: Activity replaces the old Insights dashboard (sketches/a-act.jpg).
export default function Page() {
  return (
    <ViewMount view="insights">
      <ActivityScreen />
    </ViewMount>
  );
}
