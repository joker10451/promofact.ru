"use client";

import { useMemo, useState } from "react";
import StoreIntentTabs, { type IntentFilter } from "@/components/StoreIntentTabs";
import CouponTicket from "@/components/CouponTicket";
import type { Coupon } from "@/lib/types";
import { isCouponActive, expiryTimestamp } from "@/lib/couponExpiry";
import { getCouponAudience } from "@/lib/storeCouponAudience";
import { isRealPromoCode } from "@/lib/dedupe";
import { useCouponClock } from "@/lib/useCouponClock";

type CategorySortOrder = "recommended" | "discount" | "expiring";

interface CategoryCouponBrowserProps {
  coupons: Coupon[];
  proofsByCode: Record<string, number>;
  proofsByStore: Record<number, number>;
}

function extractDiscountValue(bonusName: string | null | undefined): number {
  const text = bonusName ?? "";
  const pctMatch = text.match(/(\d+)\s*%/);
  if (pctMatch) return parseInt(pctMatch[1], 10) * 100;
  const rubMatch = text.match(/(\d+[\s\d]*)\s*₽/);
  if (rubMatch) return parseInt(rubMatch[1].replace(/\s/g, ""), 10);
  return 0;
}

export default function CategoryCouponBrowser({
  coupons,
  proofsByCode,
  proofsByStore,
}: CategoryCouponBrowserProps) {
  const [activeFilter, setActiveFilter] = useState<IntentFilter>("all");
  const [sortBy, setSortBy] = useState<CategorySortOrder>("recommended");
  const clientNow = useCouponClock();

  const activeCoupons = useMemo(
    () =>
      clientNow === null
        ? coupons
        : coupons.filter((c) => isCouponActive(c.promocode.expires, clientNow)),
    [coupons, clientNow],
  );

  const buckets = useMemo(() => {
    const withCode: Coupon[] = [];
    const dealsOnly: Coupon[] = [];
    const delivery: Coupon[] = [];
    const firstOrder: Coupon[] = [];
    const repeatOrder: Coupon[] = [];
    const universal: Coupon[] = [];
    const unknown: Coupon[] = [];

    for (const c of activeCoupons) {
      if (isRealPromoCode(c.promocode.code) && !c.promocode.isBarcode) {
        withCode.push(c);
      } else {
        dealsOnly.push(c);
      }
      if (/бесплатн\w*\s+достав|доставк/i.test(`${c.promocode.bonusName || ""} ${c.promocode.terms || ""}`)) {
        delivery.push(c);
      }
      const audience = getCouponAudience(c.promocode);
      if (audience === "first-order") firstOrder.push(c);
      else if (audience === "repeat-order") repeatOrder.push(c);
      else if (audience === "universal") universal.push(c);
      else if (audience === "unknown") unknown.push(c);
    }

    return { withCode, dealsOnly, delivery, firstOrder, repeatOrder, universal, unknown };
  }, [activeCoupons]);

  const visibleCoupons = useMemo(() => {
    let base: Coupon[];
    switch (activeFilter) {
      case "with-code":
        base = buckets.withCode;
        break;
      case "deals-only":
        base = buckets.dealsOnly;
        break;
      case "first-order":
        base = buckets.firstOrder;
        break;
      case "repeat-order":
        base = buckets.repeatOrder;
        break;
      case "delivery":
        base = buckets.delivery;
        break;
      case "universal":
        base = buckets.universal;
        break;
      case "unknown":
        base = buckets.unknown;
        break;
      default:
        base = activeCoupons;
    }

    if (sortBy === "recommended") return base;
    if (sortBy === "discount") {
      return [...base].sort(
        (a, b) => extractDiscountValue(b.promocode.bonusName) - extractDiscountValue(a.promocode.bonusName),
      );
    }
    return [...base].sort(
      (a, b) => expiryTimestamp(a.promocode.expires) - expiryTimestamp(b.promocode.expires),
    );
  }, [activeCoupons, activeFilter, buckets, sortBy]);

  return (
    <div className="mt-8">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <StoreIntentTabs
            activeTab={activeFilter}
            allCount={activeCoupons.length}
            withCodeCount={buckets.withCode.length}
            dealsOnlyCount={buckets.dealsOnly.length}
            firstCount={buckets.firstOrder.length}
            repeatCount={buckets.repeatOrder.length}
            deliveryCount={buckets.delivery.length}
            universalCount={buckets.universal.length}
            unknownCount={buckets.unknown.length}
            onTabChange={setActiveFilter}
          />
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold text-ink/65 shrink-0">
          <span>Сортировка:</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as CategorySortOrder)}
            className="rounded-xl border border-line bg-white px-3 py-2 text-xs font-bold text-ink focus:border-ink focus:outline-none"
          >
            <option value="recommended">По популярности</option>
            <option value="discount">По размеру скидки</option>
            <option value="expiring">Скоро истекают</option>
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {visibleCoupons.map((coupon) => (
          <CouponTicket
            key={`${coupon.id}-${coupon.promocode.code}`}
            coupon={coupon}
            placement="category_coupon"
            proofCount={proofsByCode[coupon.promocode.code] ?? 0}
            storeProofCount={proofsByStore[coupon.store.id] ?? 0}
          />
        ))}
      </div>
    </div>
  );
}
