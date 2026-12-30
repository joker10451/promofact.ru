"use client";

import { useState } from "react";
import Link from "next/link";
import StoreLogo from "@/components/StoreLogo";
import TrackedAffiliateLink from "@/components/TrackedAffiliateLink";
import type { FinanceComparisonCard } from "@/components/FinanceComparisonHub";

type HomeFinanceTab = "all" | "credit" | "debit";

interface HomeFinanceTabsProps {
  allCards: FinanceComparisonCard[];
  creditCards: FinanceComparisonCard[];
  debitCards: FinanceComparisonCard[];
  totalCount: number;
}

export default function HomeFinanceTabs({
  allCards,
  creditCards,
  debitCards,
  totalCount,
}: HomeFinanceTabsProps) {
  const [tab, setTab] = useState<HomeFinanceTab>("all");

  const cards =
    tab === "credit" ? creditCards : tab === "debit" ? debitCards : allCards;

  const btnCls = (active: boolean) =>
    `inline-flex items-center rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
      active
        ? "border-ink bg-ink text-white"
        : "border-line bg-white text-ink/75 hover:border-ink/40 hover:text-ink"
    }`;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setTab("all")} className={btnCls(tab === "all")}>
            Топ карты
          </button>
          {creditCards.length > 0 && (
            <button type="button" onClick={() => setTab("credit")} className={btnCls(tab === "credit")}>
              Кредитные и рассрочка
            </button>
          )}
          {debitCards.length > 0 && (
            <button type="button" onClick={() => setTab("debit")} className={btnCls(tab === "debit")}>
              Дебетовые с кэшбэком
            </button>
          )}
        </div>

        <Link
          href="/category/finansy"
          className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-red hover:underline shrink-0"
        >
          <span>Сравнить все {totalCount} карт</span>
          <span aria-hidden="true">→</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <article
            key={card.id}
            className="flex min-w-0 flex-col justify-between rounded-xl border border-line bg-white p-4 transition-colors hover:border-ink/40"
          >
            <div>
              <div>
                <span className="inline-block rounded-md bg-paper px-2 py-0.5 text-[10px] font-bold text-ink/70">
                  {card.customerTypeLabel || "Карта"}
                </span>
                <Link
                  href={`/store/${card.storeSlug}`}
                  prefetch={false}
                  className="mt-2 flex min-w-0 items-center gap-2.5 group"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line/70 bg-white p-1.5">
                    <StoreLogo
                      slug={card.storeSlug}
                      name={card.bankName}
                      logo={card.logo}
                      site={card.site}
                      size={32}
                    />
                  </div>
                  <span className="font-display text-[13px] font-extrabold leading-tight text-ink group-hover:text-red transition-colors">
                    {card.bankName}
                  </span>
                </Link>
              </div>

              <h3 className="mt-2.5 text-sm font-bold leading-snug text-ink line-clamp-2">
                {card.bonusName}
              </h3>

              <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-lg bg-paper/70 p-2.5 text-[11px]">
                <div className="min-w-0">
                  <span className="block text-ink/50">Условие</span>
                  <span className="block truncate font-bold text-ink">{card.graceDays || "0% / Грейс"}</span>
                </div>
                <div className="min-w-0">
                  <span className="block text-ink/50">Обслуживание</span>
                  <span className="block truncate font-bold text-mint-dark">{card.serviceFee || "0 ₽"}</span>
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              <TrackedAffiliateLink
                href={card.link}
                storeSlug={card.storeSlug}
                couponId={card.id}
                affiliateNetwork={card.affiliateNetwork}
                placement="home_finance"
                pageType="home"
                sourceComponent="home_finance_showcase"
                className="flex min-h-[42px] w-full items-center justify-center rounded-lg bg-red px-3.5 py-2 text-xs font-extrabold text-white transition-colors hover:bg-red-dark"
              >
                Оформить карту →
              </TrackedAffiliateLink>

              <p className="break-words text-[10px] leading-relaxed text-ink/55">
                {card.ordText}
              </p>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
