import { ViewMount } from "../../ui/route/ViewMount.tsx";
import { ViewPlaceholder } from "../../ui/route/ViewPlaceholder.tsx";

// Replaced by the workspaces screen's ticket; the route itself is final (D7).
export default function Page() {
  return (
    <ViewMount view="workspaces">
      <ViewPlaceholder view="workspaces" />
    </ViewMount>
  );
}
