"use client";

import { couponAffiliateNetwork } from "@/lib/affiliateNetwork";

import Icon from "@/components/Icon";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import StoreLogo from "@/components/StoreLogo";
import { formatExpires, nbspMoney } from "@/lib/format";
import { isCouponActive } from "@/lib/couponExpiry";
import { ymReachGoal } from "@/components/YandexMetrika";
import { CHANNELS, telegramBotLink } from "@/lib/site";
import { CheckIcon } from "@/components/CheckIcon";
import { refineOffer } from "@/lib/offerRefiner";
import type { CatalogCoupon } from "@/lib/catalogCoupon";
import { decorateAdmitadUrl, generateClickId } from "@/lib/admitadAutopilot";
import { getConsent } from "@/lib/cookieConsent";
import BarcodeEan13 from "@/components/BarcodeEan13";
import SokolovOfflineBarcode from "@/components/SokolovOfflineBarcode";
import { isReviewedSokolovOfflineBarcode, SOKOLOV_OFFLINE } from "@/lib/sokolovOfflineOffer";
import { isNationwideRegion } from "@/lib/geoIndexing";

const SBER_MED_WARNING = "ИМЕЮТСЯ ПРОТИВОПОКАЗАНИЯ, НЕОБХОДИМА КОНСУЛЬТАЦИЯ СПЕЦИАЛИСТА";

function parseOrdAndWarning(ordText?: string) {
  if (!ordText) return { legalText: "", medicalWarning: "" };
  if (!/противопоказан/i.test(ordText)) {
    return { legalText: ordText, medicalWarning: "" };
  }
  const legal = ordText
    .replace(/[.\s]*ИМЕЮТСЯ\s+ПРОТИВОПОКАЗАНИЯ[,.\s]+НЕОБХОДИМА\s+КОНСУЛЬТАЦИЯ\s+СПЕЦИАЛИСТА[.\s]*/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return {
    legalText: legal,
    medicalWarning: SBER_MED_WARNING,
  };
}

/** Склонение «заказ/заказа/заказов» по числу. */
function pluralOrders(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "заказ";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "заказа";
  return "заказов";
}

/** Стили главного акцента по типу оффера */
function getDiscountStyles(type: string): string {
  switch (type) {
    case "percent":
      return "text-red font-black tracking-tight";
    case "rub":
      return "text-ink font-black tracking-tight";
    case "gift":
      return "text-ink font-bold tracking-normal";
    case "subscription":
      return "text-ink font-black tracking-tight";
    default:
      return "text-ink font-bold tracking-tight";
  }
}

export type CouponTicketPlacement =
  | "home_catalog"
  | "home_hot_deals"
  | "home_finance"
  | "store_coupon"
  | "article_coupon"
  | "category_coupon"
  | "collection_coupon"
  | "collection_finance_table"
  | "geo_city_coupon"
  | "geo_category_coupon"
  | "today_coupon"
  | "coupon_detail"
  | "unknown";

function getPageTypeFromPlacement(placement: CouponTicketPlacement): string {
  switch (placement) {
    case "home_catalog":
    case "home_hot_deals":
    case "home_finance":
      return "home";
    case "store_coupon":
      return "store";
    case "article_coupon":
      return "article";
    case "category_coupon":
      return "category";
    case "collection_coupon":
    case "collection_finance_table":
      return "collection";
    case "geo_city_coupon":
    case "geo_category_coupon":
      return "geo";
    case "today_coupon":
      return "today";
    case "coupon_detail":
      return "coupon_detail";
    default:
      return "unknown";
  }
}

export default function CouponTicket({
  coupon,
  proofCount = 0,
  placement = "unknown",
  neutralFinanceCodeCopy = false,
}: {
  coupon: CatalogCoupon;
  proofCount?: number;
  storeProofCount?: number;
  placement?: CouponTicketPlacement;
  neutralFinanceCodeCopy?: boolean;
  /** Страницы старого маршрута передают флаг для обратной совместимости. */
  isDetailPage?: boolean;
}) {
  const { promocode, store, affiliate } = coupon;
  const expiryLabel = formatExpires(promocode.expires);
  const usesOfferCardTerms = store.slug === "t-bank"
    && (placement === "store_coupon" || neutralFinanceCodeCopy)
    && /\b(?:DRIVE2026|VZLET)\b/i.test([promocode.code, promocode.terms].join(" "));

  const targetUrl = affiliate.link || affiliate.landingLink || store.site || "#";
  const isAdmitad =
    (coupon as unknown as { promocode?: { group?: string } }).promocode?.group === "admitad" ||
    Boolean(targetUrl && (targetUrl.includes("admitad.com") || targetUrl.includes("fas.st")));

  const outgoingUrl = isAdmitad
    ? decorateAdmitadUrl(targetUrl, {
        placement,
        pageType: getPageTypeFromPlacement(placement),
        couponId: coupon.id,
      })
    : targetUrl;

  const isSokolovOffline = isReviewedSokolovOfflineBarcode(coupon);
  const offer = refineOffer(
    promocode.bonusName || "",
    promocode.terms || "",
    promocode.code || "",
    store.name,
    promocode.isFirstOrderOnly
  );
  const isFinanceOffer = promocode.group === "pampadu" && Boolean(promocode.productType);
  // Скрываем прямые внешние трекинг-ссылки (Admitad, GetBlogger и др.) из SSR HTML,
  // чтобы поисковые боты и краулеры не накручивали пустые клики; живым пользователям
  // href подставляется мгновенно при наведении, фокусе, касании или клике.
  const isBotProtectedExternal = !isFinanceOffer && !targetUrl.includes("prfl.me");
  const botSafeHref = isBotProtectedExternal ? `#coupon-${coupon.id}` : outgoingUrl;

  const activeClickIdRef = useRef<string | undefined>(undefined);

  const getAnalyticsContext = () => {
    let pagePath = "";
    if (typeof window !== "undefined" && window.location) {
      pagePath = window.location.pathname || "";
    }
    const ctx: Record<string, unknown> = {
      store: store.slug,
      coupon_id: coupon.id,
      placement,
      page_path: pagePath,
      page_type: getPageTypeFromPlacement(placement),
      offer_type: isFinanceOffer ? "finance_card" : offer.isNoCode ? "deal" : "promo",
      source_component: "coupon_ticket",
    };
    if (activeClickIdRef.current) {
      ctx.click_id = activeClickIdRef.current;
    }
    return ctx;
  };

  const [copied, setCopied] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const [toastType, setToastType] = useState<"copied" | "opened">("copied");
  const [toast, setToast] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [expiredAttempt, setExpiredAttempt] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [voted, setVoted] = useState<"positive" | "negative" | null>(null);
  const [liveStats, setLiveStats] = useState<{
    opensToday: number;
    opensTotal: number;
    positive: number;
    negative: number;
  } | null>(null);
  const openTrackedRef = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pluralTimes = (n: number) => {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return "раз";
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "раза";
    return "раз";
  };

  const trackCouponStat = (event: "open" | "positive" | "negative") => {
    if (event === "open") {
      if (openTrackedRef.current) return;
      openTrackedRef.current = true;
    }
    try {
      void fetch("/api/coupon-stats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ couponId: coupon.id, event }),
        keepalive: true,
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.stat) {
            setLiveStats(data.stat);
          }
        })
        .catch(() => {});
    } catch {}
  };

  useEffect(() => {
    queueMicrotask(() => {
      setMounted(true);
      try {
        const saved = localStorage.getItem(`coupon_vote_${coupon.id}`);
        if (saved === "positive" || saved === "negative") {
          setVoted(saved);
        }
        const openedRaw = sessionStorage.getItem(`promofact_opened_${coupon.id}`);
        if (openedRaw) {
          const openedAt = Number(openedRaw);
          if (Number.isFinite(openedAt) && Date.now() - openedAt < 300_000) {
            setRevealed(true);
          } else {
            sessionStorage.removeItem(`promofact_opened_${coupon.id}`);
          }
        }
      } catch {}
    });
  }, [coupon.id]);

  const handleFeedback = (type: "positive" | "negative") => {
    if (voted !== null) return;
    setVoted(type);
    try {
      localStorage.setItem(`coupon_vote_${coupon.id}`, type);
    } catch {}
    trackCouponStat(type);
    const ctx = getAnalyticsContext();
    ymReachGoal(type === "positive" ? "coupon_vote_positive" : "coupon_vote_negative", ctx);
  };

  // Блокировка скролла страницы и закрытие по Escape при открытой модалке
  useEffect(() => {
    if (!showDetailsModal) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowDetailsModal(false);
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showDetailsModal]);

  const copyCode = async (code: string, toastMode: "copied" | "opened" = "copied"): Promise<boolean> => {
    if (!code || !isCouponActive(promocode.expires)) {
      if (!isCouponActive(promocode.expires)) setExpiredAttempt(true);
      return false;
    }
    let success = false;
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(code);
        success = true;
      } catch {
        success = false;
      }
    }

    if (success) {
      setCopied(true);
      setRevealed(true);
      setCopyError(false);
      setToastType(toastMode);
      setToast(true);
      try {
        localStorage.setItem("has_copied_coupon", "true");
        if (typeof window !== "undefined" && window.Telegram?.WebApp?.HapticFeedback) {
          window.Telegram.WebApp.HapticFeedback.notificationOccurred("success");
        }
      } catch {}
      const ctx = getAnalyticsContext();
      ymReachGoal("copy_code", ctx);
      ymReachGoal("promo_show", ctx);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        setCopied(false);
        setToast(false);
      }, 10000);
      return true;
    } else {
      setCopied(false);
      setCopyError(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        setCopyError(false);
      }, 8000);
      return false;
    }
  };

  // Experimental server redirect only for the verified Tasty Coffee coupon.
  // Never send visitor IP to Teleport without a current consent cookie.
  // Otherwise continue the existing direct affiliate navigation unchanged.
  const withTeleportPilot = (classicUrl: string, clickId: string): string => {
    if (
      process.env.NEXT_PUBLIC_ADMITAD_TELEPORT_PILOT_ENABLED !== "true" ||
      !isAdmitad ||
      store.slug !== "tasty-coffee" ||
      promocode.code !== "TKPRDM-UYVG1GJO" ||
      getConsent() !== "accepted"
    ) return classicUrl;

    const params = new URLSearchParams({
      placement: placement || "unknown",
      click_id: clickId,
    });
    return `/go/admitad/${coupon.id}?${params.toString()}`;
  };

  const handleAffiliateClick = () => {
    ymReachGoal("affiliate_click", getAnalyticsContext(), couponAffiliateNetwork(coupon));
  };

  // Leave native navigation intact: blocked scripted popups must not lose clicks.
  // The original affiliate href, including the approved ERID and SubIDs, is
  // always present in server-rendered markup as a safe fallback.
  const prepareNativeAffiliateLink = (anchor: HTMLAnchorElement) => {
    if (!isAdmitad) {
      if (isBotProtectedExternal && anchor.getAttribute("href") !== outgoingUrl) {
        anchor.href = outgoingUrl;
      }
      return;
    }
    try {
      const clickId = generateClickId();
      activeClickIdRef.current = clickId;
      const classicUrl = decorateAdmitadUrl(targetUrl, {
        placement,
        pageType: getPageTypeFromPlacement(placement),
        couponId: coupon.id,
        clickId,
      });
      anchor.href = withTeleportPilot(classicUrl, clickId);
    } catch {
      activeClickIdRef.current = undefined;
    }
  };

  const revealExternalHref = (e: React.SyntheticEvent<HTMLAnchorElement>) => {
    if (isBotProtectedExternal) {
      prepareNativeAffiliateLink(e.currentTarget);
    }
  };

  const handleDirectCtaClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!isCouponActive(promocode.expires)) {
      e.preventDefault();
      setExpiredAttempt(true);
      return;
    }
    trackCouponStat("open");
    prepareNativeAffiliateLink(e.currentTarget);
    // An analytics goal counts click intent, not confirmed partner attribution.
    handleAffiliateClick();
    activeClickIdRef.current = undefined;
  };

  const copyAndOpen = (e: React.MouseEvent<HTMLAnchorElement>, code: string, fromModal = false) => {
    if (!isCouponActive(promocode.expires)) {
      e.preventDefault();
      setExpiredAttempt(true);
      return;
    }
    setRevealed(true);
    try {
      sessionStorage.setItem(`promofact_opened_${coupon.id}`, String(Date.now()));
    } catch {}
    trackCouponStat("open");
    if (!fromModal && code) {
      setShowDetailsModal(true);
    }
    prepareNativeAffiliateLink(e.currentTarget);
    ymReachGoal("copy_and_open", getAnalyticsContext());
    handleAffiliateClick();
    activeClickIdRef.current = undefined;
    // The native anchor navigates independently of clipboard permission.
    if (code) void copyCode(code, "opened");
  };

  const discountSizeClass =
    offer.discount.length > 20
      ? "text-lg sm:text-xl leading-snug"
      : offer.discount.length > 12
      ? "text-2xl sm:text-3xl leading-tight"
      : "text-3xl sm:text-4xl leading-none";

  return (
    // min-w-0: карточка — элемент сетки, и без него длинное название магазина
    // растягивало её шире экрана телефона (горизонтальный скролл страницы).
    <article
      id={`coupon-${coupon.id}`}
      className="group relative flex h-full min-w-0 flex-col rounded-xl border border-line bg-white p-4 transition-colors duration-200 hover:border-ink/30 scroll-mt-24 sm:p-5"
    >
      {/* 1. Верхняя строка: Логотип + Название + Бейджи */}
      <div className="flex-1">
        <div className="space-y-3">
          {/* Название всегда получает ширину карточки: бейджи не могут его сжимать.
              На странице самого магазина шапка повторяла H1 в каждой карточке — там её нет. */}
          {placement !== "store_coupon" && (
          <div className="flex min-w-0 items-start gap-3">
            <Link
              href={`/store/${store.slug}`}
              prefetch={false}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-line/60 bg-white p-1 transition-colors hover:border-ink/30"
              title={`Все промокоды ${store.name}`}
            >
              <StoreLogo
                slug={store.slug}
                name={store.name}
                logo={store.logo}
                site={store.site}
                size={36}
              />
            </Link>
            <div className="min-w-0 flex-1 pt-0.5">
              <Link
                href={`/store/${store.slug}`}
                prefetch={false}
                className="block break-words font-sans text-base font-extrabold leading-snug text-ink transition-colors hover:text-red"
                title={`Все промокоды ${store.name}`}
              >
                {store.name}
              </Link>
              <Link
                href={`/category/${store.categorySlug || "all"}`}
                prefetch={false}
                className="mt-1 block break-words text-xs font-medium leading-snug text-ink/65 transition-colors hover:text-ink"
              >
                {store.category}
              </Link>
            </div>
          </div>
          )}
          {/* Длинные условия переносятся на свою строку вместо сдавливания бренда. */}
          <div className="flex min-w-0 flex-wrap items-start gap-1.5">
            {promocode.isHit && (
              <span className="inline-flex max-w-full items-center gap-1 py-0.5 text-[11px] font-bold uppercase tracking-wide text-red">
                <Icon name="flame" size={11} /> Хит
              </span>
            )}
            {promocode.isBarcode ? (
              <span className="inline-flex max-w-full items-center rounded-md border border-line px-2 py-0.5 text-[11px] font-semibold text-ink/75">
                Штрихкод
              </span>
            ) : promocode.customerTypeLabel ? (
              <span className="inline-flex max-w-full break-words rounded-md border border-line px-2 py-0.5 text-[11px] font-semibold leading-snug text-ink/75">
                {promocode.customerTypeLabel}
              </span>
            ) : promocode.isFirstOrderOnly ? (
              <span className="inline-flex max-w-full rounded-md border border-line px-2 py-0.5 text-[11px] font-semibold text-ink/75">
                1-й заказ
              </span>
            ) : (
              <span className="inline-flex max-w-full rounded-md border border-line px-2 py-0.5 text-[11px] font-semibold text-ink/75">
                Уточните условия
              </span>
            )}
          </div>
        </div>

        {/* 2. Главный акцент: скидка крупно табличными цифрами, условие рядом
            («−55% от 700 ₽»). Цветные плашки для подарков и подписок спорили со скидкой. */}
        <div className="mt-4 mb-1">
          <p className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <span className={`font-display tabular-nums ${discountSizeClass} ${getDiscountStyles(offer.type)}`}>
              {offer.type === "gift" && (
                <Icon name="gift" size={20} className="mr-1.5 inline-block align-[-0.1em] text-red" />
              )}
              {nbspMoney(offer.discount)}
            </span>
            {offer.discount.length <= 12 && offer.condition && offer.condition.length <= 18 && (
              <span className="min-w-0 text-sm font-semibold leading-snug text-ink/75 line-clamp-2">
                {nbspMoney(offer.condition)}
              </span>
            )}
          </p>
          {(offer.discount.length > 12 || (offer.condition && offer.condition.length > 18)) && offer.condition && (
            <p className="mt-1.5 text-sm font-medium leading-relaxed text-ink/75 line-clamp-3">
              {nbspMoney(offer.condition)}
            </p>
          )}
          {offer.type === "subscription" && (
            <p className="mt-1 text-xs font-medium text-ink/60">
              {offer.isNoCode ? "Промокод не требуется" : "По промокоду"}
            </p>
          )}
        </div>

        {/* 3. Подтверждённые заказы (реальные данные партнёрской сети) и условия.
            Раньше здесь были сгенерированные «N раз сегодня», «Проверен 4 часа
            назад» и «Надёжность 98%» — за ними не стояло никаких данных. */}
        {/* Серая плашка — только когда есть что показать (реальные заказы или
            пометка партнёра). «Официальное предложение» на каждой карточке ничего
            не сообщало и отодвигало код вниз. */}
        <div
          className={proofCount > 0 || store.slug === "sberzdorovie"
            ? "mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl border border-line/60 bg-paper/70 px-3 py-2.5 text-xs"
            : "mt-1 flex text-xs"}
        >
          {proofCount > 0 ? (
            <span className="flex items-center gap-1.5 font-bold text-ink/80 text-[11px] sm:text-xs">
              <Icon name="check" size={13} className="text-mint-dark" />
              {proofCount} {pluralOrders(proofCount)} по коду
            </span>
          ) : store.slug === "sberzdorovie" ? (
            <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-ink/75">
              <span className="inline-block h-2 w-2 rounded-full bg-mint" />
              Предложение партнёра
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setShowDetailsModal(true);
              ymReachGoal("coupon_terms_open", getAnalyticsContext());
            }}
            className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red inline-flex shrink-0 cursor-pointer items-center gap-1 py-1 text-xs font-semibold text-ink/75 underline underline-offset-2 transition-colors hover:text-red"
          >
            Условия акции
          </button>
        </div>
      </div>

      {expiredAttempt && (
        <p role="status" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">
          Срок действия этого предложения истёк. Обновите страницу, чтобы увидеть актуальные промокоды.
        </p>
      )}

      {/* 4. Нижний блок: 1-Click финансы или Код + Кнопка One-Click */}
      <div className="mt-4 border-t border-line/60 pt-4">
        {isFinanceOffer ? (
          <div className="space-y-3">
            {promocode.highlights && promocode.highlights.length > 0 && (
              <ul className="space-y-1.5 text-xs text-ink/80">
                {promocode.highlights.slice(0, 3).map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <Icon name="check" size={14} className="mt-0.5 shrink-0 text-mint-dark" />
                    <span className="leading-snug">{item}</span>
                  </li>
                ))}
              </ul>
            )}
            <a
              href={outgoingUrl}
              target="_blank"
              rel="noopener sponsored nofollow"
              onClick={handleDirectCtaClick}
              className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red w-full min-h-[44px] flex items-center justify-center gap-2 rounded-lg bg-red hover:bg-red-dark text-white text-xs sm:text-sm font-extrabold transition-all cursor-pointer px-4 shadow-xs hover:shadow-md"
            >
              <span className="truncate">
                {promocode.productType === "loan"
                  ? `Оформить заём в ${store.name} →`
                  : promocode.productType === "rko"
                    ? `Открыть счёт в ${store.name} →`
                    : promocode.productType === "installment"
                      ? `Оформить ${store.name} →`
                      : `Оформить карту ${store.name} →`}
              </span>
            </a>
            <div className="text-center text-[11px] font-medium text-ink/55">
              {usesOfferCardTerms
                ? "Условия акции указаны в карточке предложения."
                : promocode.productType === "loan"
                ? "Без ввода промокода · официальная онлайн-заявка"
                : "Без ввода промокода · переход на официальную страницу банка"}
            </div>
          </div>
        ) : !offer.isNoCode && promocode.code ? (
          <div className="space-y-2.5">
            {/* Сообщение об ошибке буфера и ручное выделение кода */}
            {copyError && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-xs text-amber-900 space-y-1.5" role="alert">
                <div className="font-semibold flex items-center gap-1.5 text-[11px] text-amber-800">
                  <Icon name="bulb" size={13} />
                  <span>Буфер обмена недоступен. Выделите код:</span>
                </div>
                <input
                  type="text"
                  readOnly
                  value={promocode.code}
                  onFocus={(e) => e.target.select()}
                  onClick={(e) => (e.target as HTMLInputElement).select()}
                  aria-label="Промокод для ручного копирования"
                  className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red w-full font-mono font-bold text-center text-xs sm:text-sm bg-white border border-amber-300 rounded-lg py-1.5 px-2 select-all focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                />
              </div>
            )}

            {/* Поле со штрихкодом или промокодом */}
            {isSokolovOffline ? (
              <div className="rounded-lg border border-line bg-white px-2 py-3 text-center">
                <div className="flex justify-center"><SokolovOfflineBarcode /></div>
                <p className="mt-2 text-xs font-semibold text-ink/75">Сохраните штрихкод или сделайте скриншот. Покажите его на кассе.</p>
                <button type="button" onClick={() => copyCode(promocode.code)}
                  className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red mt-1 inline-flex min-h-[44px] items-center gap-1 text-xs font-semibold text-ink underline underline-offset-2">
                  {copied ? "Номер скопирован" : "Скопировать номер штрихкода"}
                </button>
              </div>
            ) : promocode.isBarcode ? (
              <div
                onClick={() => copyCode(promocode.code)}
                className="group/barcode flex flex-col items-center justify-center cursor-pointer rounded-lg border border-dashed border-ink/30 bg-white p-3 transition-colors hover:border-ink/60"
                title="Покажите штрихкод на кассе или нажмите для копирования"
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    copyCode(promocode.code);
                  }
                }}
              >
                <div className="w-full flex justify-center py-1 bg-white rounded-lg">
                  <BarcodeEan13 code={promocode.code} />
                </div>
                <span className="mt-1 select-all font-mono text-xs font-bold tracking-wider text-ink">{promocode.code}</span>
                <div className="mt-1 flex items-center justify-between w-full px-1 text-[11px] font-bold">
                  <span className="text-ink/60 flex items-center gap-1">
                    <Icon name="copy" size={12} className={copied ? "text-mint-dark" : "text-ink/40"} />
                    Показать на кассе
                  </span>
                  <span className={copied ? "text-mint-dark font-extrabold" : "text-ink/60"}>
                    {copied ? "штрихкод скопирован!" : copyError ? "нажмите для повтора" : "нажмите для копирования"}
                  </span>
                </div>
              </div>
            ) : revealed || copied ? (
              <button
                type="button"
                onClick={() => copyCode(promocode.code)}
                className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red flex w-full min-w-0 items-center gap-2.5 rounded-lg border border-dashed border-mint bg-mint/5 px-3 py-3 text-left transition-colors hover:border-mint-dark"
                title="Нажмите, чтобы скопировать промокод ещё раз"
                aria-label={`Скопировать промокод ${promocode.code}`}
              >
                <Icon name="copy" size={16} className={copied ? "shrink-0 text-mint-dark" : "shrink-0 text-ink/60"} />
                <span className="min-w-0 flex-1 break-all font-mono text-xs font-black tracking-normal text-ink sm:text-sm">
                  {promocode.code}
                </span>
                <span className={`shrink-0 text-[11px] font-semibold ${copied ? "text-mint-dark font-bold" : "text-ink/70"}`}>
                  {copied ? "Скопировано!" : "Копировать"}
                </span>
              </button>
            ) : (
              <a
                href={botSafeHref}
                target="_blank"
                rel="noopener sponsored nofollow"
                onMouseEnter={revealExternalHref}
                onFocus={revealExternalHref}
                onTouchStart={revealExternalHref}
                onClick={(e) => copyAndOpen(e, promocode.code)}
                className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red group flex w-full min-w-0 items-center justify-between gap-2.5 rounded-lg border border-dashed border-red/40 bg-red/[0.03] px-3 py-2.5 text-left transition-all hover:border-red hover:bg-red/[0.08] cursor-pointer"
                title="Нажмите, чтобы показать промокод и перейти в магазин"
                aria-label="Показать промокод и перейти в магазин"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Icon name="copy" size={16} className="shrink-0 text-red/80 group-hover:text-red transition-colors" />
                  <span className="min-w-0 flex-1 font-mono text-xs font-black tracking-widest text-ink/75 group-hover:text-ink sm:text-sm">
                    {promocode.code.length > 5 ? `${promocode.code.slice(0, 2)}••••${promocode.code.slice(-2)}` : "••••••••"}
                  </span>
                </div>
                <span className="shrink-0 text-[11px] font-bold text-red group-hover:underline">
                  Показать код →
                </span>
              </a>
            )}

            {/* Основная кнопка действия */}
            {isSokolovOffline ? (
              <a href={SOKOLOV_OFFLINE.imagePath} download="SOKOLOV-2ACHR8ML.gif"
                onClick={(event) => {
                  if (!isCouponActive(promocode.expires)) { event.preventDefault(); setExpiredAttempt(true); }
                }}
                className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red flex min-h-[44px] w-full items-center justify-center rounded-lg bg-red px-3 text-center text-sm font-bold text-white hover:bg-red-dark">
                Сохранить штрихкод
              </a>
            ) : copied || revealed ? (
              <>
                <a
                  href={botSafeHref}
                  target="_blank"
                  rel="noopener sponsored nofollow"
                  onMouseEnter={revealExternalHref}
                  onFocus={revealExternalHref}
                  onTouchStart={revealExternalHref}
                  onClick={handleDirectCtaClick}
                  className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red w-full min-h-[44px] flex items-center justify-center gap-2 rounded-lg bg-mint-dark hover:bg-ink text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer px-4"
                >
                  <CheckIcon className="h-4 w-4" />
                  <span className="truncate">
                    {promocode.isBarcode
                      ? `Штрихкод скопирован! Перейти в ${store.name} →`
                      : `Код скопирован! Перейти в ${store.name} →`}
                  </span>
                </a>
                <a
                  href={CHANNELS.telegram}
                  target="_blank"
                  rel="noopener nofollow"
                  onClick={() => ymReachGoal("tg_subscribe_click", { source: "card_copied", store: store.name })}
                  className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red mt-2 flex items-center justify-between gap-2 border-t border-line/60 pt-2 text-xs transition-colors hover:text-ink"
                >
                  <span className="flex items-center gap-2 text-ink/80 text-[11px] font-medium min-w-0">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0088cc] text-white">
                      <Icon name="send" size={10} />
                    </span>
                    <span className="truncate">Новые коды {store.name} — в Telegram</span>
                  </span>
                  <span className="shrink-0 text-[11px] font-bold text-[#0077b3]">
                    Канал →
                  </span>
                </a>
              </>
            ) : copyError ? (
              <button
                type="button"
                onClick={() => copyCode(promocode.code)}
                className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red w-full min-h-[44px] flex items-center justify-center gap-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer px-4"
              >
                <Icon name="copy" size={16} />
                <span className="truncate">Повторить копирование</span>
              </button>
            ) : (
              // One tap copies the code AND opens the partner link, so the
              // affiliate cookie is set even if the shopper never comes back.
              <a
                href={botSafeHref}
                target="_blank"
                rel="noopener sponsored nofollow"
                onMouseEnter={revealExternalHref}
                onFocus={revealExternalHref}
                onTouchStart={revealExternalHref}
                onClick={(e) => copyAndOpen(e, promocode.code)}
                className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red w-full min-h-[44px] flex items-center justify-center gap-2 rounded-lg bg-red hover:bg-red-dark text-white text-xs sm:text-sm font-extrabold transition-all cursor-pointer px-4 shadow-xs hover:shadow-md"
              >
                <Icon name="copy" size={16} />
                <span className="truncate">
                  {/* Без стрелки: в сетке из трёх колонок текст обрезался до «перейт…». */}
                  {promocode.isBarcode ? "Скопировать штрихкод и перейти" : "Показать промокод"}
                </span>
              </a>
            )}

            {/* Прямой переход по ссылке */}
            <a
              href={botSafeHref}
              target="_blank"
              rel="noopener sponsored nofollow"
              onMouseEnter={revealExternalHref}
              onFocus={revealExternalHref}
              onTouchStart={revealExternalHref}
              onClick={handleDirectCtaClick}
              className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red flex items-center justify-center gap-1 py-1.5 text-center text-xs font-semibold leading-snug text-ink/70 transition-colors hover:text-red hover:underline"
            >
              <span>{store.slug === "magnit-dostavka" ? "Перейти к предложению «Магнит» →" : `Перейти на сайт ${store.name} →`}</span>
            </a>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex w-full items-center justify-between gap-2 rounded-lg border border-dashed border-ink/20 bg-paper/60 px-3 py-2.5 text-left">
              <div className="flex items-center gap-2 min-w-0">
                <Icon name="percent" size={15} className="shrink-0 text-mint-dark" />
                <span className="truncate text-xs font-bold text-ink/80">
                  {offer.missingCodeClaim
                    ? "Уточните код на странице магазина"
                    : store.slug === "avito-puteshestviya"
                      ? "Проверьте скидку в Авито"
                      : "Промокод не нужен"}
                </span>
              </div>
              <span className="shrink-0 rounded-md bg-mint/15 px-2 py-0.5 text-[10px] font-bold text-mint-dark">
                По ссылке
              </span>
            </div>
            <a
              href={botSafeHref}
              target="_blank"
              rel="noopener sponsored nofollow"
              onMouseEnter={revealExternalHref}
              onFocus={revealExternalHref}
              onTouchStart={revealExternalHref}
              onClick={handleDirectCtaClick}
              className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red w-full min-h-[44px] flex items-center justify-center gap-2 rounded-lg bg-ink hover:bg-red text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer px-4 shadow-xs"
            >
              <span>{store.slug === "avito-puteshestviya" ? "Проверить скидку в Авито →" : "Перейти к акции →"}</span>
            </a>
          </div>
        )}

        {/* Интерактивный фидбек: Код/акция сработала? (не показываем для банковских карт без кода) */}
        {!isFinanceOffer && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/60 pt-2.5 text-[11px] text-ink/70">
          <div className="flex items-center gap-2">
            <span className="font-medium">{offer.isNoCode || !promocode.code ? "Акция работает?" : "Код сработал?"}</span>
            {liveStats && liveStats.opensToday > 0 && (
              <span className="text-[10px] font-semibold text-mint-dark">
                · Открыли сегодня: {liveStats.opensToday}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleFeedback("positive")}
              disabled={voted !== null}
              className={`focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red inline-flex items-center gap-1 rounded-lg px-2.5 py-0.5 text-xs font-semibold transition-all ${
                voted === "positive"
                  ? "bg-mint text-white"
                  : "bg-white border border-line/70 hover:border-mint text-ink/80 hover:text-mint-dark active:scale-95 cursor-pointer"
              }`}
              title="Да, промокод сработал"
            >
              <span>
                {voted === "positive" ? "Сработал!" : "Да"}
                {liveStats && liveStats.positive > 0 ? ` (${liveStats.positive})` : ""}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleFeedback("negative")}
              disabled={voted !== null}
              className={`focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red inline-flex items-center gap-1 rounded-lg px-2.5 py-0.5 text-xs font-semibold transition-all ${
                voted === "negative"
                  ? "bg-red text-white"
                  : "bg-white border border-line/70 hover:border-red text-ink/80 hover:text-red active:scale-95 cursor-pointer"
              }`}
              title="Нет, промокод не сработал"
            >
              <span>
                {voted === "negative" ? "Записали" : "Нет"}
                {liveStats && liveStats.negative > 0 ? ` (${liveStats.negative})` : ""}
              </span>
            </button>
          </div>
        </div>
        )}

        {/* 5. Мета-данные и реклама */}
        <div className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red mt-3 flex flex-wrap items-center justify-between gap-1 text-[11px] font-medium leading-relaxed text-ink/65">
          <span>
            {promocode.customerTypeLabel || (promocode.isFirstOrderOnly ? "Первый заказ" : "Уточните условия")}
            {/* Всероссийские акции не печатаем как «· Россия»: это шум в каждой карточке,
                а регион полезен только когда предложение действительно ограничено городом. */}
            {promocode.region?.trim() && !isNationwideRegion(promocode.region) && <> · {promocode.region.trim()}</>}
          </span>
          <span>
            {expiryLabel ? `до ${expiryLabel}` : "срок не указан"}
          </span>
        </div>

        {affiliate.ordText && (() => {
          const { legalText, medicalWarning } = parseOrdAndWarning(affiliate.ordText);
          return medicalWarning ? (
            <div className="mt-3 space-y-1 border-t border-line/40 pt-2">
              <p className="select-all break-words text-[11px] leading-relaxed text-ink/65">{legalText}</p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-ink/70">
                {medicalWarning}
              </p>
            </div>
          ) : (
            <div className="mt-3 border-t border-line/40 pt-2">
              <p className="select-all break-words text-[11px] leading-relaxed text-ink/65">
                {affiliate.ordText}
              </p>
            </div>
          );
        })()}

        {/* 6. Бейдж «Популярный промокод» — только по подтверждённым заказам */}
        {proofCount >= 10 && (
          <div className="mt-2 text-center text-[11px] font-semibold text-ink/60">
            <span>Популярный промокод</span>
          </div>
        )}
      </div>

      {/* Модальное окно через Portal (вынесено в body, чтобы hover карточки не вызывал рябь) */}
      {mounted &&
        typeof document !== "undefined" &&
        showDetailsModal &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-ink/70 backdrop-blur-xs p-4"
            onClick={() => setShowDetailsModal(false)}
          >
            <div
              className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-6 sm:p-7 shadow-2xl border border-line"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setShowDetailsModal(false)}
                className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-paper text-ink/60 hover:bg-paper/80 hover:text-ink transition-colors cursor-pointer"
                aria-label="Закрыть"
              >
                <Icon name="close" size={13} />
              </button>

              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line/60 bg-white p-1 shadow-2xs">
                  <StoreLogo
                    slug={store.slug}
                    name={store.name}
                    logo={store.logo}
                    site={store.site}
                    size={40}
                  />
                </div>
                <div>
                  <h4 className="font-display text-lg font-extrabold text-ink">{store.name}</h4>
                  <p className="text-xs text-ink/50 font-medium">{store.category}</p>
                </div>
              </div>

              <div className="mt-5 rounded-2xl bg-paper/60 p-4 border border-line/60">
                <div className="font-display text-2xl font-black text-ink">{offer.discount}</div>
                <div className="mt-1 text-sm font-semibold text-ink/80">{offer.condition}</div>
              </div>

              {/* Post-click блок промокода и живой статистики */}
              {promocode.code && !promocode.isBarcode && (revealed || copied) && (
                <div className="mt-4 rounded-2xl border-2 border-dashed border-mint bg-mint/5 p-4">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-mint-dark mb-2">
                    <span>{copied ? "Промокод скопирован в буфер!" : "Ваш промокод готов:"}</span>
                    {liveStats && liveStats.opensToday > 0 && (
                      <span className="text-ink/60 font-semibold">
                        Сегодня открыли {liveStats.opensToday} {pluralTimes(liveStats.opensToday)}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => copyCode(promocode.code)}
                    className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red flex w-full items-center justify-between gap-3 rounded-xl bg-white border border-mint/40 px-4 py-3 text-left transition-colors hover:border-mint-dark cursor-pointer"
                    title="Нажмите, чтобы скопировать промокод ещё раз"
                  >
                    <span className="font-mono text-base sm:text-lg font-black tracking-wider text-ink break-all">
                      {promocode.code}
                    </span>
                    <span className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-mint/15 px-2.5 py-1 text-xs font-bold text-mint-dark">
                      <Icon name="copy" size={14} />
                      <span>{copied ? "Скопировано!" : "Копировать"}</span>
                    </span>
                  </button>
                  {!isFinanceOffer && (
                    <div className="mt-3 flex items-center justify-between text-[11px] text-ink/70">
                      <span className="font-medium">Промокод сработал?</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleFeedback("positive")}
                          disabled={voted !== null}
                          className={`focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                            voted === "positive"
                              ? "bg-mint text-white"
                              : "bg-white border border-line/70 hover:border-mint text-ink/80 cursor-pointer"
                          }`}
                        >
                          {voted === "positive" ? "Да!" : "Да"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleFeedback("negative")}
                          disabled={voted !== null}
                          className={`focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                            voted === "negative"
                              ? "bg-red text-white"
                              : "bg-white border border-line/70 hover:border-red text-ink/80 cursor-pointer"
                          }`}
                        >
                          {voted === "negative" ? "Нет" : "Нет"}
                        </button>
                      </div>
                    </div>
                  )}
                  {!isFinanceOffer && (
                    <a
                      href={CHANNELS.telegram}
                      target="_blank"
                      rel="noopener nofollow"
                      onClick={() => ymReachGoal("tg_post_copy_click")}
                      className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-[#0088cc]/25 bg-white px-3 py-2 text-[11px] font-semibold text-ink/80 transition-colors hover:border-[#0088cc] hover:text-[#0077b3]"
                    >
                      <span>Коды {store.name} на повторный заказ</span>
                      <span className="shrink-0 font-bold text-[#0077b3]">В ТГ @smart_zakupka →</span>
                    </a>
                  )}
                </div>
              )}

              {/* Отображение штрихкода для кассы розничного магазина */}
              {promocode.isBarcode && promocode.code && (
                <div className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red mt-4 rounded-2xl bg-white p-4 border-2 border-line text-center shadow-xs">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-ink/60 mb-2">
                    Штрихкод для кассы в магазине «{store.name}»
                  </div>
                  <div className="flex justify-center py-2 bg-white rounded-xl">
                    {isSokolovOffline ? <SokolovOfflineBarcode /> : <BarcodeEan13 code={promocode.code} className="max-w-[280px]" />}
                  </div>
                  <p className="mt-2 text-[11px] text-ink/60 font-medium">
                    Покажите этот экран кассиру в магазине. Рекомендуется увеличить яркость экрана.
                  </p>
                </div>
              )}

              <div className="mt-5 space-y-3 text-xs leading-relaxed text-ink/80">
                <div>
                  <span className="font-bold text-ink block mb-1"><Icon name="clipboard" size={12} /> Полные условия акции:</span>
                  <p className="rounded-xl bg-slate-50 p-3 text-ink/70 border border-line/40 whitespace-pre-line">
                    {offer.fullTerms}
                  </p>
                </div>

                <div className="rounded-xl bg-mint/10 border border-mint/30 p-3 text-[11px] text-ink/80 space-y-1">
                  <div className="font-bold text-mint-dark flex items-center gap-1.5">
                    <Icon name="check" size={12} />
                    <span>{isSokolovOffline ? "Как получить подарок" : "Как проверить скидку"}</span>
                  </div>
                  <p className="text-ink/65 text-[10px] leading-relaxed">
                    {isSokolovOffline ? "Покажите штрихкод кассиру. Один подарок на человека; при участии в других акциях организатора — не более одного подарка в день."
                      : `Проверьте итоговую сумму заказа в корзине ${store.name} до оплаты.`}
                  </p>
                  {proofCount > 0 && (
                    <p className="text-ink/65 text-[10px] leading-relaxed font-semibold">
                      По этому коду уже подтверждено {proofCount} {pluralOrders(proofCount)}.
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-line/50 text-[11px]">
                  <div>
                    <span className="text-ink/60 block">Действует:</span>
                    <span className="font-bold text-ink">
                      {expiryLabel ? `до ${expiryLabel}` : "Срок не указан"}
                    </span>
                  </div>
                  <div>
                    <span className="text-ink/60 block">Для кого:</span>
                    <span className="font-bold text-ink">
                      {promocode.customerTypeLabel || (promocode.isFirstOrderOnly ? "Только новый клиент" : "Уточните условия акции")}
                    </span>
                  </div>
                </div>

                {affiliate.ordText && (() => {
                  const { legalText, medicalWarning } = parseOrdAndWarning(affiliate.ordText);
                  return medicalWarning ? (
                    <div className="pt-2.5 space-y-1 border-t border-line/40">
                      <div className="text-[11px] leading-relaxed text-ink/60 select-all break-words">
                        {legalText}
                      </div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-ink/80">
                        {medicalWarning}
                      </div>
                    </div>
                  ) : (
                    <div className="pt-2.5 text-[11px] leading-relaxed text-ink/60 select-all break-words border-t border-line/40">
                      {affiliate.ordText}
                    </div>
                  );
                })()}
              </div>

              <div className="mt-6 flex gap-2">
                {isSokolovOffline ? (
                  <a href={SOKOLOV_OFFLINE.imagePath} download="SOKOLOV-2ACHR8ML.gif"
                    onClick={(event) => { if (!isCouponActive(promocode.expires)) { event.preventDefault(); setExpiredAttempt(true); } }}
                    className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red w-full rounded-lg bg-red px-4 py-3.5 text-center text-sm font-bold text-white hover:bg-red-dark">
                    Сохранить штрихкод
                  </a>
                ) : <a
                  href={outgoingUrl}
                  target="_blank"
                  rel="noopener sponsored nofollow"
                  onClick={(e) => {
                    setTimeout(() => setShowDetailsModal(false), 150);
                    copyAndOpen(e, promocode.code, true);
                  }}
                  className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red w-full rounded-lg bg-red hover:bg-red-dark py-3.5 px-4 text-center text-sm font-bold text-white transition-all cursor-pointer block"
                >
                  {promocode.code
                    ? promocode.isBarcode
                      ? `Скопировать номер штрихкода (${promocode.code}) и перейти →`
                      : `Скопировать ${promocode.code} и перейти →`
                    : `Перейти в магазин →`}
                </a>}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Toast через Portal */}
      {mounted &&
        typeof document !== "undefined" &&
        toast &&
        createPortal(
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 left-4 right-4 z-[9999] mx-auto max-w-md rounded-2xl border-2 border-yellow bg-ink p-4 text-white shadow-xl sm:left-auto sm:right-6 sm:bottom-6 sm:w-[380px]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-mint text-sm font-black text-ink">
                  <Icon name="check" size={13} />
                </span>
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-mint">
                    {promocode.isBarcode
                      ? toastType === "opened"
                        ? "Штрихкод скопирован! Магазин открывается"
                        : "Штрихкод скопирован в буфер"
                      : toastType === "opened"
                        ? "Код скопирован! Магазин открывается"
                        : "Промокод скопирован в буфер"}
                  </div>
                  <div className="font-display text-base font-extrabold text-white">
                    {promocode.code || store.name}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setToast(false)}
                className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red text-xs font-bold text-white/70 hover:text-white p-1"
                aria-label="Закрыть уведомление"
              >
                <Icon name="close" size={13} />
              </button>
            </div>
            <div className="mt-2.5 border-t border-white/10 pt-2 text-xs text-white/80">
              <Icon name="bulb" size={12} />{" "}
              {isSokolovOffline
                ? "Сохраните изображение штрихкода или покажите экран кассиру SOKOLOV."
                : promocode.isBarcode
                ? `Покажите штрихкод на кассе или вставьте номер в поле промокода в ${store.name}.`
                : `Вставьте промокод в поле купона при оплате в ${store.name}.`}
            </div>
            <a
              href={telegramBotLink(`repeat_${store.slug}`)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                ymReachGoal("tg_subscribe_click", { source: "copy_toast", store: store.name });
                setToast(false);
              }}
              className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red mt-3 flex items-center justify-between gap-3 rounded-xl bg-white/10 px-3 py-2.5 text-xs transition-colors hover:bg-white/15"
            >
              <span className="flex items-center gap-2">
                <Icon name="send" size={14} />
                <span>
                  <span className="block font-bold text-white">Ждёте скидку на повторный заказ?</span>
                  <span className="block text-white/60">Уведомим в ТГ о новых кодах {store.name}</span>
                </span>
              </span>
              <span className="shrink-0 rounded-lg bg-yellow px-2.5 py-1 font-bold text-ink">Уведомить →</span>
            </a>
          </div>,
          document.body
        )}
    </article>
  );
}
