import { ViewMount } from "../../ui/route/ViewMount.tsx";
import { ViewPlaceholder } from "../../ui/route/ViewPlaceholder.tsx";

// Replaced by the machines screen's ticket; the route itself is final (D7).
export default function Page() {
  return (
    <ViewMount view="machines">
      <ViewPlaceholder view="machines" />
    </ViewMount>
  );
}
