import type { GeoFaqItem } from "@/lib/geoFaq";

/**
 * Видимый аккордеон вопросов. Рендерится из того же массива, что и FAQPage,
 * поэтому разметка и текст на странице не могут разойтись.
 * Работает без JS: нативный <details> раскрывается браузером.
 */
export default function FaqList({
  items,
  title,
  ariaLabel = "Частые вопросы",
}: {
  items: readonly GeoFaqItem[];
  title: string;
  ariaLabel?: string;
}) {
  if (items.length === 0) return null;
  return (
    <section className="mt-12 max-w-3xl" aria-label={ariaLabel}>
      <h2 className="font-display text-xl font-extrabold text-ink">{title}</h2>
      <div className="mt-5 space-y-3">
        {items.map((item) => (
          <details
            key={item.q}
            className="group rounded-2xl border border-line bg-white p-4 transition-colors open:border-ink/20"
          >
            <summary className="flex cursor-pointer items-center justify-between gap-4 font-display text-sm font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red/40 focus-visible:ring-offset-2 rounded-md">
              {item.q}
              <span className="shrink-0 text-xs text-ink/40 transition-transform group-open:rotate-180" aria-hidden="true">
                ▼
              </span>
            </summary>
            <p className="mt-3 border-t border-line/60 pt-3 text-xs leading-relaxed text-ink/70 sm:text-sm">
              {item.a}
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}
