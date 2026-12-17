"use client";

import { couponAffiliateNetwork } from "@/lib/affiliateNetwork";

import Icon from "@/components/Icon";
import { nbspMoney } from "@/lib/format";
import { useState } from "react";
import StoreLogo from "@/components/StoreLogo";
import { ymReachGoal } from "@/components/YandexMetrika";
import { homeCouponAnalyticsContext } from "@/lib/homeCouponAnalyticsContext";
import type { Coupon } from "@/lib/types";
import { expiryTimestamp, isCouponActive } from "@/lib/couponExpiry";
import { useCouponClock } from "@/lib/useCouponClock";
import { getAttributedCouponHref, prepareAttributedCouponClick } from "@/lib/admitadOutboundLink";

interface ExpiringDealsProps {
  /** Уже отобранные купоны — см. pickExpiringDeals: ближайший срок, по одному от магазина. */
  coupons: Coupon[];
}

const MONTHS = [
  "января", "февраля", "марта", "апреля", "мая", "июня",
  "июля", "августа", "сентября", "октября", "ноября", "декабря",
];

/** Срок действия словами и сколько дней осталось — по реальной дате кода. */
function expiryLabel(expires: string | null): { text: string; urgent: boolean } | null {
  if (!expires) return null;
  // Some Perfluence offers specify 00:59, not 23:59 on their final day.
  // Respect that clock time instead of appending another time to a full ISO date.
  const end = expiryTimestamp(expires);
  if (!Number.isFinite(end) || end < Date.now()) return null;
  const [y, m, d] = expires.slice(0, 10).split("-").map(Number);
  const moscowNow = new Date(Date.now() + 3 * 60 * 60 * 1000);
  const todayUtc = Date.UTC(moscowNow.getUTCFullYear(), moscowNow.getUTCMonth(), moscowNow.getUTCDate());
  const expiryUtc = Date.UTC(y, m - 1, d);
  const days = Math.ceil((expiryUtc - todayUtc) / 86400000);
  const date = `до ${d} ${MONTHS[m - 1] ?? ""}${y !== moscowNow.getUTCFullYear() ? ` ${y}` : ""}`;
  if (days <= 0) return { text: `${date} · последний день`, urgent: true };
  if (days <= 3) return { text: `${date} · осталось ${days} дн.`, urgent: true };
  return { text: date, urgent: false };
}

/**
 * «Скоро заканчиваются» — промокоды с ближайшим сроком действия.
 *
 * Раньше блок назывался «Спецпредложения дня», дублировал соседний блок с тем же
 * названием и показывал таймер «до сгорания», который отсчитывал время до
 * полуночи, хотя коды действуют до конца месяца. Теперь у каждой карточки её
 * собственный срок, а маркировка рекламы стоит рядом со ссылкой, как требует
 * закон о рекламе.
 */
export default function ExpiringDeals({ coupons }: ExpiringDealsProps) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  // Recheck the cached SSR selection after hydration and as Moscow-time expiry passes.
  const now = useCouponClock();
  const visibleCoupons = now === null ? coupons : coupons.filter((c) => isCouponActive(c.promocode.expires, now));

  const copy = async (coupon: Coupon) => {
    if (!isCouponActive(coupon.promocode.expires)) return;
    const code = coupon.promocode.code;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2500);
      // The homepage must participate in the SAME copy funnel as CouponTicket.
      ymReachGoal("copy_code", homeCouponAnalyticsContext(coupon, "expiring_deals"));
      // Keep the historical dashboard goal during migration.
      ymReachGoal("expiring_deal_copy", { store: coupon.store.name });
    } catch {}
  };

  if (visibleCoupons.length === 0) return null;

  return (
    <section id="expiring" aria-label="Скоро заканчиваются" className="scroll-mt-24 border-t border-line pt-6 sm:pt-8">
      <div>
        <h2 className="font-display text-xl font-extrabold text-ink sm:text-2xl">
          Скоро заканчиваются
        </h2>
        <p className="mt-1 text-sm font-medium text-ink/60">
          Ближайшие сроки окончания — по одному коду от магазина.
        </p>
      </div>

      <div className="mt-5 grid grid-cols-1 pl-px pt-px sm:grid-cols-2 lg:grid-cols-4">
        {visibleCoupons.map((coupon) => {
          const isCopied = copiedCode === coupon.promocode.code;
          const expiry = expiryLabel(coupon.promocode.expires);
          return (
            <div
              key={`${coupon.store.slug}-${coupon.promocode.code}`}
              className="group relative -ml-px -mt-px flex flex-col justify-between border border-line bg-white p-4"
            >
              <div>
                <div className="flex items-center gap-2 min-w-0">
                  <StoreLogo
                    slug={coupon.store.slug}
                    name={coupon.store.name}
                    logo={coupon.store.logo}
                    size={28}
                    className="h-7 w-7 shrink-0 rounded-md object-contain border border-line p-0.5"
                  />
                  <span className="truncate text-xs font-extrabold text-ink/70">{coupon.store.name}</span>
                </div>

                <div className="mt-3 font-display text-sm font-black leading-snug text-ink line-clamp-2">
                  {nbspMoney(coupon.promocode.bonusName ?? "")}
                </div>

                {expiry && (
                  <div
                    className={`mt-2 inline-flex text-[11px] font-bold tabular-nums ${
                      expiry.urgent ? "text-red" : "text-ink/60"
                    }`}
                  >
                    {expiry.text}
                  </div>
                )}
              </div>

              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between rounded-lg border border-dashed border-ink/30 bg-paper p-1.5">
                  <code className="truncate px-2 font-mono text-xs font-bold text-ink">{coupon.promocode.code}</code>
                  <button
                    type="button"
                    onClick={() => copy(coupon)}
                    className={`focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      isCopied ? "bg-mint-dark text-white" : "border border-line bg-white text-ink hover:border-ink/40"
                    }`}
                  aria-label={isCopied ? "Промокод скопирован" : `Скопировать промокод ${coupon.store.name}`}
                  >
                    {isCopied ? <Icon name="check" size={12} /> : "Скопировать"}
                  </button>
                </div>

                <a
                  href={getAttributedCouponHref(coupon, "expiring_deal", "home")}
                  target="_blank"
                  rel="nofollow sponsored noopener"
                  onClick={(event) => {
                     if (!isCouponActive(coupon.promocode.expires)) {
                       event.preventDefault();
                       return;
                     }
                     prepareAttributedCouponClick(event.currentTarget, coupon, "expiring_deal", "home");
                     // A direct affiliate click; do not count it as an internal navigation.
                     ymReachGoal("affiliate_click", homeCouponAnalyticsContext(coupon, "expiring_deals"), couponAffiliateNetwork(coupon));
                     ymReachGoal("click_expiring_store", { store: coupon.store.name });
                   }}
                  className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red block w-full rounded-lg bg-ink py-2 text-center text-xs font-bold text-white transition-colors hover:bg-red"
                >
                  В магазин →
                </a>

                <p className="min-h-[3.5rem] text-[10px] leading-snug text-ink/60">
                  {coupon.affiliate.ordText || "\u00A0"}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
