"use client";

import MegaMenu, { type MegaMenuGroup } from "@/components/MegaMenu";
import MobileCatalogMenu from "@/components/MobileCatalogMenu";
import type { SeasonalPromo } from "@/lib/seasonalEvents";

/**
 * Единая клиентская граница для десктопного и мобильного меню каталога.
 * Позволяет передавать массив `groups` через RSC-поток один раз вместо двух.
 */
export default function CatalogMenus({
  groups,
  seasonal = null,
}: {
  groups: MegaMenuGroup[];
  seasonal?: SeasonalPromo | null;
}) {
  return (
    <>
      <MegaMenu groups={groups} />
      <MobileCatalogMenu groups={groups} seasonal={seasonal} />
    </>
  );
}
