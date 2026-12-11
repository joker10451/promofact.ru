import type { Metadata } from "next";
import Header from "@/components/Header";
import Hero from "@/components/Hero";
import PopularStores from "@/components/PopularStores";
import PrioritySearchLinks from "@/components/PrioritySearchLinks";
import ExpiringDeals from "@/components/ExpiringDeals";
import SberCampaignTeasers from "@/components/SberCampaignTeasers";
import HomeOffersPreview from "@/components/HomeOffersPreview";
import HomeFinanceShowcase from "@/components/HomeFinanceShowcase";
import HomeResourcesPreview from "@/components/HomeResourcesPreview";
import CategoryPreview from "@/components/CategoryPreview";
import SeasonalSaleBanner from "@/components/SeasonalSaleBanner";
import { COLLECTIONS, getCollectionCoupons } from "@/lib/collections";
import NewsletterBox from "@/components/NewsletterBox";
import Footer from "@/components/Footer";
import JsonLd from "@/components/JsonLd";
import Reveal from "@/components/Reveal";
import { getCoupons, getStores, getUsesStats } from "@/lib/perfluence";
import { pickExpiringDeals, offerKey, isPromoHighlightEligible } from "@/lib/hotDeals";
import { buildHeroQuickIndex } from "@/lib/searchIndex";
import { isRealPromoCode } from "@/lib/dedupe";
import { withoutForbiddenTravelCoPromotion, withoutForbiddenTanukiCoPromotion, withoutForbiddenFloristBeautyCoPromotion, withoutForbiddenGroceryCoPromotion, withoutForbiddenSberAnalizyCreditCardCoPromotion } from "@/lib/publisherPlacementRules";

import { SITE_NAME, SITE_URL } from "@/lib/site";
import { getCurrentSeasonalPromo } from "@/lib/seasonalEvents";

export const revalidate = 3600; // Обновление не реже чем раз в час; клиент дополнительно скрывает истёкшие купоны.

export async function generateMetadata(): Promise<Metadata> {
  const [coupons, stores] = await Promise.all([getCoupons(), getStores()]);
  const now = new Date();
  const months = [
    "январь", "февраль", "март", "апрель", "май", "июнь",
    "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь",
  ];
  const monthRu = `${months[now.getMonth()]} ${now.getFullYear()}`;
  const title = `Промокоды и купоны на ${monthRu}: скидки в ${stores.length}+ магазинах`;
  const description = `${coupons.length}+ проверенных промокодов и акций на ${monthRu} в ${stores.length} магазинах: доставка еды и продуктов, подписки, маркетплейсы и путешествия.`;
  return {
    title,
    description,
    alternates: { canonical: SITE_URL },
    openGraph: {
      title: `${title} — ${SITE_NAME}`,
      description,
      url: SITE_URL,
    },
  };
}

export default async function Home() {
  const [coupons, stores, uses] = await Promise.all([
    getCoupons(),
    getStores(),
    getUsesStats(),
  ]);

  const proofsByCode = Object.fromEntries(uses.usesByCode);
  const proofTotal = Object.values(proofsByCode).reduce((a, b) => a + b, 0);

  // Главная — короткая витрина, а не вторая копия полноценного каталога.
  // Не повторяем горящие коды и не показываем несколько карт одного магазина.
  // Publisher restrictions: Yandex Travel cannot appear with MTS Music;
  // Tanuki cannot be featured alongside FARFOR or Ёёёёёёё/Ёбидоёби.
  const curatedCoupons = withoutForbiddenSberAnalizyCreditCardCoPromotion(withoutForbiddenGroceryCoPromotion(withoutForbiddenFloristBeautyCoPromotion(withoutForbiddenTanukiCoPromotion(withoutForbiddenTravelCoPromotion(coupons)))));
  const hotDeals = pickExpiringDeals(curatedCoupons, 4);
  const excludedOffers = new Set(hotDeals.map(offerKey));
  const excludedStores = new Set(hotDeals.map((c) => c.store.slug));
  const featuredCoupons = curatedCoupons.filter((c) => isRealPromoCode(c.promocode.code) && isPromoHighlightEligible(c) && !excludedOffers.has(offerKey(c)) && !excludedStores.has(c.store.slug))
    .filter((c, index, list) => list.findIndex((item) => item.store.slug === c.store.slug) === index)
    .slice(0, 4);

  // На первый экран отдаём только 6 популярных магазинов для быстрых кнопок;
  // живой поиск при вводе текста запрашивает /api/search, чтобы не тащить
  // сотни КБ JSON-индекса внутрь HTML главной страницы.
  const searchIndex = buildHeroQuickIndex(stores);

  const bfCol = COLLECTIONS.find((c) => c.slug === "black-friday");
  const shoppingCol = COLLECTIONS.find((c) => c.slug === "den-shopinga-11-11");
  const bfCount = bfCol ? getCollectionCoupons(bfCol, coupons).length : 73;
  const shoppingCount = shoppingCol ? getCollectionCoupons(shoppingCol, coupons).length : 18;

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: SITE_NAME,
          url: SITE_URL,
          inLanguage: "ru-RU",
          potentialAction: {
            "@type": "SearchAction",
            target: {
              "@type": "EntryPoint",
              urlTemplate: `${SITE_URL}/catalog?q={search_term_string}#catalog`,
            },
            "query-input": "required name=search_term_string",
          },
        }}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Organization",
          name: SITE_NAME,
          url: SITE_URL,
          logo: `${SITE_URL}/icon.png`,
          description: "Агрегатор проверенных промокодов, скидок и акций интернет-магазинов и сервисов доставки России.",
        }}
      />

      {/* 1. Хедер с лаконичной навигацией */}
      <Header />

      <main className="min-h-screen">
        {/* 2. Hero + ЕДИНСТВЕННЫЙ крупный поиск + Trust bar */}
        <Hero search={searchIndex} couponCount={coupons.length} proofTotal={proofTotal} seasonal={getCurrentSeasonalPromo()} />

        {/* 3. Популярные магазины в стиле Пикабу — быстрый вход по круглым брендам */}
        <div className="mx-auto max-w-7xl px-4 pt-2.5 sm:px-6 sm:pt-8">
          <Reveal>
            <PopularStores />
          </Reveal>
        </div>

        {/* Высокомаржинальные карты и кэшбэк выше в структуре главной */}
        <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 sm:pt-8">
          <Reveal>
            <HomeFinanceShowcase />
          </Reveal>
        </div>

        {/* Internal links to GSC-proven entry points; only stores with real active offers. */}
        <div className="mx-auto max-w-7xl px-4 pt-4 sm:px-6 sm:pt-6">
          <PrioritySearchLinks stores={stores} />
        </div>

        {/* Короткая витрина реальных категорий. Полный каталог открыт на /category. */}
        <div className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 sm:pt-8">
          <Reveal>
            <CategoryPreview />
          </Reveal>
        </div>

        {/* Главные сезонные распродажи (11.11 и Чёрная Пятница 2026) */}
        <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 sm:pt-8">
          <Reveal>
            <SeasonalSaleBanner blackFridayCount={bfCount} shoppingDayCount={shoppingCount} />
          </Reveal>
        </div>

        {/* 5. Скоро заканчиваются — коды с ближайшим реальным сроком, по одному от магазина.
            Раньше здесь было два блока «Спецпредложения дня» подряд. */}
        <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
          <Reveal>
            <ExpiringDeals coupons={hotDeals} />
          </Reveal>
        </div>

        <div className="mx-auto max-w-7xl px-4 py-9 sm:px-6 sm:py-12">
          <Reveal>
            <HomeOffersPreview coupons={featuredCoupons} totalCount={coupons.length} />
          </Reveal>
        </div>

        {/* Промокоды и магазины выше рекламных анонсов. Полные оригинальные макеты и
            рекламный текст находятся только на отдельных страницах кампаний. */}
        <SberCampaignTeasers />

        {/* Подробная справка, FAQ, блог и калькулятор живут на отдельных страницах. */}
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-11">
          <Reveal>
            <HomeResourcesPreview />
          </Reveal>
        </div>

        {/* Email и Telegram подписка на свежие промокоды недели */}
        <div className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 sm:pb-16">
          <Reveal>
            <NewsletterBox source="home_bottom" />
          </Reveal>
        </div>
      </main>

      {/* 13. Футер */}
      <Footer />
    </>
  );
}
