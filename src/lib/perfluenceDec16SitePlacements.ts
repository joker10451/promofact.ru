import { isCouponActive } from "@/lib/couponExpiry";
import { carriesOverduePlacement, isExhaustedCode } from "@/lib/overduePlacements";
import { isPublicPerfluenceWidgetCoupon, perfluencePlacementChannel } from "@/lib/perfluenceAffiliateSafety";
import { isPausedPublisherProject, isPausedPublisherStore } from "@/lib/publisherPauses";
import type { Affiliate, Coupon, Store } from "@/lib/types";
import { KASSIR_DEC28_REVIEW_FROM, KASSIR_DEC28_EXPIRES, KASSIR_DEC28_PLACEMENTS } from "@/lib/kassirDec28Renewal";
import { getCouponAudience } from "@/lib/storeCouponAudience";
import { DEC31_REVIEW_START } from "@/lib/perfluenceDec30Website";

const from = Date.parse("2026-12-16T00:00:00+03:00");
const expires = "2026-12-31T23:59:59+03:00";

function siteAffiliate(href: string, marker: string, advertiser: string): Affiliate {
  const url = new URL(href);
  url.searchParams.set("erid", marker);
  return { link: url.href, landingLink: url.href, ordMarker: marker, ordText: advertiser + " erid: " + marker };
}

const placements = {
  "m-kosmetik": {
    project: 2548,
    id: 17595105,
    code: "MKDFPXX17",
    bonusName: "Скидка 41% на один любой заказ от 2 500 ₽ в приложении «Магнит Доставка»",
    terms: "Скидка 41% на один любой заказ от 2 500 ₽ в разделе М.Косметик в приложении «Магнит Доставка». Максимальная скидка — 1 100 ₽. Промокод действует по 31 декабря 2026 года включительно.",
    label: "На один любой заказ",
    first: false,
    min: 2500,
    affiliate: siteAffiliate("https://mgntksm1.prfl.me/sites/8xgeqd", "2RanynojeWp", 'Реклама. АО "Тандер", ИНН 2310031475.'),
  },
  "kassir-ru": {
    project: 2533,
    id: 17595106,
    code: "NPP1580",
    bonusName: "Скидка 60% на сервисный сбор на первый заказ",
    terms: "Скидка 60% только на сервисный сбор, а не на стоимость билета. Первый заказ определяется по адресу электронной почты: по этому адресу раньше не должно быть заказов. Акция действует по 31 декабря 2026 года включительно.",
    label: "Только первый заказ",
    first: true,
    min: null,
    affiliate: siteAffiliate("https://kssr.prfl.me/sites/jc8ldt", "2Ranynrhd5W", 'Реклама. ООО "Кассир.Ру-Национальный Билетный Оператор", ИНН 7841075409.'),
  },
} as const;

const KASSIR_REPEAT_CODE = "NSP529";
const KASSIR_REPEAT_PROJECT = 2533;
const KASSIR_REPEAT_POST = 17567789;
const KASSIR_REPEAT_BONUS = 9724;
// Same ID as parsePayload for this post/bonus pair.
const KASSIR_REPEAT_ID = KASSIR_REPEAT_POST * 100000 + KASSIR_REPEAT_BONUS;
const KASSIR_REPEAT_PATH = /^https:\/\/kssr\.prfl\.me\/sites\/svofmw(?:[/?#]|$)/i;
const KASSIR_REPEAT_SITE = siteAffiliate(
  "https://kssr.prfl.me/sites/svofmw", "2Ranykj8R3S",
  'Реклама. ООО "Кассир.Ру-Национальный Билетный Оператор", ИНН 7841075409.',
);

// The site publication #17595106 was re-reviewed on 26 Dec. Its advertised
// tracking period closes before the nominal coupon expiry (31 Jan).
// Never rebuild the older shop-only December fallbacks after the new review;
// only consume the exact rows already approved in the merged catalog.
export const KASSIR_DEC26_REVIEW_FROM = Date.parse("2026-12-26T17:33:00+03:00");
export const KASSIR_DEC26_EXPIRES = "2027-01-14T23:59:59.999+03:00";
const KASSIR_DEC26_SOURCE = "https://kssr.prfl.me/sites/jc8ldt?erid=2Ranynrhd5W";
const KASSIR_DEC26_BONUSES = {
  NPP1580: { id: 17595106 * 100000 + 17790, audience: "first-order" },
  NSP529: { id: 17595106 * 100000 + 9724, audience: "repeat-order" },
} as const;

export function isKassirDec26ReviewedOffer(c: Coupon, now = Date.now()): boolean {
  const code = c.promocode.code as keyof typeof KASSIR_DEC26_BONUSES;
  const reviewed = KASSIR_DEC26_BONUSES[code];
  const renewal = now >= KASSIR_DEC28_REVIEW_FROM && reviewed ? KASSIR_DEC28_PLACEMENTS[code] : null;
  const id = renewal?.id ?? reviewed?.id;
  const source = renewal ? renewal.link + "?erid=" + renewal.erid : KASSIR_DEC26_SOURCE;
  const marker = renewal?.erid ?? "2Ranynrhd5W";
  const expiry = renewal ? KASSIR_DEC28_EXPIRES : KASSIR_DEC26_EXPIRES;
  return Number.isFinite(now) && now >= KASSIR_DEC26_REVIEW_FROM &&
    Boolean(reviewed) && c.store.slug === "kassir-ru" && c.store.id === KASSIR_REPEAT_PROJECT &&
    c.id === id && c.promocode.id === id &&
    c.promocode.expires === expiry && isCouponActive(c.promocode.expires, now) &&
    getCouponAudience(c.promocode) === reviewed.audience &&
    c.affiliate.link === source && c.affiliate.landingLink === source &&
    c.affiliate.ordMarker === marker && c.affiliate.ordText.includes("7841075409") &&
    isPublicPerfluenceWidgetCoupon(c) && !carriesOverduePlacement(c) && !isExhaustedCode(c) &&
    !isPausedPublisherStore(c.store.slug) && !isPausedPublisherProject(c.store.id);
}

function withKassirDec26ReviewedOffers<T extends Store & { coupons: Coupon[] }>(store: T, now: number): T {
  const isFeeCode = (c: Coupon) => c.store.id === KASSIR_REPEAT_PROJECT &&
    c.store.slug === "kassir-ru" &&
    ["NPP1580", "NSP529"].includes(c.promocode.code.trim().toUpperCase());
  const seen = new Set<string>();
  const coupons = store.coupons.filter(c => {
    if (!isFeeCode(c)) return true;
    if (!isKassirDec26ReviewedOffer(c, now) || seen.has(c.promocode.code)) return false;
    seen.add(c.promocode.code);
    return true;
  });
  return coupons.length === store.coupons.length ? store : { ...store, coupons };
}

// Website post 17567789 is published, but the widget currently emits NSP529
// only with the Telegram placement. Never copy those Telegram attributes.
function withReviewedKassirRepeatSitePlacement<T extends Store & { coupons: Coupon[] }>(store: T, now: number): T {
  if (store.slug !== "kassir-ru") return store;
  const isExactCode = (c: Coupon) => c.store.id === KASSIR_REPEAT_PROJECT &&
    c.promocode.code.trim().toUpperCase() === KASSIR_REPEAT_CODE;
  const paused = isPausedPublisherStore(store.slug) || isPausedPublisherProject(KASSIR_REPEAT_PROJECT);
  const isVerifiedSite = (c: Coupon) => {
    const landing = c.affiliate.landingLink || c.affiliate.link;
    return !paused && Boolean(c.promocode.expires) && isCouponActive(c.promocode.expires, now) &&
      !carriesOverduePlacement(c) && !isExhaustedCode(c) &&
      perfluencePlacementChannel(c.affiliate.link) === "website" && perfluencePlacementChannel(landing) === "website" &&
      isPublicPerfluenceWidgetCoupon(c) &&
      isPublicPerfluenceWidgetCoupon({ affiliate: { ...c.affiliate, link: landing } });
  };
  const isReviewedPlacement = (c: Coupon) => c.id === KASSIR_REPEAT_ID || c.id === KASSIR_REPEAT_POST ||
    c.promocode.id === KASSIR_REPEAT_ID || c.promocode.id === KASSIR_REPEAT_POST ||
    c.affiliate.ordMarker === KASSIR_REPEAT_SITE.ordMarker || KASSIR_REPEAT_PATH.test(c.affiliate.link) ||
    KASSIR_REPEAT_PATH.test(c.affiliate.landingLink ?? "");
  // Prefer a genuinely new valid website placement, never a later widget expiry
  // for the original post. The confirmed period below owns that post.

  const { coupons: existing, ...baseStore } = store;
  const liveIndex = existing.findIndex((c) => isExactCode(c) && !isReviewedPlacement(c) && isVerifiedSite(c));
  const clean = existing.filter((c, i) => !isExactCode(c) || i === liveIndex);
  const safeStore = clean.length === existing.length ? store : { ...store, coupons: clean };
  if (liveIndex >= 0 || paused || now < from || !isCouponActive(expires, now)) return safeStore;

  const coupon: Coupon = {
    id: KASSIR_REPEAT_ID,
    store: { ...baseStore, id: KASSIR_REPEAT_PROJECT },
    promocode: {
      id: KASSIR_REPEAT_ID, code: KASSIR_REPEAT_CODE, bonusName: "Скидка 50% на сервисный сбор на каждый заказ",
      terms: "Скидка действует только на сервисный сбор, а не на стоимость билета, при первом и повторных заказах. Не распространяется на события: Егор Крид, МОТ, The Hatters, XOLIDAYBOY, Дима Билан, Филипп Киркоров, Медиа Баскет, события РФС, мюзикл «Любовь без памяти», Ленинград, Zivert, Sqwoz Bab и Олег Газманов. Возможны исключения в отдельных городах.",
      expires, isHit: false, isUniversal: false, isFirstOrderOnly: false,
      customerTypeLabel: "Первый и повторные заказы", minimumOrder: null,
      region: "RU", isBarcode: false, barcodeImage: null, group: "perfluence",
    },
    affiliate: KASSIR_REPEAT_SITE,
    extraLinks: [],
  };
  return isVerifiedSite(coupon) ? { ...safeStore, coupons: [coupon, ...clean] } : safeStore;
}

// These freshly issued placements run on the two standalone store pages.
// Prefer the confirmed site record for this exact code until its published expiry.
export function withDec16SitePlacement<T extends Store & { coupons: Coupon[] }>(store: T, now = Date.now()): T {
  // The 31 Dec signed SITE renewal supersedes only the legacy M.Kosmetik
  // fallback. The merged catalog owns the renewed terms and attribution.
  if (store.slug === "m-kosmetik" && now >= DEC31_REVIEW_START) {
    const old = placements["m-kosmetik"];
    const coupons = store.coupons.filter(c => !(
      c.store.id === old.project && c.store.slug === "m-kosmetik" &&
      c.promocode.code.trim().toUpperCase() === old.code &&
      (c.id === old.id || c.promocode.id === old.id ||
        /^https:\/\/mgntksm1\.prfl\.me\/sites\/8xgeqd(?:[/?#]|$)/i.test(c.affiliate.link))
    ));
    return coupons.length === store.coupons.length ? store : { ...store, coupons };
  }
  if (store.slug === "kassir-ru" && now >= KASSIR_DEC26_REVIEW_FROM) {
    return withKassirDec26ReviewedOffers(store, now);
  }
  store = withReviewedKassirRepeatSitePlacement(store, now);
  const p = placements[store.slug as keyof typeof placements];
  if (!p || now < from || !isCouponActive(expires, now) || isPausedPublisherStore(store.slug) || isPausedPublisherProject(p.project)) return store;
  const { coupons: existingCoupons, ...baseStore } = store;
  const coupon: Coupon = {
    id: p.id,
    store: { ...baseStore, id: p.project },
    promocode: {
      id: p.id, code: p.code, bonusName: p.bonusName, terms: p.terms, expires, isHit: false,
      isUniversal: !p.first, isFirstOrderOnly: p.first, customerTypeLabel: p.label,
      minimumOrder: p.min === null ? null : { value: p.min, currency: "RUB" },
      region: "RU", isBarcode: false, barcodeImage: null, group: "perfluence",
    },
    affiliate: p.affiliate,
    extraLinks: [],
  };
  if (perfluencePlacementChannel(coupon.affiliate.link) !== "website" || !isPublicPerfluenceWidgetCoupon(coupon) || carriesOverduePlacement(coupon) || isExhaustedCode(coupon)) return store;
  return { ...store, coupons: [coupon, ...existingCoupons.filter(c => c.promocode.code.trim().toUpperCase() !== p.code)] };
}

const ASHAN_FROM = Date.parse("2026-12-17T00:00:00+03:00");
const ASHAN_EXPIRES = "2026-12-20T23:59:59+03:00";
const ASHAN_SITE = siteAffiliate(
  "https://auchan.prfl.me/sites/nk2iaq", "2RanykZ81Gg", 'Реклама. ООО "Ашан", ИНН 7703270067.',
);
const ASHAN_OLD_LINK = "https://auchan.prfl.me/sites/o4g824?erid=2Ranyo181Me";
const ASHAN_CODES = {
  PFWD0EFK: { percent: 30, minimum: 1500, limit: 550, first: true },
  PFFD0EFK: { percent: 15, minimum: 3000, limit: 600, first: false },
} as const;

// Re-link only the two existing site cards, never a Telegram or other network row.
export function withReviewedAshanSitePlacement<T extends Store & { coupons: Coupon[] }>(store: T, now = Date.now()): T {
  if (store.slug !== "ashan" || now < ASHAN_FROM ||
      !isCouponActive(ASHAN_EXPIRES, now) || isPausedPublisherStore(store.slug) ||
      isPausedPublisherProject(1790) || carriesOverduePlacement({ affiliate: ASHAN_SITE }) ||
      perfluencePlacementChannel(ASHAN_SITE.link) !== "website" ||
      !isPublicPerfluenceWidgetCoupon({ affiliate: ASHAN_SITE })) return store;

  const seen = new Set<string>();
  const coupons = store.coupons.flatMap((coupon) => {
    const code = coupon.promocode.code.trim().toUpperCase();
    const offer = ASHAN_CODES[code as keyof typeof ASHAN_CODES];
    if (!offer || coupon.store.id !== 1790 ||
        (coupon.affiliate.link !== ASHAN_OLD_LINK && coupon.affiliate.link !== ASHAN_SITE.link) ||
        isExhaustedCode(coupon)) return [coupon];
    if (seen.has(code)) return [];
    seen.add(code);
    const order = offer.first ? "первый заказ" : "один повторный заказ";
    return [{
      ...coupon,
      affiliate: ASHAN_SITE,
      extraLinks: [],
      promocode: {
        ...coupon.promocode,
        bonusName: `Скидка ${offer.percent}% на ${order} от ${offer.minimum.toLocaleString("ru-RU")} ₽`,
        terms: `Максимальная скидка ${offer.limit} ₽. Только онлайн-доставка при заказе на сайте или в приложении iOS/Android. Товары со скидкой, алкоголь и социальные товары исключены.`,
        expires: ASHAN_EXPIRES,
        isFirstOrderOnly: offer.first,
        isUniversal: false,
        customerTypeLabel: offer.first ? "Первый заказ" : "Повторный заказ",
        minimumOrder: { value: offer.minimum, currency: "RUB" },
      },
    }];
  });
  return seen.size ? { ...store, coupons } : store;
}

const VKUSVILL_FROM = Date.parse("2026-12-18T00:00:00+03:00");
const VKUSVILL_EXPIRES = "2026-12-31";
const VKUSVILL_OLD = "https://vksvl.prfl.me/sites/2q5xu9?erid=2RanyoADg4k";
const VKUSVILL_SITE = siteAffiliate(
  "https://vksvl.prfl.me/sites/v1ru4d", "2Ranyo4Q812",
  "Реклама. АО ВкусВилл, ОГРН 1217700253671. Подробности на сайте vkusvill.ru.",
);
const VKUSVILL_REVIEWED_CODES: ReadonlySet<string> = new Set(["VSTCLCZ", "VSYGG5G", "VSDJR76"]);

// Relink only the existing, verified first-order website cards on the standalone store route.
export function withReviewedVkusVillSitePlacement<T extends Store & { coupons: Coupon[] }>(store: T, now = Date.now()): T {
  if (store.slug !== "vkusvill-dostavka" || now < VKUSVILL_FROM || !isCouponActive(VKUSVILL_EXPIRES, now) ||
      isPausedPublisherStore(store.slug) || isPausedPublisherProject(1341) ||
      carriesOverduePlacement({ affiliate: VKUSVILL_SITE }) ||
      perfluencePlacementChannel(VKUSVILL_SITE.link) !== "website" ||
      !isPublicPerfluenceWidgetCoupon({ affiliate: VKUSVILL_SITE })) return store;

  const seen = new Set<string>();
  const coupons = store.coupons.flatMap((coupon) => {
    const code = coupon.promocode.code.trim().toUpperCase();
    if (!VKUSVILL_REVIEWED_CODES.has(code) || coupon.store.id !== 1341 ||
        (coupon.affiliate.link !== VKUSVILL_OLD && coupon.affiliate.link !== VKUSVILL_SITE.link) ||
        coupon.promocode.isFirstOrderOnly !== true || !coupon.promocode.expires ||
        !isCouponActive(coupon.promocode.expires, now) ||
        isExhaustedCode({ promocode: coupon.promocode, affiliate: VKUSVILL_SITE })) return [coupon];
    if (seen.has(code)) return [];
    seen.add(code);
    return [{ ...coupon, affiliate: VKUSVILL_SITE, extraLinks: [] }];
  });
  return seen.size ? { ...store, coupons } : store;
}

export const DENTAL_SITE_AFFILIATE = siteAffiliate(
  "https://sberanalizy.prfl.me/sites/owp2ch",
  "2RanynaPkyi",
  "Реклама. ООО «Докдок» ИНН 9710011437.",
);
export const DENTAL_REVIEW_BY = "2026-12-23T23:59:59+03:00";
export function isDentalPlacementLive(now = Date.now()): boolean {
  // Partner did not publish an end date. Fail closed at our internal review deadline.
  return now >= from && now <= Date.parse(DENTAL_REVIEW_BY) && !isPausedPublisherProject(2451) &&
    perfluencePlacementChannel(DENTAL_SITE_AFFILIATE.link) === "website" &&
    isPublicPerfluenceWidgetCoupon({ affiliate: DENTAL_SITE_AFFILIATE }) &&
    !carriesOverduePlacement({ affiliate: DENTAL_SITE_AFFILIATE });
}

// The code-free dental advert has no partner expiry. Its already-reviewed
// website placement must obey the same internal deadline as its article.
export function isReviewedDentalSitePlacement(c: Coupon): boolean {
  return c.store.id === 2451 && c.store.slug === "sberzdorovie" &&
    c.id === 17595103 && c.promocode.id === 17595103 && c.promocode.code.trim() === "" &&
    c.affiliate.link === DENTAL_SITE_AFFILIATE.link &&
    c.affiliate.ordMarker === DENTAL_SITE_AFFILIATE.ordMarker;
}

export function isQuarantinedDentalSitePlacement(c: Coupon, now = Date.now()): boolean {
  return isReviewedDentalSitePlacement(c) && !isDentalPlacementLive(now);
}
