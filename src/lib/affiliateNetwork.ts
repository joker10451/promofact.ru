import type { Promocode, Store } from "@/lib/types";

export type AffiliateNetwork = "advcake" | "pampadu" | "admitad" | "getblogger" | "gdeslon";

/** Only catalog provenance, never affiliate URL parameters or promo text.
 * The external feed importers reserve separate synthetic store ID bands:
 * 7M GetBlogger, 8M AdvCake, 9M legacy Admitad XML, 10M GdeSlon. API Admitad and
 * the curated Pampadu catalog set the promo group explicitly.
 */
export function couponAffiliateNetwork(coupon: { store: Pick<Store, "id">; promocode: Pick<Promocode, "group"> }): AffiliateNetwork | undefined {
  const { group } = coupon.promocode;
  if (group === "pampadu" || group === "admitad" || group === "getblogger" || group === "gdeslon") return group;
  const { id } = coupon.store;
  if (Number.isSafeInteger(id) && id > 7_000_000 && id < 8_000_000) return "getblogger";
  if (Number.isSafeInteger(id) && id > 8_000_000 && id < 9_000_000) return "advcake";
  if (Number.isSafeInteger(id) && id > 9_000_000 && id < 10_000_000) return "admitad";
  if (Number.isSafeInteger(id) && id > 10_000_000 && id < 11_000_000) return "gdeslon";
}
