import { SearchPage } from "../../ui/search/SearchPage.tsx";
import { ViewMount } from "../../ui/route/ViewMount.tsx";

// learn-orca-paseo-3 ticket 05: search across every session file on this machine.
export default function Page() {
  return (
    <ViewMount view="search">
      <SearchPage />
    </ViewMount>
  );
}
