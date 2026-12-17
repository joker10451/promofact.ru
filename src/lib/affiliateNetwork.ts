import type { Promocode, Store } from "@/lib/types";

export type AffiliateNetwork = "advcake" | "pampadu" | "admitad";

/** Only catalog provenance, never affiliate URL parameters or promo text.
 * The external feed importers reserve separate synthetic store ID bands:
 * 7M GetBlogger, 8M AdvCake, 9M legacy Admitad XML. API Admitad and
 * the curated Pampadu catalog set the promo group explicitly.
 */
export function couponAffiliateNetwork(coupon: { store: Pick<Store, "id">; promocode: Pick<Promocode, "group"> }): AffiliateNetwork | undefined {
  const { group } = coupon.promocode;
  if (group === "pampadu" || group === "admitad") return group;
  const { id } = coupon.store;
  if (Number.isSafeInteger(id) && id > 8_000_000 && id < 9_000_000) return "advcake";
  if (Number.isSafeInteger(id) && id > 9_000_000 && id < 10_000_000) return "admitad";
}
