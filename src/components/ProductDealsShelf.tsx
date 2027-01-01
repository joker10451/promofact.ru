import Link from "next/link";
import type { ProductDeal } from "@/lib/productDeals";

function formatRub(n: number): string {
  return `${n.toLocaleString("ru-RU")} ₽`;
}

export default function ProductDealsShelf({
  items,
  title = "Находки и товары со скидкой",
  subtitle = "Подборка товаров из партнёрских магазинов с прямым переходом к покупке",
  showAllLink = true,
}: {
  items: ProductDeal[];
  title?: string;
  subtitle?: string;
  showAllLink?: boolean;
}) {
  if (!items || items.length === 0) return null;

  return (
    <section aria-label={title} className="my-8 border-t border-line pt-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-lg sm:text-xl font-extrabold text-ink tracking-tight">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-1 text-xs sm:text-sm text-ink/65">{subtitle}</p>
          )}
        </div>
        {showAllLink && (
          <Link
            href="/nahodki"
            className="text-xs sm:text-sm font-bold text-red hover:underline whitespace-nowrap"
          >
            Все находки →
          </Link>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {items.map((item) => (
          <article
            key={item.id}
            className="group flex flex-col overflow-hidden rounded-xl border border-line bg-white transition-colors hover:border-ink/30"
          >
            <a
              href={item.url}
              target="_blank"
              rel="noopener nofollow sponsored"
              className="relative block aspect-square w-full overflow-hidden bg-white p-3"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.picture}
                alt={item.name}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.03]"
              />
              {item.discountPct && item.discountPct >= 5 && (
                <span className="absolute left-2.5 top-2.5 rounded-md bg-red px-2 py-0.5 text-[11px] font-extrabold text-white tabular-nums">
                  −{item.discountPct}%
                </span>
              )}
            </a>

            <div className="flex flex-1 flex-col p-3 pt-2">
              <div className="mb-1 flex items-center justify-between gap-1 text-[11px] text-ink/50">
                <span className="truncate font-semibold">
                  {item.vendor || item.merchantHost || "Партнёр"}
                </span>
                {item.merchantHost && (
                  <span className="shrink-0 truncate text-[10px] text-ink/40">
                    {item.merchantHost}
                  </span>
                )}
              </div>

              <a
                href={item.url}
                target="_blank"
                rel="noopener nofollow sponsored"
                className="line-clamp-2 text-xs sm:text-sm font-bold leading-snug text-ink hover:text-red transition-colors"
              >
                {item.name}
              </a>

              <div className="mt-auto pt-3">
                <div className="flex items-baseline gap-2">
                  <span className="font-display text-base sm:text-lg font-extrabold text-ink tabular-nums">
                    {formatRub(item.price)}
                  </span>
                  {item.oldPrice && item.oldPrice > item.price && (
                    <span className="text-xs text-ink/40 line-through tabular-nums">
                      {formatRub(item.oldPrice)}
                    </span>
                  )}
                </div>

                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener nofollow sponsored"
                  className="mt-2.5 flex min-h-[38px] w-full items-center justify-center rounded-lg bg-ink px-3 py-2 text-xs font-extrabold text-white transition-colors hover:bg-red"
                >
                  Перейти к товару →
                </a>

                <p
                  className="mt-2 line-clamp-1 text-[10px] text-ink/40"
                  title={item.ordText}
                >
                  {item.ordText}
                </p>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
