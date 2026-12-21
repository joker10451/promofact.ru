import { isCouponActive } from "@/lib/couponExpiry";
import { carriesOverduePlacement, isExhaustedCode } from "@/lib/overduePlacements";
import { isPublicPerfluenceWidgetCoupon, perfluencePlacementChannel } from "@/lib/perfluenceAffiliateSafety";
import { isPausedPublisherProject, isPausedPublisherStore } from "@/lib/publisherPauses";
import { STABLE_STORES } from "@/lib/stableStores";
import type { Coupon, Store } from "@/lib/types";

const expires = "2026-12-31T23:59:59+03:00";
const advertiser = 'Реклама. ООО "АРНЕСТ ЮНИРУСЬ", ИНН 7705183476';

const repeat: Store = {
  id: 2026122101,
  slug: "repeat",
  name: "Repeat",
  logo: null,
  category: "Косметика и парфюмерия",
  categorySlug: "kosmetika-i-parfyumeriya",
  about: "Предложения бренда Repeat на Ozon.",
  conditions: null,
  site: "https://www.ozon.ru/",
  activeBloggers: 0,
};

function offer(store: Store, id: number, code: string, href: string, erid: string, repeatOrders: boolean): Coupon {
  const link = new URL(href);
  link.searchParams.set("erid", erid);
  return {
    id,
    store,
    promocode: {
      id, code, expires,
      bonusName: `Скидка 20% на продукцию ${store.name} на Ozon`,
      terms: `Промокод даёт скидку 20% на продукцию ${store.name} на Ozon. Действует по 31 декабря 2026 года включительно, до 23:59 МСК.`,
      isHit: false,
      isUniversal: repeatOrders,
      isFirstOrderOnly: false,
      customerTypeLabel: repeatOrders ? "Первый и повторные заказы" : null,
      region: "RU", isBarcode: false, barcodeImage: null, group: "perfluence",
    },
    affiliate: { link: link.href, landingLink: link.href, ordMarker: erid, ordText: `${advertiser} erid: ${erid}` },
    extraLinks: [],
  };
}

const reviewed = [
  offer(
    { ...STABLE_STORES["chistaya-liniya"], activeBloggers: STABLE_STORES["chistaya-liniya"].activeBloggers ?? 0 },
    1752776817620, "20PUREL",
    "https://pureline.prfl.me/sites/vjbjhh", "2RanymYtAg4", true,
  ),
  offer(repeat, 2026122102, "A071C6641F6B", "https://repeat.prfl.me/sites/kbfde1", "2RanykdVc5r", false),
];

export function getReviewedDec21OzonPlacements(now = Date.now()): Coupon[] {
  return reviewed.filter((coupon) =>
    isCouponActive(coupon.promocode.expires, now) &&
    !isPausedPublisherStore(coupon.store.slug) &&
    !isPausedPublisherProject(coupon.store.id) &&
    !carriesOverduePlacement(coupon) && !isExhaustedCode(coupon) &&
    perfluencePlacementChannel(coupon.affiliate.link) === "website" &&
    isPublicPerfluenceWidgetCoupon(coupon)
  );
}

export function sameDec21OzonPlacementCoupon(first: Coupon, second: Coupon): boolean {
  if (first.promocode.code.trim().toUpperCase() !== second.promocode.code.trim().toUpperCase()) return false;
  if (first.store.slug === second.store.slug) return true;
  // Widget project 4526 groups both Ozon links under Clean Line. Only relocate
  // the exact Repeat product coupon with its own brand's Perfluence website URL.
  return first.store.slug === "repeat" && second.store.slug === "chistaya-liniya" &&
    second.affiliate.link.startsWith("https://repeat.prfl.me/sites/");
}
