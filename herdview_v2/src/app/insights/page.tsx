import { InsightsRedirect } from "../../components/insights/InsightsRedirect.tsx";
import { ViewMount } from "../../ui/route/ViewMount.tsx";

// Kit-first ticket 03: `/insights` redirects to `/activity`, preserving query and hash.
export default function Page() {
  return (
    <ViewMount view="insights">
      <InsightsRedirect />
    </ViewMount>
  );
}
