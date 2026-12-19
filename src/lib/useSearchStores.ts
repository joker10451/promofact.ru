"use client";

import { useEffect, useState } from "react";
import type { StoreSuggestion } from "@/lib/searchIndex";

const TTL_MS = 60_000;
let cache: { stores: StoreSuggestion[]; expiresAt: number } | undefined;
let inFlight: Promise<StoreSuggestion[]> | undefined;

function requestStores() {
  if (cache && Date.now() < cache.expiresAt) return Promise.resolve(cache.stores);
  if (!inFlight) {
    inFlight = fetch("/api/search/stores", { signal: AbortSignal.timeout(6000) })
      .then(async (res) => {
        if (!res.ok) throw new Error("Store index unavailable");
        const data = (await res.json()) as { stores: StoreSuggestion[] };
        if (!Array.isArray(data.stores)) throw new Error("Invalid store index");
        cache = { stores: data.stores, expiresAt: Date.now() + TTL_MS };
        return data.stores;
      })
      .finally(() => { inFlight = undefined; });
  }
  return inFlight;
}

export function useSearchStores(active: boolean) {
  const [stores, setStores] = useState<StoreSuggestion[] | null>(null);
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    requestStores().then(
      (next) => { if (!cancelled) setStores(next); },
      () => { if (!cancelled) setStores(null); },
    );
    return () => { cancelled = true; };
  }, [active]);
  return stores;
}
