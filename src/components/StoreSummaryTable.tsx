"use client";

import { couponAffiliateNetwork } from "@/lib/affiliateNetwork";

import Icon from "@/components/Icon";
import { useState, useEffect } from "react";
import type { Coupon } from "@/lib/types";
import { refineOffer } from "@/lib/offerRefiner";
import { isRealPromoCode } from "@/lib/dedupe";
import { isPoizonSelection } from "@/lib/poizonSelectionOffer";
import { isCouponActive, expiryTimestamp } from "@/lib/couponExpiry";
import { getAttributedCouponHref, prepareAttributedCouponClick } from "@/lib/admitadOutboundLink";
import { ymReachGoal } from "@/components/YandexMetrika";
import { isReviewedSokolovOfflineBarcode } from "@/lib/sokolovOfflineOffer";

interface StoreSummaryTableProps {
  coupons: Coupon[];
  storeName: string;
  storeSlug: string;
  title?: string;
  subtitle?: string;
}

function TableCopyButton({
  code,
  affLink,
  onClickAffiliate,
  expires,
  noCodeLabel = "Не требуется",
}: {
  code: string;
  affLink: string;
  onClickAffiliate: (event: React.MouseEvent<HTMLAnchorElement>) => void;
  expires: string | null;
  noCodeLabel?: string;
}) {
  const [revealed, setRevealed] = useState(false);

  if (!code) {
    return (
      <span className="text-[11px] font-bold text-ink/40 italic">
        {noCodeLabel}
      </span>
    );
  }

  const maskedCode = code.length > 5 ? `${code.slice(0, 2)}••••${code.slice(-2)}` : "••••••••";

  const handleCopyAndOpen = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (!isCouponActive(expires)) { event.preventDefault(); return; }
    setRevealed(true);
    onClickAffiliate(event);
    try {
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(code);
      } else {
        const ta = document.createElement("textarea");
        ta.value = code;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
    } catch {
      // Переход по партнёрской ссылке сохраняется даже без доступа к буферу.
    }
  };

  return (
    <a
      href={affLink}
      target="_blank"
      rel="nofollow sponsored noopener"
      onClick={handleCopyAndOpen}
      title="Скопировать промокод и перейти в магазин"
      className="inline-flex items-center gap-1.5 group"
    >
      <code className="rounded-lg bg-yellow/30 border border-yellow px-2 py-1 font-mono text-xs font-extrabold text-ink tracking-wide">
        {revealed ? code : maskedCode}
      </code>
      <span
        className={`rounded-lg px-2 py-1 text-[11px] font-bold transition-all shrink-0 ${
          revealed
            ? "bg-mint text-ink shadow-2xs"
            : "bg-paper border border-line text-ink/75 group-hover:bg-ink group-hover:text-white"
        }`}
      >
        {revealed ? "Скопирован ✓" : "Открыть →"}
      </span>
    </a>
  );
}

function formatExpiryDate(coupon: Coupon): string {
  const rawExpires = coupon.promocode.expires;
  if (rawExpires) {
    try {
      const d = new Date(rawExpires);
      if (!isNaN(d.getTime())) {
        if (rawExpires.includes("T") || isPoizonSelection(coupon)) {
          return `до ${d.toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Moscow" })} МСК`;
        }
        return `до ${d.toLocaleDateString("ru-RU", { day: "numeric", month: "short", timeZone: "Europe/Moscow" })}`;
      }
    } catch {
      // fallback below
    }
  }
  // Partner does not specify a date; never fabricate the end of the month.
  return "Срок не указан";
}

export default function StoreSummaryTable({
  coupons,
  storeName,
  storeSlug,
  title,
  subtitle,
}: StoreSummaryTableProps) {
  // ISR can deliver an older HTML/RSC snapshot. Re-check the active rows on
  // hydration and precisely at each end time, even while the tab stays open.
  const [clientNow, setClientNow] = useState<number | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      const now = Date.now();
      setClientNow(now);
      let nearest = Infinity;
      for (const c of coupons || []) {
        const deadline = expiryTimestamp(c.promocode.expires);
        if (deadline >= now && deadline < nearest) nearest = deadline;
      }
      if (Number.isFinite(nearest)) timer = setTimeout(refresh, Math.min(86_400_000, Math.max(50, nearest - now + 1)));
    }
    timer = setTimeout(refresh, 0);
    return () => clearTimeout(timer);
  }, [coupons]);
  const activeCoupons = clientNow === null ? coupons : coupons.filter(c => isCouponActive(c.promocode.expires, clientNow));
  if (activeCoupons.length === 0) return null;

  const now = new Date();
  const monthYear = now.toLocaleDateString("ru-RU", { month: "long", year: "numeric" });
  const capitalizedMonthYear = monthYear.charAt(0).toUpperCase() + monthYear.slice(1);

  const headingText = title || `Сводная таблица промокодов и акций ${storeName} на ${capitalizedMonthYear}`;
  const subText = subtitle || `Сравните выгоду, минимальную сумму заказа и условия применения всех предложений.`;

  return (
    <section
      aria-label={headingText}
      className="mt-10 overflow-hidden rounded-xl border border-line bg-white"
    >
      {/* Шапка таблицы */}
      <div className="border-b border-line bg-paper/70 px-4 sm:px-6 py-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm sm:text-base font-extrabold text-ink flex items-center gap-2">
              <Icon name="chart" size={16} />
              <span>{headingText}</span>
            </h2>
            <p className="mt-0.5 text-xs text-ink/60">
              {subText}
            </p>
          </div>
          <span className="self-start sm:self-auto rounded-full bg-mint/15 border border-mint/30 px-2.5 py-0.5 text-[11px] font-bold text-mint-dark">
            Сроки из партнёрского источника
          </span>
        </div>
      </div>

      {/* Табличная часть с горизонтальным скроллом на мобильных */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] text-left text-sm border-collapse">
          <caption className="sr-only">Сравнение выгод и условий предложений {storeName}</caption>
          <thead className="border-b border-line bg-paper text-[11px] font-extrabold uppercase tracking-wider text-ink/55">
            <tr>
              <th scope="col" className="px-4 sm:px-5 py-3">Скидка / Акция</th>
              <th scope="col" className="px-4 sm:px-5 py-3">Промокод / акция</th>
              <th scope="col" className="px-4 sm:px-5 py-3">Условия</th>
              <th scope="col" className="px-4 sm:px-5 py-3">Для кого</th>
              <th scope="col" className="px-4 sm:px-5 py-3">Срок</th>
              <th scope="col" className="px-4 sm:px-5 py-3 text-right">Магазин</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {activeCoupons.map((coupon) => {
              const code = isRealPromoCode(coupon.promocode.code) ? coupon.promocode.code : "";
              const isFirst = coupon.promocode.isFirstOrderOnly;
              const refined = refineOffer(
                coupon.promocode.bonusName || "",
                coupon.promocode.terms || "",
                code,
                storeName,
                isFirst
              );

              const customerLabel = coupon.promocode.customerTypeLabel?.trim() || (isFirst ? "Первый заказ" : "Уточните условия");
              const isRepeat = /повтор|постоянн/i.test(customerLabel);
              const isOnlyNew = /перв|1-й|новым|новые/i.test(customerLabel) && !isRepeat;

              const affLink = getAttributedCouponHref(coupon, "store_summary", "store");

              return (
                <tr key={`${coupon.id}-${code}`} className="hover:bg-paper/40 transition-colors">
                  {/* 1. Скидка */}
                  <td className="px-4 sm:px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <span className="font-display font-extrabold text-ink text-sm sm:text-base">
                        {refined.discount}
                      </span>
                      {coupon.promocode.isHit && (
                        <span className="rounded-full bg-red/10 border border-red/30 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-red">
                          HIT
                        </span>
                      )}
                    </div>
                  </td>

                  {/* 2. Промокод с переходом */}
                  <td className="px-4 sm:px-5 py-3.5">
                    {isReviewedSokolovOfflineBarcode(coupon) ? (
                      <a href={`#coupon-${coupon.id}`} className="font-bold text-ink underline underline-offset-2">Показать штрихкод</a>
                    ) : <TableCopyButton
                      code={code}
                      affLink={affLink}
                      expires={coupon.promocode.expires}
                      noCodeLabel={storeSlug === "avito-puteshestviya" ? "По ссылке" : "Не требуется"}
                      onClickAffiliate={(event) => {
                        prepareAttributedCouponClick(event.currentTarget, coupon, "store_summary_code", "store");
                        ymReachGoal("affiliate_click", {
                          store: storeSlug,
                          coupon_id: coupon.id,
                          placement: "store_summary_code",
                          page_path: `/store/${storeSlug}`,
                          page_type: "store",
                          offer_type: "promo",
                          source_component: "store_summary",
                        }, couponAffiliateNetwork(coupon));
                      }}
                    />}
                  </td>

                  {/* 3. Условия */}
                  <td className="px-4 sm:px-5 py-3.5 text-xs text-ink/75 max-w-xs">
                    {refined.condition}
                  </td>

                  {/* 4. Для кого */}
                  <td className="px-4 sm:px-5 py-3.5 max-w-[220px] whitespace-normal">
                    {isOnlyNew ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-mint/15 border border-mint/40 px-2 py-0.5 text-[11px] font-bold text-mint-dark">
                        <Icon name="gift" size={14} />
                        <span>{customerLabel}</span>
                      </span>
                    ) : isRepeat ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-2 py-0.5 text-[11px] font-bold text-blue-800">
                        <Icon name="repeat" size={14} />
                        <span>{customerLabel}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-paper border border-line px-2 py-0.5 text-[11px] font-bold text-ink/65">
                        <Icon name="check" size={14} />
                        <span>{customerLabel}</span>
                      </span>
                    )}
                  </td>

                  {/* 5. Срок действия */}
                  <td className="px-4 sm:px-5 py-3.5 text-xs font-medium text-ink/60 whitespace-nowrap">
                    {formatExpiryDate(coupon)}
                  </td>

                  {/* 6. Кнопка перехода */}
                  <td className="px-4 sm:px-5 py-3.5 text-right whitespace-nowrap">
                    <a
                      href={affLink}
                       onClick={(event) => {
                        if (!isCouponActive(coupon.promocode.expires)) { event.preventDefault(); return; }
                        prepareAttributedCouponClick(event.currentTarget, coupon, "store_summary", "store");
                        ymReachGoal("affiliate_click", {
                          store: storeSlug,
                          coupon_id: coupon.id,
                          placement: "store_summary",
                          page_path: `/store/${storeSlug}`,
                          page_type: "store",
                          offer_type: code ? "promo" : "deal",
                          source_component: "store_summary",
                        }, couponAffiliateNetwork(coupon));
                      }}
                       target="_blank"
                      rel="nofollow sponsored noopener"
                      className="inline-flex items-center gap-1 rounded-md bg-red px-2.5 py-1 text-xs font-bold text-white hover:bg-red-dark transition-colors"
                    >
                      <span>В магазин</span>
                      <span>→</span>
                    </a>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
