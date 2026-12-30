import { createHash } from "node:crypto";
import type { CatalogCoupon } from "./catalogCoupon";

export interface CatalogSnapshot {
  version: string;
  totalCoupons: number;
  totalStores: number;
}

// Fingerprint the actual public catalog representations, not feed timestamps
// or counts alone. Ignore ranking and object field order but retain duplicates,
// offer terms, attribution, deadlines and all other serialized public fields.
// This module is used only by server pages, the API route and the audit.
export function buildCatalogSnapshot(coupons: readonly CatalogCoupon[]): CatalogSnapshot {
  const rows = coupons.map((coupon) => JSON.stringify(coupon, (_key, value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]]))
      : value,
  )).sort();
  const version = "v1-" + createHash("sha256").update(rows.join("\n")).digest("hex");
  return {
    version,
    totalCoupons: coupons.length,
    totalStores: new Set(coupons.map((coupon) => coupon.store.slug)).size,
  };
}

export function catalogSnapshotAttributes(snapshot: CatalogSnapshot) {
  return {
    "data-catalog-version": snapshot.version,
    "data-catalog-coupons": snapshot.totalCoupons,
    "data-catalog-stores": snapshot.totalStores,
  };
}
