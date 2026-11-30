import { Skeleton } from "@confluence/components/skeleton/index";
import "@confluence/components/skeleton/index.css";

/** What a view's place shows while its chunk loads. */
export function ViewSkeleton() {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-3" aria-busy="true" aria-label="Loading view">
      <Skeleton line width="35%" />
      <div className="grid flex-1 min-h-0 grid-cols-[16rem_1fr] gap-2">
        <Skeleton className="h-full" />
        <Skeleton className="h-full" />
      </div>
    </div>
  );
}
