import { CatalogScreen } from "../../components/catalog/CatalogScreen.tsx";
import { ViewMount } from "../../ui/route/ViewMount.tsx";

export default function Page() {
  return (
    <ViewMount view="catalog">
      <CatalogScreen />
    </ViewMount>
  );
}
