import { ViewMount } from "../../../ui/route/ViewMount.tsx";
import { MachineDetailPlaceholder } from "../../../ui/route/MachineDetailPlaceholder.tsx";

// One prerendered document stands for every machine id (the id is read in the browser, from the URL): the page
// stays static, so its inline scripts have fixed hashes (O9). Ticket 06 replaces the placeholder.
export const dynamicParams = false;
export function generateStaticParams(): { id: string }[] {
  return [{ id: "_" }];
}

export default function Page() {
  return (
    <ViewMount view="machines">
      <MachineDetailPlaceholder />
    </ViewMount>
  );
}
