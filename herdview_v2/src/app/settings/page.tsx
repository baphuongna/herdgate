import { SettingsScreen } from "../../components/settings/SettingsScreen.tsx";
import { ViewMount } from "../../ui/route/ViewMount.tsx";

// Kit-first ticket 05: dedicated Sketch-A Settings page (`/settings`, sketches/a-set.jpg).
export default function Page() {
  return (
    <ViewMount view="settings">
      <SettingsScreen />
    </ViewMount>
  );
}
