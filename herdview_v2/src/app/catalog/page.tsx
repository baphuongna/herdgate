import { ViewPlaceholder } from "../../ui/route/ViewPlaceholder.tsx";

// The one view that is not under a client-only boundary (O8): its content is static (D14), ticket 10 fills it in.
export default function Page() {
  return <ViewPlaceholder view="catalog" />;
}
