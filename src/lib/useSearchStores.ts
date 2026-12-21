"use client";

import { useEffect, useState } from "react";
import { STORE_SEARCH_SEED_ID, type StoreSuggestion } from "@/lib/searchIndex";

const TTL_MS = 60_000;
const SESSION_KEY = "promofact-store-search:v1";
type CachedStores = { stores: StoreSuggestion[]; expiresAt: number };

let cache: CachedStores | undefined;
let seed: { element: HTMLElement; stores: StoreSuggestion[] } | undefined;
let inFlight: Promise<StoreSuggestion[]> | undefined;

function readSeed(): StoreSuggestion[] | undefined {
  const element = document.getElementById(STORE_SEARCH_SEED_ID);
  if (!element) return seed?.stores;
  if (seed?.element === element) return seed.stores;
  try {
    const payload: unknown = JSON.parse(element.textContent ?? "");
    if (!Array.isArray(payload)) return undefined;
    const stores: StoreSuggestion[] = [];
    for (const row of payload) {
      if (!Array.isArray(row) || row.length !== 3 || !row.every((value) => typeof value === "string")) {
        return undefined;
      }
      const [slug, name, category] = row as [string, string, string];
      stores.push({ slug, name, category, logo: null });
    }
    seed = { element, stores };
    return stores;
  } catch {
    return undefined;
  }
}

function isStoreSuggestion(value: unknown): value is StoreSuggestion {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return typeof record.slug === "string" && typeof record.name === "string" &&
    typeof record.category === "string" && (record.logo === null || typeof record.logo === "string");
}

function readCache(): CachedStores | undefined {
  const now = Date.now();
  if (cache && cache.expiresAt > now) return cache;
  try {
    const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? "null") as CachedStores | null;
    if (saved && Number.isFinite(saved.expiresAt) && saved.expiresAt > now &&
        saved.expiresAt <= now + TTL_MS && Array.isArray(saved.stores) && saved.stores.every(isStoreSuggestion)) {
      cache = saved;
      return cache;
    }
  } catch {
    // Storage can be disabled; the server-rendered seed still works.
  }
  return undefined;
}

function requestStores() {
  const current = readCache();
  if (current) return Promise.resolve(current.stores);
  if (!inFlight) {
    inFlight = fetch("/api/search/stores", { signal: AbortSignal.timeout(12000) })
      .then(async (res) => {
        if (!res.ok) throw new Error("Store index unavailable");
        const data = (await res.json()) as { stores?: unknown };
        if (!Array.isArray(data.stores) || !data.stores.every(isStoreSuggestion)) {
          throw new Error("Invalid store index");
        }
        cache = { stores: data.stores, expiresAt: Date.now() + TTL_MS };
        try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(cache)); } catch {}
        return cache.stores;
      })
      .finally(() => { inFlight = undefined; });
  }
  return inFlight;
}

export function prepareStoreSearch(): void {
  void requestStores().catch(() => {});
}

export function useSearchStores(active: boolean) {
  const [stores, setStores] = useState<StoreSuggestion[] | null>(null);
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const initial = readCache()?.stores ?? readSeed();
    if (initial) queueMicrotask(() => { if (!cancelled) setStores(initial); });
    requestStores().then(
      (next) => { if (!cancelled) setStores(next); },
      () => { if (!initial && !cancelled) setStores(null); },
    );
    return () => { cancelled = true; };
  }, [active]);
  return stores;
}
