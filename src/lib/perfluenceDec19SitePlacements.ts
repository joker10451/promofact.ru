import { expiryTimestamp } from "@/lib/couponExpiry";
import { carriesOverduePlacement, isExhaustedCode } from "@/lib/overduePlacements";
import { isPublicPerfluenceWidgetCoupon, perfluencePlacementChannel } from "@/lib/perfluenceAffiliateSafety";
import { isPausedPublisherProject, isPausedPublisherStore } from "@/lib/publisherPauses";
import type { Affiliate, Coupon } from "@/lib/types";

// Two reviewed short-lived website posts. These exact codes are not published
// from the widget: placement, both URLs, availability and conditions come here.
const placements = {
  "m-kosmetik": {
    project: 2548, /* website post 17612237 */ code: "19DFHNWOV2",
    starts: "2026-12-19T00:00:00+03:00", expires: "2026-12-19T23:59:59.999+03:00",
    url: "https://mgntksm1.prfl.me/sites/hiobfs", marker: "2Ranym65ftp",
    advertiser: "Реклама. АО «Тандер», ИНН 2310031475.",
    bonusName: "Скидка 42% на один любой заказ от 2 500 ₽",
    terms: "Скидка 42% на один любой заказ от 2 500 ₽. Максимальная скидка — 2 000 ₽. Только доставка. Суммируется с акциями. Действует 19 декабря 2026 года до 23:59 МСК.",
  },
  "yandeks-puteshestviya": {
    project: 1135, /* website post 17612240 */ code: "PF-PIKNIKI5-TDQ5NT",
    starts: "2026-12-19T08:30:00+03:00", expires: "2026-12-20T23:59:59.999+03:00",
    url: "https://travelyandex.prfl.me/sites/sjwnkx", marker: "2RanymAXdjr",
    advertiser: "Реклама. ООО «ЯНДЕКС.ВЕРТИКАЛИ», ИНН 7704340327.",
    bonusName: "Скидка 15% на одно бронирование",
    terms: "Скидка 15%, максимум 100 000 ₽, на одно бронирование для всех пользователей сайта и приложения Яндекс Путешествий. Бронирование с 19 декабря 2026 года в 08:30 до 20 декабря в 23:59 МСК, проживание с 26 апреля по 23 мая 2027 года. Только при 100% предоплате. Одно применение на аккаунт. Не суммируется с баллами Яндекс Плюса.",
  },
} as const;

export function isDec19ShortSiteStore(slug: string): slug is keyof typeof placements {
  return Object.prototype.hasOwnProperty.call(placements, slug);
}

/** Exclude only the two exact project/code pairs from generic public feeds. */
export function isDec19ShortSiteCoupon(c: Pick<Coupon, "store" | "promocode">): boolean {
  const code = c.promocode.code.trim().toUpperCase();
  return Object.values(placements).some((p) => p.project === c.store.id && p.code === code);
}

export interface Dec19FlashOffer {
  code: string;
  title: string;
  terms: string;
  href: string;
  disclosure: string;
  expiresAt: number;
}

/** Never use this for static HTML/RSC. The dedicated API returns this per request. */
export function readDec19FlashOffer(slug: string, now: number): { offer: Dec19FlashOffer | null; retryAt: number | null } {
  const hidden = { offer: null, retryAt: null };
  if (!isDec19ShortSiteStore(slug) || !Number.isFinite(now)) return hidden;
  const p = placements[slug];
  const startsAt = Date.parse(p.starts);
  const expiresAt = expiryTimestamp(p.expires) + 1;
  if (now < startsAt) return { offer: null, retryAt: startsAt };
  if (now >= expiresAt || isPausedPublisherStore(slug) || isPausedPublisherProject(p.project)) return hidden;

  const url = new URL(p.url);
  url.searchParams.set("erid", p.marker);
  const affiliate: Affiliate = {
    link: url.href, landingLink: url.href, ordMarker: p.marker, ordText: p.advertiser + " erid: " + p.marker,
  };
  if (perfluencePlacementChannel(affiliate.link) !== "website" || !isPublicPerfluenceWidgetCoupon({ affiliate }) ||
      carriesOverduePlacement({ affiliate }) || isExhaustedCode({ promocode: { code: p.code } as Coupon["promocode"], affiliate })) return hidden;
  return {
    offer: { code: p.code, title: p.bonusName, terms: p.terms, href: affiliate.link, disclosure: affiliate.ordText, expiresAt },
    retryAt: Math.min(now + 30_000, expiresAt),
  };
}
