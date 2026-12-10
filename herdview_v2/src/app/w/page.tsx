import { ViewMount } from "../../ui/route/ViewMount.tsx";
import { WorkbenchScreen } from "../../components/workbench/WorkbenchScreen.tsx";

// The Workbench (ticket 07). The route itself is final (D7) and static: the screen is a client component.
export default function Page() {
  return (
    <ViewMount view="workbench">
      <WorkbenchScreen />
    </ViewMount>
  );
}
