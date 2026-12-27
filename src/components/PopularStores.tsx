import Link from "next/link";
import { getCoupons, getStores } from "@/lib/perfluence";
import StoreLogo from "@/components/StoreLogo";
import { plural } from "@/lib/format";
import { withoutLegacyTwins } from "@/lib/storeDisplayName";
import { withoutForbiddenCoPromotions } from "@/lib/publisherPlacementRules";
import { isHomeWebsitePlacementAllowed } from "@/lib/homePriorityOffers";

export default async function PopularStores() {
  let stores: Awaited<ReturnType<typeof getStores>> = [];
  let recommended: Awaited<ReturnType<typeof getCoupons>> = [];
  try {
    const [availableStores, coupons] = await Promise.all([getStores(), getCoupons()]);
    stores = withoutLegacyTwins(availableStores);
    // Share the homepage's publisher restrictions; do not reintroduce a paused
    // or incompatible merchant through a stale fixed brand shortcut.
    recommended = withoutForbiddenCoPromotions(coupons).filter(c => c.store.slug !== "plati-po-miru" || isHomeWebsitePlacementAllowed(c));
  } catch {
    stores = [];
  }

  if (stores.length === 0) return null;

  // getCoupons already supplies active offers in the reviewed recommendation order.
  // Keep that order and count only offers eligible for this homepage selection.
  const storeMap = new Map(stores.map((s) => [s.slug, s]));
  const top: typeof stores = [];
  const offersByStore = new Map<string, typeof recommended>();
  for (const coupon of recommended) {
    const offers = offersByStore.get(coupon.store.slug) || [];
    offers.push(coupon);
    offersByStore.set(coupon.store.slug, offers);
  }
  for (const [slug, coupons] of offersByStore) {
    if (top.length >= 12) break;
    const store = storeMap.get(slug);
    if (store && coupons.length > 0) top.push({ ...store, coupons });
  }
  if (top.length === 0) return null;

  return (
    <section aria-label="Популярные магазины" className="py-1 sm:py-2">
      <div>
        <div className="mb-2.5 sm:mb-6 flex flex-wrap items-end justify-between gap-3">
          <div className="flex items-center gap-2">
            <div>
              <h2 className="font-display text-xl sm:text-2xl md:text-3xl font-extrabold text-ink">
                Популярные магазины
              </h2>
              <p className="hidden text-xs text-ink/60 font-medium sm:block">
                Промокоды {top.slice(0, 3).map((s) => s.name).join(", ")} и других
              </p>
            </div>
          </div>
          <Link
            href="/promokody"
            prefetch={false}
            className="text-xs sm:text-sm font-bold text-red hover:text-red-dark transition-colors shrink-0"
          >
            Все магазины ({stores.length}) →
          </Link>
        </div>

        {/* Сетка популярных брендов в стиле Pikabu (круглые иконки, бейджи акций) */}
        <div className="grid grid-cols-3 pl-px pt-px sm:grid-cols-4 md:grid-cols-6">
          {top.slice(0, 12).map((s, index) => (
            <Link
              key={s.slug}
              href={s.slug === "plati-po-miru" ? `/store/${s.slug}#coupon-${s.coupons[0].id}` : `/store/${s.slug}`}
              prefetch={false}
              className={`${index >= 6 ? "hidden sm:flex" : "flex"} group -ml-px -mt-px min-w-0 flex-col items-center justify-center border border-line bg-white px-2 py-3 sm:py-5 text-center transition-colors hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red`}
            >
              <div className="flex h-16 w-16 sm:h-[72px] sm:w-[72px] shrink-0 items-center justify-center rounded-lg bg-white p-1.5">
                <StoreLogo
                  slug={s.slug}
                  name={s.name}
                  logo={s.logo}
                  site={s.site}
                  size={56}
                  priority={index < 6}
                  className="max-h-full max-w-full object-contain"
                />
              </div>
              <span className="mt-2.5 line-clamp-2 min-h-[2.4em] w-full break-words text-xs font-extrabold leading-tight sm:text-[13px] text-ink group-hover:text-red transition-colors">
                {s.name}
              </span>
              <span className="mt-0.5 inline-block text-[11px] font-medium tabular-nums text-ink/55">
                {s.coupons.length} {plural(s.coupons.length, "акция", "акции", "акций")}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
