import { ViewMount } from "../../../ui/route/ViewMount.tsx";
import { MachineDetailScreen } from "../../../components/machines/MachineDetailScreen.tsx";

// One prerendered document stands for every machine id (the id is read in the browser, from the URL): the page
// stays static, so its inline scripts have fixed hashes (O9).
export const dynamicParams = false;
export function generateStaticParams(): { id: string }[] {
  return [{ id: "_" }];
}

export default function Page() {
  return (
    <ViewMount view="machines">
      <MachineDetailScreen />
    </ViewMount>
  );
}
