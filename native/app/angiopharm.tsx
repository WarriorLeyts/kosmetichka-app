import { CatalogBrowser } from "@/components/CatalogBrowser";
import { CatalogStoreContext, useAngiopharmCatalog } from "@/store/catalog";
export default function Angiopharm() {
  return <CatalogStoreContext.Provider value={{ store: useAngiopharmCatalog, name: "angiopharm" }}><CatalogBrowser collection="angiopharm" /></CatalogStoreContext.Provider>;
}
