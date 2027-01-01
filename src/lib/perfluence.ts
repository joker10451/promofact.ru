import { applyReviewedCatalogMetadata, isQuarantinedCatalogCoupon } from "@/lib/reviewedCatalogCorrections";
import "server-only";
import { unstable_cache } from "next/cache";
import { cache as cacheForRender } from "react";
import { translit } from "@/lib/translit";
import { proxiedLogo } from "@/lib/logoProxy";
import { normalizeStore } from "@/lib/storeNormalizer";
import { withPoizonSelectionTerms, supersededByReviewedPoizonSelection } from "@/lib/poizonSelectionOffer";
import type { Affiliate, Coupon, Promocode, Store } from "@/lib/types";
import { CATEGORIES } from "@/lib/categoryTaxonomy";
import { isCouponActive } from "@/lib/couponExpiry";
import { getReviewedDec21OzonPlacements, sameDec21OzonPlacementCoupon } from "@/lib/perfluenceDec21OzonPlacements";
import { getReviewedDec22SitePlacements, sameDec22SiteCoupon } from "@/lib/perfluenceDec22SitePlacements";
import { getReviewedDec24Attribution, isReviewedDec24Attribution, supersededByDec24Attribution } from "@/lib/perfluenceDec24Attribution";
import { getReviewedDec25SitePlacements, isReviewedDec25SitePlacement, supersededByDec25SitePlacement } from "@/lib/perfluenceDec25SitePlacements";
import { DEC26_REVIEW_START, dec26SiteOffers, exactDec26Offer, supersededByDec26Offer } from "@/lib/perfluenceDec26Reconciliation";
import { reviewedSamokatDec28Offers, exactSamokatDec28Offer, supersededBySamokatDec28 } from "@/lib/samokatDec28Renewal";
import { reviewedDec30WebsiteOffers, exactDec30WebsiteOffer, supersededByDec30WebsiteOffer, applyDec30WebsiteMetadata } from "@/lib/perfluenceDec30Website";
import { getReviewedPublishedRecovery, isReviewedPublishedRecovery, supersededByPublishedRecovery } from "@/lib/perfluenceDec25PublishedRecovery";
import { reviewedDec23WebsiteCoupon } from "@/lib/perfluenceDec23AvitoSunlight";
import { getReviewedDec24SitePlacements, supersededByDec24SitePlacement } from "@/lib/perfluenceDec24SitePlacements";
import { STABLE_STORES } from "@/lib/stableStores";
import { isApprovedOct16PublisherOffer } from "@/lib/perfluenceOct16Offers";
import { isApprovedOct18WebsitePlacement } from "@/lib/perfluenceOct18Scheduled";
import { isWebsiteChannelAllowed, isGdeSlonPartnerLink, isGetBloggerPartnerLink, isPampaduPartnerLink, isPerfluencePartnerLink, isPublicPerfluenceWidgetCoupon, isVerifiedExternalFeedCoupon } from "@/lib/perfluenceAffiliateSafety";
import { isRegulatedAdvertiser, meetsMandatoryDisclaimers } from "@/lib/regulatedAds";
import { carriesOverduePlacement, isExhaustedCode, isPastReviewedSberPregnancyTracking } from "@/lib/overduePlacements";
import { isApprovedOct24Repost } from "@/lib/perfluenceRepeatsOct24";
import { isApprovedOct26WebsitePlacement } from "@/lib/perfluenceOct26Website";
import { isApprovedOct28PublisherPlacement } from "@/lib/perfluenceOct28Website";
import retiredAdmitadXmlProjects from "@/data/retired-admitad-xml-projects.json";
import { isPausedPublisherStore, isPausedWebsitePerfluenceOffer, withoutPausedPublisherOffers } from "@/lib/publisherPauses";
import { PERFLUENCE_STORE_ALIASES } from "@/lib/perfluenceStoreAliases";
import { isRealPromoCode } from "@/lib/dedupe";
import bundledFeed from "@/data/perfluence-feed.json";
import pampaduOffersData from "@/data/pampadu-offers.json";
import syncMeta from "@/data/sync-meta.json";
import earningsRank from "@/data/earnings-rank.json";
import { readLiveWidgetSnapshot } from "@/lib/perfluenceLiveSnapshot";
import { isQuarantinedDentalSitePlacement } from "@/lib/perfluenceDec16SitePlacements";
import { isDec19ShortSiteCoupon } from "@/lib/perfluenceDec19SitePlacements";

const WIDGET_URL = process.env.PERFLUENCE_WIDGET_URL ?? "";
const RESULTS_URL = process.env.PERFLUENCE_RESULTS_URL ?? "";

export function isPerfluenceConfigured(): boolean {
  return Boolean(WIDGET_URL);
}

/* ---------- примитивы ---------- */

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function num(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function bool(v: unknown): boolean {
  return v === true || v === 1 || v === "1" || v === "true";
}

export function isoDate(v: unknown): string | null {
  const s = str(v).trim();
  if (!s) return null;

  // Формат DD.MM.YYYY с возможным временем HH:mm или HH:mm:ss
  const ru = s.match(/^(\d{2})\.(\d{2})\.(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (ru) {
    const yyyy = ru[3];
    const mm = ru[2];
    const dd = ru[1];
    if (ru[4] !== undefined && ru[5] !== undefined) {
      const hh = ru[4];
      const min = ru[5];
      const ss = ru[6] !== undefined ? ru[6] : "00";
      return `${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}+03:00`;
    }
    return `${yyyy}-${mm}-${dd}`;
  }

  // Если строка в формате ISO (YYYY-MM-DD...)
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
    // Если уже указана таймзона (Z или +HH:MM / -HH:MM)
    if (/(?:Z|[+-]\d{2}:\d{2})$/.test(s)) return s;
    return `${s}+03:00`;
  }

  // Чистый date-only YYYY-MM-DD
  const m = s.match(/^\d{4}-\d{2}-\d{2}$/);
  if (m) return m[0];

  return s.slice(0, 10);
}

export function normalizeAffiliateLink(link: string, ordMarker?: string): string {
  if (!link) return "";
  try {
    const url = new URL(link);
    // Нормализуем только известные партнерские ссылки Perfluence (prfl.me)
    if (url.hostname === "prfl.me" || url.hostname.endsWith(".prfl.me")) {
      // Удаляем виджетные query-параметры трекинга
      url.searchParams.delete("source");
      url.searchParams.delete("source_id");
      if (ordMarker && !url.searchParams.has("erid")) {
        url.searchParams.set("erid", ordMarker);
      }
      return url.toString();
    }
    // Для всех сторонних / прямых URL — не модифицируем параметры
    return link;
  } catch {
    return link;
  }
}

function stripHtml(v: unknown): string {
  return str(v)
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/* ---------- трансформация ответа API → Coupon[] ---------- */

type Rec = Record<string, unknown>;

function asRec(v: unknown): Rec {
  return (v ?? {}) as Rec;
}

function regionStr(v: unknown): string | null {
  if (Array.isArray(v)) return v.map((x) => String(x)).join(", ") || null;
  const s = str(v).trim();
  return s || null;
}

/**
 * Собирает пары (промокод, группа) из ответа.
 * widget-json: data[].groups[].promocodes; legacy /json: data[].promocodes.
 *
 * Группа без промокодов — это акция по ссылке (СберПрайм, Отелло, Т-Мобайл,
 * Кредитная СберКарта). Раньше такие проекты терялись целиком: цикл шёл только
 * по promocodes, а там пусто. Именно за них платят больше всего (420–2230 ₽ за
 * действие), поэтому для них собираем купон с пустым кодом — карточка с одной
 * кнопкой «Перейти», как у ручных купонов СберПрайма.
 */
function collectPromos(item: Rec): { promo: Rec; group: Rec }[] {
  const out: { promo: Rec; group: Rec }[] = [];
  const groups = Array.isArray(item.groups) ? (item.groups as Rec[]) : [item];
  for (const group of groups) {
    const promos = Array.isArray(group.promocodes)
      ? (group.promocodes as Rec[])
      : [];
    if (promos.length) {
      for (const promo of promos) out.push({ promo, group });
      continue;
    }
    const landing = asRec(
      Array.isArray(group.landing) ? (group.landing as Rec[])[0] : group.landing,
    );
    const links = Array.isArray(group.links_for_subscribers)
      ? (group.links_for_subscribers as Rec[])
      : [];
    if (!str(landing.link) && !str(links[0]?.link)) continue;
    out.push({
      promo: {
        code: "",
        name: str(landing.name) || str(links[0]?.title),
        post_id: landing.post_id,
        repeat_order: true,
        is_universal: true,
      },
      group,
    });
  }
  return out;
}

/**
 * Псевдонимы магазинов Perfluence: адрес страницы и человеческое название.
 *
 * В кабинете проекты названы так, как их завёл рекламодатель («Додо пицца Юг»,
 * «М.Косметик - Новое приложение»). Транслит такого названия даёт и кривой
 * заголовок, и адрес вида /store/dodo-pitstsa-yug. Ключ — id проекта: он не
 * меняется, когда рекламодатель переименовывает кампанию.
 *
 * Адреса совпадают с теми, что уже стоят в статьях, коротких ссылках
 * (next.config.ts) и баннерах, поэтому страницы не разъезжаются.
 */
const STORE_ALIASES: Record<number, { slug: string; name?: string }> = PERFLUENCE_STORE_ALIASES;

export function parsePayload(payloadJson: string): Coupon[] {
  const body: { data?: unknown } = JSON.parse(payloadJson);
  const items = Array.isArray(body.data) ? body.data : [];

  const coupons: Coupon[] = [];
  const seenSlugs = new Set<string>();
  const seenPromoIds = new Set<number>();
  let fallbackPromoId = 0;

  for (const raw of items as unknown[]) {
    const item = asRec(raw);
    const project = asRec(item.project ?? item.shop ?? item);

    const projectId = num(project.id ?? project.project_id);
    // Admitad confirmed 14113 moved to 182750. Never publish an old XML snapshot.
    if (retiredAdmitadXmlProjects.includes(projectId)) continue;
    const alias = STORE_ALIASES[projectId];
    const rawName = str(project.name || project.store_name).trim() || "Магазин";
    const baseSlug = alias?.slug || translit(rawName) || "magazin";
    let slug = baseSlug;
    if (!alias?.slug) {
      let n = 1;
      while (seenSlugs.has(slug)) {
        n += 1;
        slug = `${baseSlug}-${n}`;
      }
      seenSlugs.add(slug);
    }

    const categoryName =
      str(project.category_name || project.category).trim() || "Другое";
    const site = str(project.site || project.url);

    // Категории Perfluence («Подписка на скидки», «Прочее») не совпадают с
    // рубрикатором сайта и плодили разделы из одного магазина. Прогоняем их
    // через общий нормализатор — тот же, что у Admitad и Saleads.
    const norm = normalizeStore(alias?.name || rawName, slug, categoryName);
    const name = alias?.name || norm.name;

    const stable = STABLE_STORES[slug];
    const rawConditions = stripHtml(project.subscribers_condition) || null;
    const hasStalePastYear = Boolean(rawConditions && /\b20(?:1\d|2[0-5])\b/.test(rawConditions));
    const cleanedConditions = rawConditions
      ? rawConditions
          .replace(/Предложение\s+до\s+\d{2}\.\d{2}\.20(?:1\d|2[0-5])\s*г\.?\s*/gi, "")
          .trim() || null
      : null;

    const store: Store = {
      id: projectId,
      name,
      slug,
      logo: proxiedLogo(str(project.logo || project.logo_url)),
      category: norm.category,
      categorySlug: norm.categorySlug,
      about: stripHtml(project.product_info) || null,
      conditions: hasStalePastYear && stable?.conditions ? stable.conditions : cleanedConditions ?? stable?.conditions ?? null,
      site,
      activeBloggers: num(project.activeBloggers ?? project.active_bloggers),
    };

    for (const { promo: p, group } of collectPromos(item)) {
      const links = Array.isArray(group.links_for_subscribers)
        ? (group.links_for_subscribers as Rec[])
        : [];
      const landingArr = Array.isArray(group.landing)
        ? (group.landing as Rec[])
        : [];
      const landing = asRec(landingArr[0] ?? group.landing);

      const primaryLink = str(links[0]?.link);
      const landingLink = str(landing?.link);
      const ordMarker = str(p.ord_marker || landing?.ord_marker);
      const ordText = str(p.ord_custom_text || landing?.ord_custom_text);

      const rawLink = primaryLink || landingLink || site;
      const rawLanding = landingLink || primaryLink || site;

      const affiliate: Affiliate = {
        // Widget URLs may omit ERID even when the same Perfluence payload
        // explicitly supplies the token in ord_marker. Add only that sourced
        // token, never synthesize a value when ord_marker is missing. The
        // publication gate independently checks URL, field and legal text.
        link: normalizeAffiliateLink(rawLink, ordMarker),
        landingLink: normalizeAffiliateLink(rawLanding, ordMarker),
        ordMarker,
        ordText,
        // Preserve exactly what Perfluence supplied, before normalizing the public link.
        sourceLink: rawLink,
      };

      const extraLinks = links
        .slice(1)
        .map((l) => ({ title: str(l.title) || "Ссылка", link: str(l.link) }))
        .filter((l) => l.link);

      let currentStore = store;
      const titleLower = str(links[0]?.title || p.name || p.comment).toLowerCase();
      if (projectId === 2232) {
        if (titleLower.includes("книг")) {
          currentStore = {
            id: 223201,
            name: "Яндекс Книги",
            slug: "yandex-knigi",
            logo: proxiedLogo("https://favicon.yandex.net/favicon/v2/books.yandex.ru?size=120"),
            category: "Онлайн-образование",
            categorySlug: "onlayn-obrazovanie", // canonical slug; "knigi" is only an alias
            about: "Сервис электронных и аудиокниг от Яндекса с каталогом бестселлеров, эксклюзивов и комиксов.",
            conditions: store.conditions,
            site: "https://books.yandex.ru",
            activeBloggers: store.activeBloggers,
          };
        } else if (titleLower.includes("музык")) {
          currentStore = {
            id: 223202,
            name: "Яндекс Музыка",
            slug: "yandex-music",
            logo: proxiedLogo("https://favicon.yandex.net/favicon/v2/music.yandex.ru?size=120"),
            category: "Сервисы и подписки",
            categorySlug: "servisy-i-podpiski",
            about: "Стриминговый сервис музыки и подкастов с персональной волной рекомендаций «Моя волна».",
            conditions: store.conditions,
            site: "https://music.yandex.ru",
            activeBloggers: store.activeBloggers,
          };
        }
      }

      const rawBonus = str(p.name || p.comment).trim();
      let cleanBonus: string | null = rawBonus || null;
      if (cleanBonus) {
        cleanBonus = cleanBonus
          .replace(/\s*\+\s*(?:Шефролл|Чизбургер|ролл|бургер)[^,.]*/gi, "")
          .replace(/,\s*суммируется со всеми акциями/gi, "")
          .replace(/\s+/g, " ")
          .trim();
      }
      if (projectId === 2232) {
        cleanBonus = titleLower.includes("книг")
          ? "45 дней доступа к Яндекс Книгам бесплатно"
          : "45 дней доступа к Яндекс Музыке бесплатно";
      }

      const explicitId = num(p.id);
      const bonusId = num(p.bonus_id);
      const postId = num(p.post_id);
      const basePromoId =
        explicitId ||
        (postId && bonusId ? postId * 100000 + (bonusId % 100000) : 0) ||
        bonusId ||
        postId;
      let promoId = basePromoId;
      while (!promoId || seenPromoIds.has(promoId)) {
        fallbackPromoId += 1;
        promoId = basePromoId ? basePromoId * 100 + fallbackPromoId : fallbackPromoId;
      }
      seenPromoIds.add(promoId);
      fallbackPromoId += 1;
      let customerTypeLabel: string | null = null;
      const combinedText = `${p.name || ""} ${p.comment || ""} ${p.promo_terms || ""} ${p.terms || ""}`.toLowerCase();
      // The widget's repeat_order flag can contradict its own explicit restrictions.
      // A first-order offer must not become usable by returning customers because of that flag.
      const orderNoun = "(?:заказ[а-яё]*|покупк[а-яё]*|бронировани[а-яё]*)";
      const firstOrdinal = "(?:перв(?:ый|ого|ому|ым|ом|ую|ой|ая|ое)|1\\s*[-‑–—]?\\s*(?:й|ый|го|ого|му|ому|м|ом|ю|ую|я|ая|ой)?)";
      const firstOrderMentions = combinedText.matchAll(new RegExp(`(?:^|[^а-яё0-9])${firstOrdinal}\\s+${orderNoun}`, "giu"));
      const explicitFirstOrder = [...firstOrderMentions].some((mention) => {
        const prefix = combinedText.slice(0, mention.index).trimEnd();
        // A purchase-history requirement or exclusion is not first-order eligibility.
        return !/(?:после|кроме|исключая|без)\s*$/iu.test(prefix) &&
          !/не\s+(?:действует|распространяется|применяется|доступ[а-яё]*)[^.!?]{0,40}\s(?:на|для|при)\s*$/iu.test(prefix);
      });
      const mixedOrderTypes = new RegExp(`${firstOrdinal}\\s+(?:(?:и|или)\\s+(?:на\\s+)?(?:все\\s+)?(?:повторн[а-яё]*|последующ[а-яё]*)\\s+${orderNoun}|${orderNoun}\\s+(?:и|или)\\s+(?:на\\s+)?(?:все\\s+)?(?:повторн[а-яё]*|последующ[а-яё]*))`, "iu").test(combinedText);
      const negatedFirstOrder = new RegExp(`не\\s+(?:только\\s+)?(?:на\\s+)?${firstOrdinal}\\s+${orderNoun}`, "iu").test(combinedText);
      // Missing repeat_order is unknown, never proof of a first-order-only offer.
      const hasRepeatOrderFlag = p.repeat_order !== undefined && p.repeat_order !== null && String(p.repeat_order).trim() !== "";
      // PREMIER confirms a subscription-gap condition for this exact offer;
      // repeat_order=false in the widget is not an acquisition-only rule here.
      const isConfirmedPremierOffer =
        projectId === 812 &&
        str(p.code).trim().toLowerCase() === "55fnncd8" &&
        /без\s+активной\s+подписки\s+более\s+30\s+дней/iu.test(combinedText) &&
        !explicitFirstOrder;
      // Two approved Poizon site codes are repeat-only despite repeat_order=false.
      const isConfirmedPoizonRepeatOffer =
        projectId === 4176 &&
        /^(?:enceky55m|encer8xkx)$/iu.test(str(p.code).trim()) &&
        /^скидка\s+8\s*%\s*\([^)]*\)\s+на\s+каждый\s+повторный\s+заказ(?:\s|$)/iu.test(
          str(p.name || p.comment).trim(),
        ) &&
        !explicitFirstOrder;
      // Perfluence confirmed this exact website placement (post 17522207).
      // Its repeat_order=false contradicts both the universal flag and the explicit
      // unlimited-order terms. Bind the exception to the confirmed source and copy;
      // a different placement or changed eligibility must follow the normal rules.
      const sberDevicesAllOrdersTitle = "скидка 10% на каждый заказ сбердевайсов на wildberries";
      const isConfirmedSberDevicesAllOrders =
        projectId === 3716 && num(p.project_id) === 3716 && postId === 17522207 &&
        str(p.code).trim().toUpperCase() === "PFNWB1" &&
        ordMarker === "2Ranykdr56C" &&
        affiliate.link === "https://sberdevaysy1.prfl.me/sites/tv7vmk?erid=2Ranykdr56C" &&
        bool(p.is_universal) && !explicitFirstOrder &&
        stripHtml(p.name).toLowerCase() === sberDevicesAllOrdersTitle &&
        stripHtml(p.comment).toLowerCase() === sberDevicesAllOrdersTitle &&
        stripHtml(p.promo_terms || p.terms).toLowerCase() ===
          "скидка суммируется с акциями; действует на тв, боксы и умный дом; действует на любое количество заказов.";
      const isConfirmedNetologyAll = projectId === 4247 && /^65NETOHUFFLE$/i.test(str(p.code).trim()) && /для всех пользователей/iu.test(combinedText);
      // For these website offers the explicit terms override coarse widget flags.
      const globusCode = projectId === 1123 ? str(p.code).trim().toLowerCase() : "";
      const globusFirstTwo = globusCode === "p30f8kc" && /первые\s+(?:2|два)\s+заказ/iu.test(combinedText);
      const globusYaroslavl = globusCode === "p32fc6s" && /в\s+Ярославле/iu.test(combinedText);
      if (globusFirstTwo) {
        customerTypeLabel = "Первые 2 заказа (первый и первый повторный)";
      } else if ((globusCode === "p29f8zk" || globusCode === "p31fr6l") && /первый\s+или\s+один\s+повторный/iu.test(combinedText)) {
        customerTypeLabel = "Первый или один повторный заказ";
      } else if (globusYaroslavl && /один\s+любой\s+заказ/iu.test(combinedText)) {
        customerTypeLabel = "Один заказ, для всех пользователей";
      } else if (isConfirmedNetologyAll || isConfirmedSberDevicesAllOrders) {
        customerTypeLabel = "Для всех пользователей";
      } else if (isConfirmedPoizonRepeatOffer) {
        customerTypeLabel = "На повторный заказ";
      } else if (isConfirmedPremierOffer) {
        customerTypeLabel = "Без активной подписки более 30 дней";
      } else if (
        combinedText.includes("не пользовался") ||
        combinedText.includes("не заказывал") ||
        combinedText.includes("более года") ||
        combinedText.includes("больше года")
      ) {
        customerTypeLabel = "Не заказывали >1 года";
      } else if (combinedText.includes("обедомани")) {
        customerTypeLabel = "Обедомания (12–16ч)";
      } else if (mixedOrderTypes) {
        customerTypeLabel = "Первый и повторный заказ";
      } else if (explicitFirstOrder && !negatedFirstOrder) {
        customerTypeLabel = "1-й заказ";
      } else if (hasRepeatOrderFlag && !bool(p.repeat_order)) {
        customerTypeLabel = "1-й заказ";
      } else if (hasRepeatOrderFlag) {
        customerTypeLabel = "Повторный заказ возможен";
      }

      // Контекст оффера: если рекламодатель называет код в условиях или
      // комментарии, это настоящий код, а не заглушка сети.
      const codeContext = `${p.name || ""} ${p.comment || ""} ${p.promo_terms || ""} ${p.terms || ""}`;
      const rawCode = str(p.code).trim();

      const promocode: Promocode = {
        id: promoId,
        code: isRealPromoCode(rawCode, codeContext) ? rawCode : "",
        bonusName: cleanBonus,
        terms: stripHtml(p.promo_terms || p.terms) || null,
        expires: isoDate(p.date || p.expires),
        isHit: bool(p.is_hit),
        isUniversal: !isConfirmedPoizonRepeatOffer && !isConfirmedPremierOffer && customerTypeLabel !== "1-й заказ" && bool(p.is_universal),
        isFirstOrderOnly: customerTypeLabel === "1-й заказ",
        customerTypeLabel,
        region: globusYaroslavl ? "Ярославль" : regionStr(p.region_promo ?? p.region),
        isBarcode: bool(p.is_barcode),
        barcodeImage: str(p.image || p.barcode_image) || null,
        group: str(p.group) || null,
      };
      coupons.push({
        id: promocode.id,
        promocode,
        store: currentStore,
        affiliate,
        extraLinks,
      });
    }
  }

  return coupons;
}

/* ---------- кэш со stale-while-revalidate ---------- */

let cache: Coupon[] | null = null;
let cacheFailed = false;
let cacheFilledAt = 0;
const SOURCE_MEMORY_TTL_MS = 15 * 60 * 1000;

function topLevelCount(payload: string): number {
  try {
    const body = JSON.parse(payload) as { data?: unknown };
    return Array.isArray(body.data) ? body.data.length : 0;
  } catch {
    return -1; // невалидный JSON
  }
}

async function devMockFallback(reason: string): Promise<Coupon[]> {
  // Защита от публикации DEV-моков в production и на Vercel
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
    console.error(`[perfluence] КРИТИЧЕСКАЯ ОШИБКА: ${reason} в production/VERCEL! Публикация DEV-моков категорически заблокирована.`);
    if (bundledFeed && typeof bundledFeed === "object" && "data" in bundledFeed) {
      try {
        const bundledCoupons = parsePayload(JSON.stringify(bundledFeed));
        if (bundledCoupons.length > 0) {
          console.log(`[perfluence] безопасно восстановлено из локального фида: ${bundledCoupons.length} купонов`);
          return bundledCoupons;
        }
      } catch {}
    }
    return [];
  }
  if (isPerfluenceConfigured()) return [];
  console.warn(`[perfluence] ${reason} — отдаю DEV-мок (только в local dev)`);
  return (await import("@/lib/mockCoupons")).DEV_MOCK_COUPONS;
}

let pendingPromise: Promise<Coupon[]> | null = null;
/** Время последней неудачи: пока не прошла пауза, в API повторно не ходим. */
let failedAt = 0;
const FETCH_TIMEOUT_MS = 15_000;
const RETRY_AFTER_MS = 10 * 60 * 1000;

/**
 * Запасной источник на время сборки. Vercel собирает сайт в США, а API
 * Perfluence оттуда временами не отвечает (Connect Timeout). Без запасного
 * источника каждая из ~600 страниц ждала таймаута, упиралась в лимит 60 с на
 * страницу, и деплой падал целиком. Работающий прод отдаёт последние успешно
 * полученные купоны — их и берём.
 */
async function fetchSnapshot(): Promise<Coupon[]> {
  if (!process.env.VERCEL) return [];
  try {
    const { SITE_URL } = await import("@/lib/site");
    const res = await fetch(`${SITE_URL}/api/perfluence-snapshot`, {
      // no-store сделал бы статические страницы динамическими — ошибка сборки.
      next: { revalidate: false },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const coupons = (await res.json()) as unknown;
    if (!Array.isArray(coupons)) return [];
    console.log(`[perfluence] снимок с прода: ${coupons.length}`);
    return coupons as Coupon[];
  } catch (e) {
    console.error("[perfluence] снимок с прода недоступен:", (e as Error).message);
    return [];
  }
}


// Keep unreviewed SberHealth placements visible in diagnostics, not public catalog
// or snapshot. The reviewed January SITE post has two widget codes sharing one
// post/bonus ID; only exact curated rows with safe terms may publish.
function isQuarantinedSberHealthPlacement(c: Coupon): boolean {
  const code = c.promocode.code.trim().toUpperCase();
  const januaryPost = c.store.id === 2332 && (
    c.id === 1767257517951 || c.affiliate.ordMarker === "2RanykUvAsN" ||
    code === "SH405EC542" || code === "SH40AD3338");
  return (januaryPost && !exactDec30WebsiteOffer(c)) || isQuarantinedDentalSitePlacement(c) || (c.store.slug === "sberzdorovie" &&
    code === "SH500PERF-SALE434" && !exactDec26Offer(c));
}

/**
 * One publication approval policy shared by the merged site catalog and
 * the Perfluence public snapshot. Diagnostic /api/perfluence-audit does NOT
 * apply it, so blocked records remain available for health monitoring.
 */
export function isApprovedPublicCouponPlacement(c: Coupon): boolean {
  if (isPastReviewedSberPregnancyTracking(c) || isQuarantinedSberHealthPlacement(c) || isQuarantinedCatalogCoupon(c)) return false;
  if (!isWebsiteChannelAllowed(c)) return false;
  if (Date.now() >= DEC26_REVIEW_START && c.store.slug === "sberzdorovie" && c.promocode.code.toUpperCase() === "PERPREGA309361" &&
      (c.id === 2026122209 || c.affiliate.ordMarker === "2Ranym67gwE" || c.affiliate.link.startsWith("https://sberanalizy.prfl.me/sites/n15pye?"))) {
    // The audited fixture and historical publications stay quarantined. Only
    // the exact re-reviewed public Dec22 row passes, through its tracking end.
    const r = getReviewedDec22SitePlacements().find(x => x.id === 2026122209 && x.promocode.code === "PERPREGA309361");
    return !!r && c.id === r.id && c.store.id === r.store.id &&
      JSON.stringify(c.promocode) === JSON.stringify(r.promocode) && c.affiliate.link === r.affiliate.link &&
      c.affiliate.landingLink === r.affiliate.landingLink && c.affiliate.ordMarker === r.affiliate.ordMarker &&
      c.affiliate.ordText === r.affiliate.ordText && !c.extraLinks.length;
  }
  if (supersededByDec30WebsiteOffer(c)) return exactDec30WebsiteOffer(c);
  if (supersededBySamokatDec28(c)) return exactSamokatDec28Offer(c);
  if (supersededByDec26Offer(c)) return exactDec26Offer(c);
  if (supersededByPublishedRecovery(c)) return isReviewedPublishedRecovery(c);
  if (supersededByDec25SitePlacement(c)) return isReviewedDec25SitePlacement(c);
  if (supersededByDec24Attribution(c)) return isReviewedDec24Attribution(c);
  if (!isApprovedOct24Repost(c)) return false;
  if (!isApprovedOct26WebsitePlacement(c)) return false;
  if (!isApprovedOct28PublisherPlacement(c)) return false;
  // The publisher dashboard confirms only the Perfluence placement here.
  // Five earlier Admitad rows appeared with the empty headline "по промокоду",
  // no specified expiry and a misleading price-as-discount "−1 ₽". Quarantine
  // exactly these low-information records until their benefit and eligibility
  // are checked, without deleting partner links or touching the database.
  if (c.store.slug === "yandex-plus" && c.promocode.group === "admitad" &&
      new Set(["3CL7UZV8DB", "JJVKYHYSX5", "PC2F8F2ALL", "P2U2VHZDD6", "SKG7PFYYMN"])
        .has(c.promocode.code.trim().toUpperCase())) return false;

  const currentMagnitCodes = new Set(["25GFC1TL4", "SGPFB7JJGY", "SGPF1VUSP76", "ДОЖДЬ", "НОЯБРЬ"]);

    // Site-specific Perfluence links renewed 23 October 2026.
    // Reject stale widget links / ERIDs and any unconfirmed codes for these projects.
    if (c.store.slug === "yandeks-tsvety") {
      const flowerCode = c.promocode.code.trim().toUpperCase();
      if (flowerCode === "KNF233" || flowerCode === "QX7GZZ") {
        if (
          c.affiliate.link === "https://yaflowers.prfl.me/sites/ox7xzx?erid=2RanykHzKAk" &&
          c.affiliate.ordMarker === "2RanykHzKAk" &&
          c.affiliate.ordText.includes("ИНН 9705114405")
        ) {
          return true;
        }
      }
      if (flowerCode === "OXH702") {
        return c.affiliate.link === "https://yaflowers.prfl.me/sites/x09eol?erid=2RanyoMvJ99" &&
          c.affiliate.ordMarker === "2RanyoMvJ99" &&
          c.affiliate.ordText.includes("erid: 2RanyoMvJ99");
      }
      if (flowerCode === "QX7GZZ") {
        const isNov24 = c.affiliate.link === "https://yaflowers.prfl.me/sites/y861bu?erid=2RanyoD6vyS" &&
          c.affiliate.ordMarker === "2RanyoD6vyS";
        const isNov02 = c.affiliate.link === "https://yaflowers.prfl.me/sites/ur289i?erid=2RanykWBevG" &&
          c.affiliate.ordMarker === "2RanykWBevG";
        const isOct23 = c.affiliate.link === "https://yaflowers.prfl.me/sites/oluvpa?erid=2RanymRX1bZ" &&
          c.affiliate.ordMarker === "2RanymRX1bZ";
        return (isNov24 || isNov02 || isOct23) && c.affiliate.ordText.includes("ИНН 9705114405");
      }
      if (flowerCode === "MDK403") {
        return c.affiliate.link === "https://yaflowers.prfl.me/sites/koqnjw?erid=2RanykhkmUY" &&
          c.affiliate.ordMarker === "2RanykhkmUY" &&
          c.affiliate.ordText.includes("ИНН 9705114405");
      }
      return false;
    }
    if (c.store.slug === "yandex-eda") {
      return ["PAF250", "LMJ210"].includes(c.promocode.code.trim().toUpperCase()) &&
        c.affiliate.link === "https://edayandex.prfl.me/sites/tndr3w?erid=2RanymUUzAF" &&
        c.affiliate.ordMarker === "2RanymUUzAF" &&
        c.affiliate.ordText.includes("ИНН 9705114405");
    }
    // Approved Gold Apple placement (TG smart_zakupka or Pampadu official offer).
    // Для отклонённых на сайте проектов разрешаем актуальный ТГ-виджет с валидным ERID,
    // сохраняя отсев поддельных кодов (BOGUS) и чужих доменов.
    if (c.store.slug === "zolotoe-yabloko") {
      if (c.promocode.group === "pampadu") return true;
      const code = c.promocode.code.trim().toUpperCase();
      if (!code || code === "BOGUS") return false;
      const isDec15 = code === "PERF" &&
        c.affiliate.link === "https://gldppl.prfl.me/smart_zakupka/bde117?erid=2RanykZL6TN" &&
        c.affiliate.ordMarker === "2RanykZL6TN" &&
        c.affiliate.ordText.includes("erid: 2RanykZL6TN");
      const isOct21 = ["МИНУС", "ПРАЗДНИК", "PERF", "ПЯТНИЦА"].includes(code) &&
        c.affiliate.link === "https://gldppl.prfl.me/smart_zakupka/lr8e4c?erid=2Ranyo8yEMy" &&
        c.affiliate.ordMarker === "2Ranyo8yEMy" &&
        c.affiliate.ordText.includes("erid: 2Ranyo8yEMy");
      const isLiveTgPlacement = isPublicPerfluenceWidgetCoupon(c) &&
        c.affiliate.link.startsWith("https://gldppl.prfl.me/smart_zakupka/") &&
        Boolean(c.affiliate.ordMarker) &&
        c.affiliate.ordText.includes(`erid: ${c.affiliate.ordMarker}`);
      return isDec15 || isOct21 || isLiveTgPlacement;
    }

    // Fail closed: old Perfluence widgets may contain still-working codes but
    // attribute their clicks to the old PromoFact placement and outdated ERID.
    if (c.store.slug === "magnit-dostavka") {
      const magnitCode = c.promocode.code.trim().toUpperCase();
      // Allow December 4 Magnit site placement (Project 4643, Post 17536328)
      if (c.affiliate.ordMarker === "2RanyoK7bkp") {
        return (magnitCode === "DSMM10LW33" || magnitCode === "PLMGT8HZD") &&
          c.affiliate.link === "https://mgnt2.prfl.me/sites/aw2t78?erid=2RanyoK7bkp" &&
          c.affiliate.ordText.includes('АО "Тандер"') &&
          c.affiliate.ordText.includes("erid: 2RanyoK7bkp");
      }
      // Allow November 24 renewed placement (Post 17490057)
      if (c.affiliate.ordMarker === "2RanyoLWsPA") {
        return (magnitCode === "25GFC1TL4" || magnitCode === "SGPF1VUSP76") &&
          c.affiliate.link === "https://mgntgm.prfl.me/sites/v3d0y2?erid=2RanyoLWsPA" &&
          c.affiliate.ordText.includes('АО "Тандер"') &&
          c.affiliate.ordText.includes("erid: 2RanyoLWsPA");
      }
      // Allow November 18 renewed placement
      if (c.affiliate.ordMarker === "2Ranymbp5zL") {
        return (magnitCode === "25GFC1TL4" || magnitCode === "SGPF1VUSP76") &&
          c.affiliate.link === "https://mgntgm.prfl.me/sites/q0vtt9?erid=2Ranymbp5zL" &&
          c.affiliate.ordText.includes('АО "Тандер"') &&
          c.affiliate.ordText.includes("erid: 2Ranymbp5zL");
      }
      // Allow November 1 renewed placement
      if (c.affiliate.ordMarker === "2RanynM1J8j") {
        return (magnitCode === "25GFC1TL4" || magnitCode === "ДОЖДЬ" || magnitCode === "НОЯБРЬ") &&
          c.affiliate.link === "https://mgntgm.prfl.me/sites/76bbj5?erid=2RanynM1J8j" &&
          c.affiliate.ordText.includes('АО "Тандер"') &&
          c.affiliate.ordText.includes("erid: 2RanynM1J8j");
      }
      if (magnitCode === "PFAD7EACMD") {
        return c.affiliate.link === "https://mgntgm.prfl.me/sites/833avo?erid=2RanyoHULJ7" &&
          c.affiliate.landingLink === "https://mgntgm.prfl.me/sites/833avo?erid=2RanyoHULJ7" &&
          c.affiliate.ordMarker === "2RanyoHULJ7" &&
          c.affiliate.ordText.includes('АО "Тандер"') &&
          c.affiliate.ordText.includes("ИНН 2310031475") &&
          c.affiliate.ordText.includes("erid: 2RanyoHULJ7");
      }
      return currentMagnitCodes.has(magnitCode) &&
        c.affiliate.link === "https://mgntgm.prfl.me/sites/b2dnbt?erid=2Ranykq7AeF" &&
        c.affiliate.landingLink === "https://mgntgm.prfl.me/sites/b2dnbt?erid=2Ranykq7AeF" &&
        c.affiliate.ordMarker === "2Ranykq7AeF" &&
        c.affiliate.ordText.includes('АО "Тандер"') &&
        c.affiliate.ordText.includes("ИНН 2310031475") &&
        c.affiliate.ordText.includes("erid: 2Ranykq7AeF");
    }
    // New site-specific Tanuki publication supersedes the stale widget URL and
    // historical ERID. Deny unknown/historical codes until reviewed.
    if (c.store.slug === "yandeks-afisha") {
      const code = c.promocode.code.trim().toUpperCase();
      const isNov24 = ["KYWB8048", "GPSJ9957", "BWWE9549", "GSPC5034"].includes(code) &&
        c.affiliate.link === "https://yaafisha.prfl.me/sites/gntmut?erid=2Ranynym3SL" &&
        c.affiliate.ordMarker === "2Ranynym3SL" &&
        c.affiliate.ordText.includes("7736207543");
      const isNov18 = ["KYWB8048", "GPSJ9957", "BWWE9549", "GSPC5034"].includes(code) &&
        c.affiliate.link === "https://yaafisha.prfl.me/sites/urcykp?erid=2RanynSbxDJ" &&
        c.affiliate.ordMarker === "2RanynSbxDJ" &&
        c.affiliate.ordText.includes("7736207543");
      return isNov24 || isNov18;
    }
    if (c.store.slug === "tanukifamily") {
      const marker = c.affiliate.ordMarker?.trim();
      const hasValidSitePlacement =
        !!marker &&
        c.affiliate.link.startsWith("https://tanukifamily.prfl.me/sites/") &&
        c.affiliate.link.includes(`erid=${marker}`) &&
        c.affiliate.ordText.includes(`erid: ${marker}`);
      return hasValidSitePlacement;
    }
    // Perfluence's old widget contains conflicting codes, expiry dates, URL
    // and ERID. Only explicitly approved project website placement survives.
    if (c.store.slug === "perekrestok-dostavka") {
      const marker = c.affiliate.ordMarker?.trim();
      const hasValidSitePlacement =
        !!marker &&
        c.affiliate.link.startsWith("https://perekrestok.prfl.me/sites/") &&
        c.affiliate.link.includes(`erid=${marker}`) &&
        c.affiliate.ordText.includes(`erid: ${marker}`);
      return hasValidSitePlacement;
    }
    // Alcohol advertiser: a missing ERID is NOT an integration error and
    // cannot be "fixed" by inventing a marker. Russia's advertising law,
    // art. 21(2)(8), prohibits online alcohol advertising. A third-party
    // affiliate coupon placement is not the retailer's informational catalog.
    // Keep diagnostic data accessible, but fail closed for every public
    // promotional surface regardless of ERID until legal clearance.
    if (c.store.slug === "winlab") return false;
    if (WIDGET_BLOCKED_STORES.has(c.store.slug)) return false;
    // Only the newly approved affiliate URL/ERID can revive the previously
    // suppressed 2,500 RUB code. An outdated Perfluence snapshot remains blocked.
    // MTS Music co-promotion is prohibited elsewhere in publisherPlacementRules.
    if (c.store.slug === "yandeks-puteshestviya") {
      const code = c.promocode.code.trim().toUpperCase();
      if (["OPPAPA20", "PF-OPPAPAIO-BCCG96"].includes(code)) {
        return c.affiliate.link === "https://yatravel.prfl.me/sites/unfato?erid=2RanynuK5bJ" &&
          c.affiliate.ordMarker === "2RanynuK5bJ" &&
          c.affiliate.ordText.includes("erid: 2RanynuK5bJ");
      }
      // This guard originally covered Perfluence alone but also ran over the
      // fully merged Admitad catalog, hiding legitimately published offers.
      // Explicitly allow only these two currently approved Admitad placements;
      // keep Perfluence's website-specific ERID restrictions unchanged.
      if (c.promocode.group === "admitad") {
        const approvedAdmitadLinks: Record<string, string> = {
          "ADM-ALL-2027": "https://uknty.com/g/nevqu0gdl5c7dde8999c6b3b8b6079/?i=3&erid=2bL9aMPo2e49hMef4rrUYJtCP6",
          "ADM-PREMIUMPRO2O27": "https://uknty.com/g/42hf24sehic7dde8999c6b3b8b6079/?i=3&erid=2bL9aMPo2e49hMef4rrUYJtCP8",
        };
        const link = approvedAdmitadLinks[code];
        return !!link &&
          c.affiliate.link === link &&
          c.affiliate.ordMarker === new URL(link).searchParams.get("erid") &&
          c.affiliate.ordText.includes(c.affiliate.ordMarker);
      }
      if (code === "PF-PREMIUMPRO2O27-DIUH3") {
        return c.affiliate.link === "https://yandextravel.prfl.me/sites/ezrjip?erid=2RanynDFjCG" &&
          c.affiliate.ordMarker === "2RanynDFjCG" &&
          c.affiliate.ordText.includes("erid: 2RanynDFjCG");
      }
      if (code === "PF-ALL2O27-CP3PS") {
        return c.affiliate.link === "https://travelyandex.prfl.me/sites/e0ty6u?erid=2Ranyn4MoWC" &&
          c.affiliate.ordMarker === "2Ranyn4MoWC" &&
          c.affiliate.ordText.includes("erid: 2Ranyn4MoWC");
      }
      if (code === "SHARJAH26") {
        const isNov18 = c.affiliate.link === "https://travelyandex.prfl.me/sites/e0ty6u?erid=2Ranyn4MoWC" &&
          c.affiliate.ordMarker === "2Ranyn4MoWC" &&
          c.affiliate.ordText.includes("erid: 2Ranyn4MoWC");
        const isOct = c.affiliate.link === "https://travelyandex.prfl.me/sites/k9msuz?erid=2RanykJ47QF" &&
          c.affiliate.ordMarker === "2RanykJ47QF";
        return isNov18 || isOct;
      }
      if (code === "PF-PREMIUMPRO-B66N2") {
        return c.affiliate.link === "https://yandextravel.prfl.me/sites/t21yi1?erid=2RanynSc5X1" &&
          c.affiliate.ordMarker === "2RanynSc5X1" &&
          c.affiliate.ordText.includes("erid: 2RanynSc5X1");
      }
      return ["PF-ALLIOOO-EGGTH", "BOLSHE"].includes(code);
    }
    // Ivi rotated the 35-day code and approved placement on 15 Oct 2026.
    // Never show legacy FILM35 or an outdated tracking/ERID URL alongside the current offer.
    if (c.store.slug === "ivi") {
      return c.promocode.code.trim().toLowerCase() === "begrnta7swiz";
    }
    return true;

}

/**
 * Hard bans that apply even to verified widget offers: alcohol advertising is
 * prohibited online (WinLab, AmWine, AST), and Flor2u's promofact.ru placement is under review.
 */
const WIDGET_BLOCKED_STORES = new Set(["winlab", "flor2u", "flor2u-ru", "amwine-ru", "ast-wine"]);

export function isPublishableWidgetOffer(c: Coupon): boolean {
  if (supersededByDec30WebsiteOffer(c) && !exactDec30WebsiteOffer(c)) return false;
  if (isPastReviewedSberPregnancyTracking(c) || isQuarantinedSberHealthPlacement(c) || isQuarantinedCatalogCoupon(c)) return false;
  if (!isWebsiteChannelAllowed(c)) return false;
  if (c.store.slug === "premier" && !c.affiliate.link.includes("/sites/")) {
    return false;
  }
  return !isPausedWebsitePerfluenceOffer(c) &&
    (isPublicPerfluenceWidgetCoupon(c) || isVerifiedExternalFeedCoupon(c)) &&
    !WIDGET_BLOCKED_STORES.has(c.store.slug) &&
    // Medical offers remain blocked unless the advertiser supplies the mandatory warning.
    meetsMandatoryDisclaimers(c);
}

/** Raw, read-only diagnostics: never consume this result for publication. */
export async function getPerfluenceAuditCoupons(): Promise<Coupon[]> {
  // Keep invalid and expired feed entries visible to daily health checks.
  return withoutPausedPublisherOffers(await fetchData()).filter(isApprovedOct16PublisherOffer).filter(isApprovedOct18WebsitePlacement);
}

/**
 * Одобренные сайт-размещения promofact.ru (accountId 3074542), для которых виджет
 * Perfluence временно отдаёт /smart_zakupka/ после свежего ТГ-поста.
 * Подставляются только при отсутствии /sites/ в ссылке и в пределах срока атрибуции.
 */
const APPROVED_SITE_PLACEMENT_OVERRIDES: Readonly<Record<string, {
  link: string;
  ordMarker: string;
  validUntil: string;
}>> = {
  "yandex-eda": {
    link: "https://edayandex.prfl.me/sites/pn5olo?erid=2RanymHjTbS",
    ordMarker: "2RanymHjTbS",
    validUntil: "2027-01-01T23:59:59+03:00",
  },
  "tanukifamily": {
    link: "https://tanukifamily.prfl.me/sites/uh93jf?erid=2RanymcFHsJ",
    ordMarker: "2RanymcFHsJ",
    validUntil: "2027-01-01T23:59:59+03:00",
  },
  "fmart": {
    link: "https://fmart-flowers.prfl.me/sites/rdq0vz?erid=2RanynYbHT2",
    ordMarker: "2RanynYbHT2",
    validUntil: "2027-01-03T23:59:59+03:00",
  },
  "yandeks-apteki": {
    link: "https://yaapteki.prfl.me/sites/awg6qy?erid=2Ranym3T9SC",
    ordMarker: "2Ranym3T9SC",
    validUntil: "2026-12-29T23:59:59+03:00",
  },
};

function applyApprovedSitePlacementFallback(coupon: Coupon): Coupon {
  const override = APPROVED_SITE_PLACEMENT_OVERRIDES[coupon.store.slug];
  if (!override) return coupon;
  const link = `${coupon.affiliate.link || ""} ${coupon.affiliate.landingLink || ""}`;
  if (!/\/smart_zakupka\//i.test(link)) return coupon;
  const validUntilMs = Date.parse(override.validUntil);
  if (!Number.isFinite(validUntilMs) || Date.now() > validUntilMs) return coupon;
  const oldErid = coupon.affiliate.ordMarker;
  const nextOrdText = oldErid && coupon.affiliate.ordText.includes(oldErid)
    ? coupon.affiliate.ordText.replaceAll(oldErid, override.ordMarker)
    : coupon.affiliate.ordText;
  return {
    ...coupon,
    affiliate: {
      ...coupon.affiliate,
      link: override.link,
      landingLink: override.link,
      ordMarker: override.ordMarker,
      ordText: nextOrdText,
    },
  };
}

/** Strip source-only URLs before returning publishable coupons to site components. */
function withoutPerfluenceAuditMetadata(coupon: Coupon): Coupon {
  if (!coupon.affiliate.sourceLink) return coupon;
  const affiliate = { ...coupon.affiliate };
  delete affiliate.sourceLink;
  return { ...coupon, affiliate };
}

// Hide only the unapproved VkusVill flash code on the website. Raw diagnostics stay intact.
function isPublicWebsiteVkusVillOffer(coupon: Coupon): boolean {
  return !(coupon.store.id === 1341 &&
    coupon.promocode.code.trim().toUpperCase() === "40V97ATT" &&
    isPerfluencePartnerLink(coupon.affiliate.link));
}

/** Public fallback snapshot: active verified widget offers plus exact,
 * independently audited website placements that replace their stale widget
 * counterparts. Raw source diagnostics remain getPerfluenceAuditCoupons(). */
export async function getPerfluenceCoupons(): Promise<Coupon[]> {
  const raw = await getPerfluenceAuditCoupons();
  const isPregnancyRow = (c: Coupon) => c.store.slug === "sberzdorovie" && c.promocode.code.toUpperCase() === "PERPREGA309361" &&
    c.affiliate.link === "https://sberanalizy.prfl.me/sites/n15pye?erid=2Ranym67gwE";
  const pregnancy = Date.now() >= DEC26_REVIEW_START ? getReviewedDec22SitePlacements().filter(isPregnancyRow) : [];
  const reviewed = [...reviewedDec30WebsiteOffers(), ...[...reviewedSamokatDec28Offers(), ...dec26SiteOffers(), ...getReviewedPublishedRecovery(raw), ...getReviewedDec25SitePlacements(), ...getReviewedDec24Attribution()].filter(c => !supersededByDec30WebsiteOffer(c))].map(c => applyDec30WebsiteMetadata(c)).filter(isPublishableWidgetOffer).filter(isApprovedPublicCouponPlacement);
  const existing = raw
    .filter(c => !(Date.now() >= DEC26_REVIEW_START && isPregnancyRow(c)))
    .filter(coupon => !supersededByDec30WebsiteOffer(coupon))
    .filter(coupon => !supersededBySamokatDec28(coupon))
    .filter(coupon => !supersededByDec26Offer(coupon))
    .filter(coupon => !supersededByPublishedRecovery(coupon))
    .filter(coupon => !supersededByDec25SitePlacement(coupon))
    .filter(coupon => !supersededByDec24Attribution(coupon))
    .filter((coupon) => !isDec19ShortSiteCoupon(coupon))
    .filter(isPublicWebsiteVkusVillOffer)
    .map(withPoizonSelectionTerms)
    .flatMap(coupon => reviewedDec23WebsiteCoupon(coupon))
    .map(coupon => applyDec30WebsiteMetadata(coupon))
    .filter((coupon) => isCouponActive(coupon.promocode.expires))
    .filter(isPublicPerfluenceWidgetCoupon)
    .filter(isApprovedPublicCouponPlacement)
    .map(applyReviewedCatalogMetadata)
    .filter((coupon) => !isPausedWebsitePerfluenceOffer(coupon))
    .map(withoutPerfluenceAuditMetadata);
  // These exact Dec22 curated rows already pass the same campaign checks as the merged catalog.
  return [...pregnancy.filter(isPublishableWidgetOffer).filter(isApprovedPublicCouponPlacement), ...reviewed, ...existing];
}

function parseBundledExternalCoupons(): Coupon[] {
  if (!bundledFeed || typeof bundledFeed !== "object" || !("data" in bundledFeed)) return [];
  try {
    return parsePayload(JSON.stringify(bundledFeed)).filter(
      (c) => c.store.id >= 7_000_000 && !isPerfluencePartnerLink(c.affiliate.link),
    );
  } catch (err) {
    console.warn("[perfluence] external supplemental catalog parse failed:", err);
    return [];
  }
}

function mergeWithBundledExternalCoupons(widgetCoupons: Coupon[]): Coupon[] {
  const externalCoupons = parseBundledExternalCoupons();
  if (externalCoupons.length === 0) return widgetCoupons;
  const widgetStoreIds = new Set(widgetCoupons.map((c) => c.store.id));
  return [
    ...widgetCoupons,
    ...externalCoupons.filter((c) => !widgetStoreIds.has(c.store.id)),
  ];
}

async function fetchData(): Promise<Coupon[]> {
  if (cache && !cacheFailed && Date.now() - cacheFilledAt < SOURCE_MEMORY_TTL_MS) return cache;
  if (pendingPromise) return pendingPromise;
  // Недавно упали: не заставляем каждую страницу ждать таймаута заново.
  if (failedAt && Date.now() - failedAt < RETRY_AFTER_MS) return cache ?? [];

  pendingPromise = (async () => {
    // VPS only: an authenticated background refresh publishes a complete
    // validated runtime snapshot atomically. No visitor request fetches the
    // remote widget. Vercel and build workers retain the bundled fallback.
    if (process.env.NODE_ENV === "production" && !process.env.VERCEL &&
        process.env.E2E_FIXTURES !== "true") {
      const live = readLiveWidgetSnapshot();
      if (live) {
        try {
          const savedCoupons = parsePayload(live.payload);
          if (savedCoupons.length > 0) {
            cache = mergeWithBundledExternalCoupons(savedCoupons);
            cacheFilledAt = Date.now();
            cacheFailed = false;
            return cache;
          }
        } catch {
          console.warn("[perfluence] runtime snapshot unusable; using bundled fallback");
        }
      }
    }

    // Public production pages never wait for the remote widget. Keep the
    // versioned audited feed as a bootstrap and outage fallback. Editorial
    // partner placements still merge from the current server bundle.
    if (process.env.NODE_ENV === "production" &&
        bundledFeed && typeof bundledFeed === "object" && "data" in bundledFeed) {
      try {
        const savedCoupons = parsePayload(JSON.stringify(bundledFeed));
        if (savedCoupons.length > 0) {
          cache = savedCoupons;
          cacheFilledAt = Date.now();
          cacheFailed = false;
          return cache;
        }
      } catch (error) {
        console.error("[perfluence] bundled feed parse failed; trying live source:", error);
      }
    }
    if (!isPerfluenceConfigured()) {
      // Если URL API не задан (в CI или offline), приоритетно используем локальный сохранённый фид
      if (bundledFeed && typeof bundledFeed === "object" && "data" in bundledFeed) {
        try {
          const bundledCoupons = parsePayload(JSON.stringify(bundledFeed));
          if (bundledCoupons.length > 0) {
            console.log(`[perfluence] WIDGET_URL не задан, использован локальный фид: ${bundledCoupons.length} купонов`);
            cache = bundledCoupons;
            cacheFilledAt = Date.now();
            return cache;
          }
        } catch (err) {
          console.error("[perfluence] ошибка парсинга локального фида:", err);
        }
      }
      return devMockFallback("PERFLUENCE_WIDGET_URL не задан");
    }

    try {
      const res = await fetch(WIDGET_URL, {
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      const text = await res.text();
      if (!res.ok)
        throw new Error(`Perfluence widget-json: ${res.status} ${res.statusText}`);

      const top = topLevelCount(text);
      const coupons = parsePayload(text);

      console.log(
        "[perfluence] status:",
        res.status,
        "| верхний уровень элементов:",
        top,
        "| купонов после трансформации:",
        coupons.length,
      );

      if (top > 0 && coupons.length === 0) {
        return devMockFallback("элементы есть, но трансформация дала 0");
      }

      if (coupons.length === 0)
        return devMockFallback("API вернул пустой список купонов");

      cache = mergeWithBundledExternalCoupons(coupons);
      cacheFilledAt = Date.now();
      cacheFailed = false;
      console.log(`[perfluence] реальные данные: ${cache.length}`);
      return cache;
    } catch (e) {
      console.error("[perfluence] fetch failed, отдаём кэш:", e);
      cacheFailed = true;
      failedAt = Date.now();
      if (cache && cache.length > 0) return cache;

      // 1. Локальный бандл фида (гарантирует наличие офферов вроде Иви на Vercel US)
      if (bundledFeed && typeof bundledFeed === "object" && "data" in bundledFeed) {
        try {
          const bundledCoupons = parsePayload(JSON.stringify(bundledFeed));
          if (bundledCoupons.length > 0) {
            console.log(`[perfluence] использован бандленный фид: ${bundledCoupons.length} купонов`);
            cache = bundledCoupons;
            cacheFilledAt = Date.now();
            return cache;
          }
        } catch (parseErr) {
          console.error("[perfluence] ошибка парсинга бандленного фида:", parseErr);
        }
      }

      // 2. Сетевой снимок с прода (если бандла нет)
      const snapshot = await fetchSnapshot();
      if (snapshot.length > 0) {
        cache = snapshot;
        cacheFilledAt = Date.now();
        return cache;
      }
      return devMockFallback("запрос упал: " + (e as Error).message);
    }
  })().finally(() => {
    // Includes synchronous returns from a local snapshot or bundled fallback.
    // Leaving a resolved pendingPromise here would pin the previous catalog
    // forever even after its data cache and ISR paths were invalidated.
    pendingPromise = null;
  });

  return pendingPromise;
}

function isActive(c: Coupon): boolean {
  return isCouponActive(c.promocode.expires);
}

const PRIORITY_STORES = [
  "pyaterochka",
  "otello",
  "kinopoisk",
  "ivi",
  "start-ru",
  "yandeks-tsvety",
  "iv-roshe",
  "vazhnaya-ryba",
  "fix-price",
  "netprint",
  "pro32-com",
  "itab-ru",
  "sinergiya-angliyskiy",
  "patch-and-go",
  "polzaru",
];

// Order only (no fees): written by scripts/sync-earnings-rank.mjs from Perfluence results.
const EARNED_PROJECT_RANK = new Map(earningsRank.projects.map((id, i) => [Number(id), i]));
const EARNED_CODE_RANK = new Map(earningsRank.codes.map((code, i) => [String(code).toUpperCase(), i]));
const PAMPADU_CPA_BY_ID = new Map(pampaduOffersData.offers.map((o) => [o.id, o.cpaRub ?? 0]));
const UNRANKED = Number.MAX_SAFE_INTEGER;

/**
 * Best earners first: stores by their Perfluence project's earnings, then the
 * manual priority list, then codes that earned within a store, then high-CPA Pampadu offers, then hits.
 * shortcut: stores are matched by project id only, so a brand split across
 * several Perfluence projects ranks by the id the site uses; add a slug map if that matters.
 */
export function byScore(a: Coupon, b: Coupon): number {
  const aEarn = EARNED_PROJECT_RANK.get(a.store.id) ?? UNRANKED;
  const bEarn = EARNED_PROJECT_RANK.get(b.store.id) ?? UNRANKED;
  if (aEarn !== bEarn) return aEarn - bEarn;

  const aPri = PRIORITY_STORES.indexOf(a.store.slug);
  const bPri = PRIORITY_STORES.indexOf(b.store.slug);
  const aRank = aPri === -1 ? 999 : aPri;
  const bRank = bPri === -1 ? 999 : bPri;
  if (aRank !== bRank) return aRank - bRank;

  const aCode = EARNED_CODE_RANK.get(a.promocode.code.trim().toUpperCase()) ?? UNRANKED;
  const bCode = EARNED_CODE_RANK.get(b.promocode.code.trim().toUpperCase()) ?? UNRANKED;
  if (aCode !== bCode) return aCode - bCode;

  const aHasCode = a.promocode.code.trim() ? 1 : 0;
  const bHasCode = b.promocode.code.trim() ? 1 : 0;
  if (aHasCode !== bHasCode) return bHasCode - aHasCode;

  const aCpa = PAMPADU_CPA_BY_ID.get(a.id) ?? 0;
  const bCpa = PAMPADU_CPA_BY_ID.get(b.id) ?? 0;
  if (aCpa !== bCpa) return bCpa - aCpa;

  const ah = a.promocode.isHit ? 1 : 0;
  const bh = b.promocode.isHit ? 1 : 0;
  if (ah !== bh) return bh - ah;
  return 0;
}

/* ---------- публичное API ---------- */

/**
 * Полный, объединённый стек купонов из всех источников БЕЗ фильтра isActive.
 * Используется для построения полного каталога магазинов (включая те, у которых
 * сейчас нет активных купонов) — чтобы индексировать «промокод {магазин}» для
 * магазинов, чей код временно истёк.
 */
interface BaseSourceBucket {
  source: "custom" | "supabase" | "perfluence";
  coupons: Coupon[];
}

const getCachedSupabaseCoupons = unstable_cache(
  async () => (await import("@/lib/supabaseCoupons")).fetchSupabaseCoupons(),
  [
    "promofact",
    "supabase-coupons-v10",
    syncMeta.lastSuccessSync || "initial",
  ],
  { revalidate: 3600, tags: ["perfluence-catalog"] },
);

/**
 * Базовые стабильные источники каталога PromoFact (Perfluence, Supabase manual, E2E).
 * Supabase кэшируется через Next Data Cache (< 2 MB); Perfluence и внешние CPA-фиды
 * кэшируются в памяти (SOURCE_MEMORY_TTL_MS) и читаются из локального файла/бандла
 * без превышения 2 MB-лимита `unstable_cache`.
 */
async function getBaseSourceBuckets(): Promise<BaseSourceBucket[]> {
  const [perfluenceCoupons, supabaseCoupons] = await Promise.all([
    fetchData(),
    getCachedSupabaseCoupons(),
  ]);

  const buckets: BaseSourceBucket[] = [
    { source: "supabase", coupons: supabaseCoupons },
    { source: "perfluence", coupons: perfluenceCoupons },
  ];

  // E2E data is allowed only outside Vercel deployments. Never expose
  // synthetic offers in Vercel Production, even if a flag is set by mistake.
  if (
    process.env.E2E_FIXTURES === "true" &&
    process.env.VERCEL !== "1" &&
    process.env.VERCEL_ENV !== "production"
  ) {
    const { getE2EFixtureCoupons } = await import("@/lib/e2eFixtures");
    buckets.push({ source: "custom", coupons: getE2EFixtureCoupons() });
  }

  return buckets;
}

function perfluenceSiteHostKey(coupon: Coupon): string | null {
  if (!isPerfluencePartnerLink(coupon.affiliate.link)) return null;
  try {
    const url = new URL(coupon.affiliate.link);
    return `${coupon.store.slug}::${url.hostname.toLowerCase()}`;
  } catch {
    return null;
  }
}

function isLiveWebsiteWidgetOffer(coupon: Coupon): boolean {
  try {
    const url = new URL(coupon.affiliate.link);
    return isPerfluencePartnerLink(coupon.affiliate.link) && url.pathname.startsWith("/sites/");
  } catch {
    return false;
  }
}

export async function getCombinedCoupons(): Promise<Coupon[]> {
  const baseBuckets = await getBaseSourceBuckets();
  const { dedupeCoupons, isRealPromoCode } = await import("@/lib/dedupe");

  // Custom partner offers must always come from the CURRENT server bundle.
  // Historical unstable_cache snapshots can outlive code deployments on Vercel.
  // Exact approved publisher URLs outrank cached widget entries for ALL
  // four rotated projects. Never hide our verified SberDevices placement
  // just because a stale widget mentions the same coupon code.
  const freshCustomCoupons = (await import("@/lib/customCoupons")).getCustomCoupons();
  const { SAMOKAT_LINK } = await import("@/lib/customCoupons");
  const reviewedOzonPlacements = getReviewedDec21OzonPlacements();
  const reviewedDec24Placements = [...reviewedDec30WebsiteOffers(), ...[...reviewedSamokatDec28Offers(), ...dec26SiteOffers(), ...getReviewedPublishedRecovery(baseBuckets.find(b => b.source === "perfluence")?.coupons), ...getReviewedDec25SitePlacements(), ...getReviewedDec24SitePlacements(), ...getReviewedDec24Attribution()].filter(c => !supersededByDec30WebsiteOffer(c))];
  const reviewedDec22Placements = getReviewedDec22SitePlacements().filter(c => !supersededByDec24SitePlacement(c)).filter(c => !supersededByDec24Attribution(c)).filter(c => !supersededByDec25SitePlacement(c)).filter(c => !supersededByDec26Offer(c)).filter(c => !supersededByDec30WebsiteOffer(c));
  const withoutSupersededOzonPlacements = (coupons: Coupon[]) =>
    coupons.filter((coupon) => !supersededByDec30WebsiteOffer(coupon) && !supersededBySamokatDec28(coupon) && !supersededByDec26Offer(coupon) && !supersededByPublishedRecovery(coupon) && !supersededByDec25SitePlacement(coupon) && !supersededByReviewedPoizonSelection(coupon) && !supersededByDec24Attribution(coupon) && !supersededByDec24SitePlacement(coupon) && !reviewedOzonPlacements.some((reviewed) =>
      sameDec21OzonPlacementCoupon(reviewed, coupon)
    ) && !reviewedDec22Placements.some(reviewed => sameDec22SiteCoupon(reviewed, coupon)));
  const sources: import("@/lib/dedupe").SourceBucket[] = [
    { source: "custom", coupons: [...reviewedDec24Placements, ...reviewedDec22Placements, ...reviewedOzonPlacements, ...withoutSupersededOzonPlacements(freshCustomCoupons)] },
    ...baseBuckets.map((b) => ({
      source: b.source,
      coupons: b.source === "perfluence"
        ? withoutSupersededOzonPlacements(b.coupons)
            .filter(isPublicPerfluenceWidgetCoupon)
            .map(withPoizonSelectionTerms)
            .flatMap(coupon => reviewedDec23WebsiteCoupon(coupon))
            .map(withoutPerfluenceAuditMetadata)
            .map(applyApprovedSitePlacementFallback)
        : withoutSupersededOzonPlacements(b.coupons),
    })),
  ];

  // Placements Perfluence asks us to remove (30 days after the post, ORD reporting stops) are
  // dropped here, BEFORE de-duplication: otherwise a stale hand-coded entry would win the
  // de-duplication against the widget's fresh placement of the same offer and then be removed,
  // leaving nothing.
  for (const source of sources) {
    source.coupons = source.coupons.map(c => applyDec30WebsiteMetadata(c)).filter((coupon) =>
      !isQuarantinedCatalogCoupon(coupon) &&
      !isDec19ShortSiteCoupon(coupon) &&
      coupon.promocode.group !== "admitad" &&
      isPublicWebsiteVkusVillOffer(coupon) &&
      !isPausedWebsitePerfluenceOffer(coupon) &&
      isWebsiteChannelAllowed(coupon) &&
      (isPerfluencePartnerLink(coupon.affiliate.link) ||
        isPampaduPartnerLink(coupon.affiliate.link) ||
        isGetBloggerPartnerLink(coupon.affiliate.link) ||
        isGdeSlonPartnerLink(coupon.affiliate.link) ||
        isVerifiedExternalFeedCoupon(coupon) ||
        // Perfluence provided this exact Adjust link for its reviewed Samokat placement.
        (source.source === "custom" && coupon.affiliate.link === SAMOKAT_LINK)) &&
      !carriesOverduePlacement(coupon) &&
      !isExhaustedCode(coupon)
    );
  }

  // When the runtime VPS live widget snapshot is active and already serves
  // fresh /sites/ promo codes for a Perfluence host (e.g. letu.prfl.me,
  // cozyhome.prfl.me, yaplus45.prfl.me), drop stale manual Perfluence entries
  // for that same (store, prfl.me host) so rotated codes/erids never linger.
  const liveSnapshotActive =
    process.env.NODE_ENV === "production" &&
    !process.env.VERCEL &&
    process.env.E2E_FIXTURES !== "true" &&
    Boolean(readLiveWidgetSnapshot());
  if (liveSnapshotActive) {
    const perfluenceBucket = sources.find((s) => s.source === "perfluence");
    const customBucket = sources.find((s) => s.source === "custom");
    if (perfluenceBucket && customBucket) {
      const liveSiteHostKeys = new Set<string>();
      for (const coupon of perfluenceBucket.coupons) {
        if (
          isLiveWebsiteWidgetOffer(coupon) &&
          isCouponActive(coupon.promocode.expires) &&
          isRealPromoCode(coupon.promocode.code) &&
          isPublishableWidgetOffer(coupon)
        ) {
          const key = perfluenceSiteHostKey(coupon);
          if (key) liveSiteHostKeys.add(key);
        }
      }
      if (liveSiteHostKeys.size > 0) {
        customBucket.coupons = customBucket.coupons.filter((coupon) => {
          if (reviewedDec24Placements.includes(coupon) || reviewedDec22Placements.includes(coupon) || reviewedOzonPlacements.includes(coupon) || !isPerfluencePartnerLink(coupon.affiliate.link)) return true;
          const key = perfluenceSiteHostKey(coupon);
          return !(key && liveSiteHostKeys.has(key));
        });
      }
    }
  }

  const { coupons, stats } = dedupeCoupons(sources);

  if (stats.dropped > 0) {
    console.log(
      `[dedupe] купонов: ${stats.total}, оставлено: ${stats.kept}, дублей отброшено: ${stats.dropped}`,
      stats.droppedBySource,
    );
  }

  // The publisher's Perfluence widget is the source of truth: a widget offer
  // that already passed isPublicPerfluenceWidgetCoupon (matching ERID in field,
  // prfl.me link and legal text) publishes without a hand-kept code list.
  // Dated allowlists still govern manually managed Perfluence offers.
  const widgetCoupons = new Set(sources.find((s) => s.source === "perfluence")?.coupons ?? []);
  // Auto-publish all verified widget placements (regulated finance/insurance included
  // when ERID + prfl.me are valid; medicine still gated by meetsMandatoryDisclaimers).
  const viaWidgetRule = (c: Coupon) => (reviewedDec24Placements.includes(c) || reviewedDec22Placements.includes(c) || widgetCoupons.has(c)) && (isRegulatedAdvertiser(c.store.slug) ? meetsMandatoryDisclaimers(c) : true);
  return withoutPausedPublisherOffers(coupons)
    .filter((c) => viaWidgetRule(c)
      ? isPublishableWidgetOffer(c)
      : isApprovedOct16PublisherOffer(c) && isApprovedOct18WebsitePlacement(c) &&
        isApprovedPublicCouponPlacement(c))
    // Whatever the path, a medical ad without its mandatory warning is not shown.
    .filter(meetsMandatoryDisclaimers)
    .map(applyReviewedCatalogMetadata)
    .map((c) => {
    const logo = proxiedLogo(c.store.logo);
    const ordText = withErid(c.affiliate.ordText, c.affiliate.ordMarker);
    if (logo === c.store.logo && ordText === c.affiliate.ordText) return c;
    return {
      ...c,
      store: logo === c.store.logo ? c.store : { ...c.store, logo },
      affiliate: ordText === c.affiliate.ordText ? c.affiliate : { ...c.affiliate, ordText },
    };
  });
}

// React cache deduplicates the same merge for a single server render (page,
// header, footer, metadata). It is not a process-wide or Next Data Cache:
// API handlers and later requests still apply live expiry/placement checks.
const getCachedMergedCoupons = cacheForRender(getCombinedCoupons);

function withErid(ordText: string, ordMarker: string): string {
  const marker = ordMarker.trim();
  if (!marker || /erid/i.test(ordText)) return ordText;
  const base = ordText.trim().replace(/[.\s]+$/, "") || "Реклама";
  return `${base}. erid: ${marker}`;
}

export async function getCoupons(): Promise<Coupon[]> {
  return (await getCachedMergedCoupons()).filter(isActive).sort(byScore);
}

export interface CategoryInfo {
  name: string;
  slug: string;
  count: number;
}

export async function getCategories(activeCoupons?: readonly Coupon[]): Promise<CategoryInfo[]> {
  const list = activeCoupons ?? await getCoupons();
  const map = new Map<string, CategoryInfo>();
  for (const cat of CATEGORIES) {
    map.set(cat.slug, { name: cat.label, slug: cat.slug, count: 0 });
  }
  for (const c of list) {
    const slug = c.store.categorySlug;
    const cur = map.get(slug);
    if (cur) {
      cur.count += 1;
    } else {
      map.set(slug, { name: c.store.category, slug, count: 1 });
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}

export interface StoreInfo {
  id: number;
  slug: string;
  name: string;
  logo: string | null;
  category: string;
  categorySlug: string;
  about: string | null;
  conditions: string | null;
  site: string;
  activeBloggers: number;
  coupons: Coupon[];
}

export async function getStores(activeCoupons?: readonly Coupon[]): Promise<StoreInfo[]> {
  const list = activeCoupons ?? await getCoupons();
  const map = new Map<string, StoreInfo>();
  for (const c of list) {
    const key = c.store.slug;
    const cur = map.get(key);
    if (cur) {
      cur.coupons.push(c);
    } else {
      map.set(key, {
        id: c.store.id,
        slug: c.store.slug,
        name: c.store.name,
        logo: c.store.logo,
        category: c.store.category,
        categorySlug: c.store.categorySlug,
        about: c.store.about,
        conditions: c.store.conditions,
        site: c.store.site,
        activeBloggers: c.store.activeBloggers,
        coupons: [c],
      });
    }
  }
  for (const s of map.values()) s.coupons.sort(byScore);
  return [...map.values()];
}

/**
 * Полный каталог магазинов из всех источников, включая магазины, у которых
 * сейчас нет активных купонов (их код временно истёк). Нужно, чтобы страницы
 * «промокод {магазин}» индексировались даже когда промокод не действует в этот
 * момент. Каждый магазин несёт свои активные купоны (возможно, пустой список).
 */
export const CORE_FALLBACK_STORES = STABLE_STORES;

export async function getAllStores(): Promise<StoreInfo[]> {
  const list = withoutPausedPublisherOffers(await getCachedMergedCoupons());
  const map = new Map<string, StoreInfo>();
  for (const c of list) {
    const key = c.store.slug;
    const cur = map.get(key);
    if (cur) {
      cur.coupons.push(c);
    } else {
      map.set(key, {
        id: c.store.id,
        slug: c.store.slug,
        name: c.store.name,
        logo: c.store.logo,
        category: c.store.category,
        categorySlug: c.store.categorySlug,
        about: c.store.about,
        conditions: c.store.conditions,
        site: c.store.site,
        activeBloggers: c.store.activeBloggers,
        coupons: [c],
      });
    }
  }

  // Гарантируем, что бренды из стабильного реестра (включая цели внутренних ссылок статей) не дают 404 при временном окончании купонов
  for (const [slug, meta] of Object.entries(STABLE_STORES)) {
    // Halted campaigns must not reappear via evergreen/SEO fallback entries.
    if (isPausedPublisherStore(slug)) continue;
    if (!map.has(slug)) {
      map.set(slug, {
        id: meta.id,
        slug,
        name: meta.name,
        logo: meta.logo || null,
        category: meta.category,
        categorySlug: meta.categorySlug,
        about: meta.about || null,
        conditions: meta.conditions || null,
        site: meta.site || `https://${slug}.ru`,
        activeBloggers: meta.activeBloggers || 0,
        coupons: [],
      });
    }
  }

  for (const s of map.values()) s.coupons = s.coupons.filter(isActive).sort(byScore);
  return [...map.values()];
}

export async function getStore(slug: string): Promise<StoreInfo | undefined> {
  const stores = await getStores();
  return stores.find((s) => s.slug === slug);
}

export async function getBestCoupons(): Promise<Coupon[]> {
  const list = await getCoupons();
  const best = new Map<string, Coupon>();
  for (const c of list) {
    const cur = best.get(c.store.slug);
    if (!cur || byScore(c, cur) < 0) best.set(c.store.slug, c);
  }
  return [...best.values()].sort(byScore);
}

/* ---------- статистика заказов (/results) ---------- */

export interface Result {
  datetime: string; // "YYYY-MM-DD HH:MM:SS"
  fee: number;
  stackedCount: number;
  promocode: string;
  comment: string | null;
  project: { id: number; name: string; logo: string | null };
}

const RESULTS_REVALIDATE = 12 * 60 * 60; // 43200 — ISR: 12 часов для защиты лимитов Vercel

function feeNum(v: unknown): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const m = String(v).match(/\d+(?:[.,]\d+)?/);
  if (!m) return 0;
  return Number(m[0].replace(",", "."));
}

export function parseResults(payloadJson: string): Result[] {
  const body: { data?: unknown } = JSON.parse(payloadJson);
  const items = Array.isArray(body.data) ? body.data : [];

  const results: Result[] = [];
  for (const raw of items as unknown[]) {
    const item = (raw ?? {}) as Record<string, unknown>;
    const project = (item.project ?? {}) as Record<string, unknown>;
    const datetime = str(item.datetime);
    const promo = str(item.promocode);
    if (!datetime || !promo) continue;

    results.push({
      datetime,
      fee: feeNum(item.fee),
      stackedCount: num(item.stacked_count),
      promocode: promo,
      comment: str(item.comment) || null,
      project: {
        id: num(project.id ?? project.project_id),
        name: str(project.name).trim() || "Магазин",
        logo: str(project.logo) || null,
      },
    });
  }

  return results.sort((a, b) => b.datetime.localeCompare(a.datetime));
}

async function devMockResultsFallback(reason: string): Promise<Result[]> {
  if (isResultsConfigured() || process.env.E2E_FIXTURES !== "true") return [];
  console.warn(`[perfluence/results] ${reason} — отдаю DEV-мок`);
  return (await import("@/lib/mockCoupons")).DEV_MOCK_RESULTS;
}

function isResultsConfigured(): boolean {
  return Boolean(RESULTS_URL);
}

let resultsCache: Result[] | null = null;
let resultsCacheExpiresAt = 0;
let pendingResultsPromise: Promise<Result[]> | null = null;

export async function fetchResults(): Promise<Result[]> {
  if (resultsCache && Date.now() < resultsCacheExpiresAt) return resultsCache;
  if (pendingResultsPromise) return pendingResultsPromise;

  if (!isResultsConfigured())
    return devMockResultsFallback("PERFLUENCE_RESULTS_URL не задан");

  pendingResultsPromise = (async () => {
    try {
      const res = await fetch(RESULTS_URL, {
        headers: { Accept: "application/json" },
        next: { revalidate: RESULTS_REVALIDATE },
        signal: AbortSignal.timeout(20000),
      });
      const text = await res.text();
      if (!res.ok)
        throw new Error(`Perfluence API /results: ${res.status} ${res.statusText}`);

      const results = parseResults(text);
      console.log(
        "[perfluence/results] status:",
        res.status,
        "| результатов:",
        results.length,
      );

      resultsCache = results;
      resultsCacheExpiresAt = Date.now() + RESULTS_REVALIDATE * 1000;
      return results;
    } catch (e) {
      console.error("[perfluence/results] источник временно недоступен", e instanceof Error ? e.name : "UnknownError");
      return [];
    } finally {
      pendingResultsPromise = null;
    }
  })();

  return pendingResultsPromise;
}

/* ---------- статистика сработавших промокодов (доказательства) ---------- */

export interface UsesStats {
  usesByCode: Map<string, number>;
  usesByStore: Map<number, number>;
}

export async function getUsesStats(): Promise<UsesStats> {
  // The results feed has no verified approval schema. Do not turn its rows
  // (or test fixtures) into claims of confirmed customer orders.
  return { usesByCode: new Map(), usesByStore: new Map() };
}

/** Reset in-memory widget & results caches so VPS autopilot reflects live updates immediately. */
export function invalidatePerfluenceRuntimeCache(): void {
  cache = null;
  cacheFailed = false;
  cacheFilledAt = 0;
  failedAt = 0;
  resultsCache = null;
  resultsCacheExpiresAt = 0;
}
