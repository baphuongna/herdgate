import { MachinesScreen } from "../../components/machines/MachinesScreen.tsx";
import { ViewMount } from "../../ui/route/ViewMount.tsx";

export default function Page() {
  return (
    <ViewMount view="machines">
      <MachinesScreen />
    </ViewMount>
  );
}
