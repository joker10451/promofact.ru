import ArticleCover from "@/components/ArticleCover";
import { plural } from "@/lib/format";
import type { Metadata } from "next";
import Link from "next/link";
import { getArticles, getArticlesNewestFirst } from "@/lib/articles";
import { SITE_URL } from "@/lib/site";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import YandexAdBlock from "@/components/YandexAdBlock";

// Раз в час, а не в 12: рекламные статьи выходят по времени (publishAt),
// и с 12-часовым кэшем статья попадала в ленту Дзена с опозданием на полдня.
export const revalidate = false;

export const metadata: Metadata = {
  // Бренд добавит шаблон в layout — здесь его быть не должно.
  title: `Советы по экономии и гиды по промокодам (${getArticles().length} статей)`,
  description:
    "Практические советы и инструкции: как экономить на доставке продуктов, бронировании отелей, косметике, цветах и подписках. Рабочие промокоды и секреты шопинга.",
  alternates: { canonical: `${SITE_URL}/sovety` },
  openGraph: {
    title: `Советы по экономии и гиды по промокодам — ПромоФакт`,
    description:
      "Практические советы и инструкции: как экономить на доставке продуктов, бронировании отелей, косметике, цветах и подписках.",
    url: `${SITE_URL}/sovety`,
    type: "website",
    locale: "ru_RU",
    siteName: "ПромоФакт",
  },
};

export default function SovetyPage() {
  const articles = getArticlesNewestFirst();

  return (
    <>
      <Header />

      <main className="min-h-screen bg-paper/40 py-10 sm:py-14 border-b border-line">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <nav
            aria-label="Хлебные крошки"
            className="text-xs font-semibold text-ink/60"
          >
            <Link href="/" className="hover:text-ink transition-colors">
              Главная
            </Link>
            <span className="mx-2" aria-hidden="true">
              /
            </span>
            <span aria-current="page" className="text-ink">
              Советы по экономии
            </span>
          </nav>

          <div className="mt-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-line">
            <div>
              <h1 className="font-display text-3xl sm:text-4xl font-black leading-tight text-ink">
                Советы по экономии и шопингу
              </h1>
              <p className="mt-2 max-w-2xl text-sm sm:text-base text-ink/65 font-medium">
                {articles.length} {plural(articles.length, "инструкция", "инструкции", "инструкций")}: как применять промокоды, где искать скидки и почему код может не сработать.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <Link
                href="/collections/finansy-i-karty"
                className="inline-flex items-center rounded-lg border border-line bg-white px-3.5 py-2 text-xs font-extrabold text-ink transition-colors hover:border-red hover:text-red"
              >
                Карты 120 дней и кэшбэк →
              </Link>
              <Link
                href="/collections/black-friday"
                className="inline-flex items-center rounded-lg border border-line bg-white px-3.5 py-2 text-xs font-extrabold text-ink transition-colors hover:border-red hover:text-red"
              >
                Чёрная Пятница 2026 →
              </Link>
            </div>
          </div>

          {/* Сетка статей */}
          <div className="mt-8 grid grid-cols-1 pl-px pt-px sm:grid-cols-2 lg:grid-cols-3">
            {articles.map((a) => (
              <Link
                key={a.slug}
                href={`/sovety/${a.slug}`}
                prefetch={false}
                className="group -ml-px -mt-px flex flex-col justify-between border border-line bg-white p-6 transition-colors hover:bg-paper"
              >
                <div>
                  <ArticleCover slug={a.slug} title={a.title} related={a.related} className="mb-5 h-20 w-full" />
                  <h2 className="font-display text-base sm:text-lg font-bold leading-snug text-ink group-hover:text-red transition-colors">
                    {a.title}
                  </h2>
                  <p className="mt-3 text-xs sm:text-sm leading-relaxed text-ink/60 line-clamp-3">
                    {a.description}
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-between">
                  <span className="text-xs font-bold text-red group-hover:underline">
                    Читать статью →
                  </span>
                  {/* Вместо «Актуально» на каждой карточке — настоящая дата публикации, если она есть. */}
                  {a.published && /^\d{4}-\d{2}-\d{2}$/.test(a.published) && (
                    <time dateTime={a.published} className="text-[11px] font-semibold text-ink/60">
                      {new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: "Europe/Moscow" }).format(new Date(`${a.published}T12:00:00+03:00`))}
                    </time>
                  )}
                </div>
              </Link>
            ))}
          </div>

          {/* Рекламный блок РСЯ */}
          <YandexAdBlock
            blockId={process.env.NEXT_PUBLIC_YANDEX_CATEGORY_AD_ID || ""}
            className="my-10"
          />
        </div>
      </main>

      <Footer />
    </>
  );
}
