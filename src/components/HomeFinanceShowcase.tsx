import HomeFinanceTabs from "@/components/HomeFinanceTabs";
import { getFinanceComparisonCards } from "@/lib/pampaduCards";
import type { FinanceComparisonCard } from "@/components/FinanceComparisonHub";

function pickDistinctBanks(cards: FinanceComparisonCard[], limit = 4): FinanceComparisonCard[] {
  const selected: FinanceComparisonCard[] = [];
  const seenBanks = new Set<string>();
  for (const item of cards) {
    if (seenBanks.has(item.storeSlug)) continue;
    seenBanks.add(item.storeSlug);
    selected.push(item);
    if (selected.length === limit) break;
  }
  return selected;
}

/**
 * Витрина высокодоходных банковских карт на главной странице.
 * Серверный компонент: ранжирование и отбор идут на сервере, ставка `cpaRub`
 * никогда не попадает в клиентский bundle и DOM.
 */
export default function HomeFinanceShowcase() {
  const ranked = getFinanceComparisonCards().filter(
    (c) => c.productType === "credit" || c.productType === "debit" || c.productType === "installment",
  );
  if (ranked.length === 0) return null;

  const allCards = pickDistinctBanks(ranked);
  const creditCards = pickDistinctBanks(
    ranked.filter((c) => c.productType === "credit" || c.productType === "installment"),
  );
  const debitCards = pickDistinctBanks(ranked.filter((c) => c.productType === "debit"));

  return (
    <section aria-labelledby="home-finance-heading" className="border-t border-line pt-7 sm:pt-9">
      <div className="mb-4">
        <span className="inline-flex items-center rounded bg-ink px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-yellow">
          Финансы и кэшбэк
        </span>
        <h2 id="home-finance-heading" className="mt-2 font-display text-xl font-extrabold text-ink sm:text-2xl">
          Карты с рассрочкой 0% и кэшбэком на покупки
        </h2>
        <p className="mt-1 text-xs text-ink/65 sm:text-sm">
          Бесплатное обслуживание и длинный беспроцентный период — суммируются с промокодами магазинов
        </p>
      </div>

      <HomeFinanceTabs
        allCards={allCards}
        creditCards={creditCards}
        debitCards={debitCards}
        totalCount={ranked.length}
      />
    </section>
  );
}
