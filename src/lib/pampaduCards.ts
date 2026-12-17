import pampaduOffersData from "@/data/pampadu-offers.json";
import { STABLE_STORES } from "@/lib/stableStores";
import { isCouponActive } from "@/lib/couponExpiry";
import type { FinanceComparisonCard } from "@/components/FinanceComparisonHub";

/**
 * Собирает активные банковские карты из реестра Pampadu, отсортированные по
 * серверному рейтингу (cpaRub не попадает в клиентские пропсы).
 */
export function getFinanceComparisonCards(now = Date.now()): FinanceComparisonCard[] {
  return [...pampaduOffersData.offers]
    .filter((o) => isCouponActive(o.expires, now))
    .sort((a, b) => (b.cpaRub ?? 0) - (a.cpaRub ?? 0))
    .map((o) => {
      const meta = STABLE_STORES[o.storeSlug];
      return {
        id: o.id,
        affiliateNetwork: "pampadu",
        storeSlug: o.storeSlug,
        bankName: meta?.name ?? o.storeSlug,
        logo: meta?.logo ?? null,
        site: meta?.site ?? "#",
        productType:
          o.productType === "debit" ||
          o.productType === "installment" ||
          o.productType === "rko" ||
          o.productType === "loan"
            ? o.productType
            : "credit",
        bonusName: o.bonusName,
        graceDays: o.graceDays || "Условия банка",
        limitLabel: o.limitLabel || "Уточняйте лимит",
        cashbackLabel: o.cashbackLabel || "Бонусы банка",
        serviceFee: o.serviceFee || "От 0 ₽",
        customerTypeLabel: o.customerTypeLabel || "Карта",
        link: o.link,
        ordText: o.ordText,
      };
    });
}
