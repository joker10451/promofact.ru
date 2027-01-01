import type { Metadata } from "next";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Breadcrumbs from "@/components/Breadcrumbs";
import JsonLd from "@/components/JsonLd";
import ProductDealsShelf from "@/components/ProductDealsShelf";
import { getProductDealsByTheme, getProductThemes } from "@/lib/productDeals";
import { SITE_NAME, SITE_URL } from "@/lib/site";

export const revalidate = false;

export const metadata: Metadata = {
  title: "Находки и товары со скидкой",
  description: `Подборка товаров со скидками и актуальными ценами из партнёрских магазинов на ${SITE_NAME}: электроника, дом, косметика, кофе, спорт и подарки.`,
  alternates: { canonical: `${SITE_URL}/nahodki` },
  openGraph: {
    title: `Находки и товары со скидкой — ${SITE_NAME}`,
    description: "Актуальные товарные подборки с прямым переходом в проверенные интернет-магазины.",
    url: `${SITE_URL}/nahodki`,
    type: "website",
  },
};

export default function NahodkiPage() {
  const themes = getProductThemes();

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Главная", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Находки со скидкой", item: `${SITE_URL}/nahodki` },
    ],
  };

  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
        <JsonLd data={breadcrumbJsonLd} />
        <Breadcrumbs
          items={[
            { label: "Главная", href: "/" },
            { label: "Находки со скидкой" },
          ]}
        />

        <div className="mt-4 max-w-3xl">
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-ink">
            Находки и товары со скидкой
          </h1>
          <p className="mt-2 text-sm sm:text-base text-ink/70 leading-relaxed">
            Витрина популярных товаров из партнёрских интернет-магазинов с актуальными ценами и
            прямым переходом к оформлению. Обновляется автоматически.
          </p>
        </div>

        {/* Быстрая навигация по темам */}
        <nav aria-label="Разделы находок" className="mt-5 flex flex-wrap gap-2">
          {themes.map((t) => (
            <a
              key={t.id}
              href={`#theme-${t.id}`}
              className="rounded-lg border border-line bg-white px-3.5 py-2 text-xs sm:text-sm font-bold text-ink transition-colors hover:border-ink/40 hover:text-red"
            >
              {t.label}
            </a>
          ))}
          <Link
            href="/promokody"
            className="rounded-lg bg-red/10 px-3.5 py-2 text-xs sm:text-sm font-bold text-red transition-colors hover:bg-red/15"
          >
            Все промокоды →
          </Link>
        </nav>

        <div className="mt-4">
          {themes.map((theme) => {
            const items = getProductDealsByTheme(theme.id);
            if (items.length === 0) return null;
            return (
              <div key={theme.id} id={`theme-${theme.id}`} className="scroll-mt-24">
                <ProductDealsShelf
                  items={items}
                  title={theme.label}
                  subtitle=""
                  showAllLink={false}
                />
              </div>
            );
          })}
        </div>
      </main>
      <Footer />
    </>
  );
}
