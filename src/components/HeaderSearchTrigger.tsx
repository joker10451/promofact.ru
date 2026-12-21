"use client";

import { useEffect } from "react";
import Icon from "@/components/Icon";
import type { StoreSearchSeed } from "@/lib/searchIndex";
import { prepareStoreSearch, setStoreSearchSeed } from "@/lib/useSearchStores";

export default function HeaderSearchTrigger({ searchSeed }: { searchSeed: StoreSearchSeed }) {
  useEffect(() => setStoreSearchSeed(searchSeed), [searchSeed]);
  const handleClick = () => {
    window.dispatchEvent(new CustomEvent("promo:open-search"));
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      onPointerEnter={prepareStoreSearch}
      onFocus={prepareStoreSearch}
      aria-label="Поиск по магазинам и купонам"
      className="flex items-center gap-2 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-medium text-ink/60 hover:border-ink/30 hover:text-ink transition-colors cursor-pointer h-9 min-w-[36px] justify-center"
    >
      <Icon name="search" size={15} className="text-ink/50" />
      <span className="hidden md:inline lg:hidden xl:inline text-xs">Поиск...</span>
      <kbd className="hidden xl:inline-block rounded bg-white px-1.5 py-0.5 text-[10px] font-mono font-bold text-ink/40 border border-line">
        ⌘K
      </kbd>
    </button>
  );
}
