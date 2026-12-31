import { isReviewedSokolovOfflineBarcode, SOKOLOV_OFFLINE } from "@/lib/sokolovOfflineOffer";
import { canonicalCategorySlug } from "@/lib/categoryTaxonomy";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Icon from "@/components/Icon";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isPausedPublisherStore } from "@/lib/publisherPauses";
import PromoBanner from "@/components/PromoBanner";
import { getActivePromoBanners } from "@/lib/promoBanners";
import HowToApply from "@/components/HowToApply";
import JsonLd from "@/components/JsonLd";
import OtherStores from "@/components/OtherStores";
import YandexAdBlock from "@/components/YandexAdBlock";
import { isAdAllowedOnPath } from "@/lib/adPlacements";
import StoreLogo from "@/components/StoreLogo";
import StoreCouponBrowser from "@/components/StoreCouponBrowser";
import Dec19FlashOfferCard from "@/components/Dec19FlashOfferCard";
import StoreSummaryTable from "@/components/StoreSummaryTable";
import Breadcrumbs from "@/components/Breadcrumbs";
import { getAllStores, getUsesStats } from "@/lib/perfluence";
import { withDec16SitePlacement, withReviewedAshanSitePlacement, withReviewedVkusVillSitePlacement } from "@/lib/perfluenceDec16SitePlacements";
import { buildStoreArticle, buildStoreDescription } from "@/lib/storeSeoContent";
import { isProtectedStoreCode, toStoreSeoOffer, withoutProtectedStoreCode } from "@/lib/storeCodeVisibility";
import { getStoreBuyerGuide } from "@/lib/storeBuyerGuides";
import { getMaxVerifiedDiscount, hasGiftOffer } from "@/lib/storeDiscount";
import { getStoreExtra, hasActiveRequiredCoupons } from "@/lib/storeExtras";
import { getArticles } from "@/lib/articles";
import { getOfferSchema, getOfferDisplayName, getStoreAggregateOfferSchema } from "@/lib/seoOfferSchema";
import { isRealPromoCode } from "@/lib/dedupe";
import { formatStoreOfferTitle, formatPriorityStoreTitle, getStoreHeadlineOfferCounts, formatStoreOfferCounts } from "@/lib/storeOfferHeadline";
import { getCouponAudience } from "@/lib/storeCouponAudience";
import { isNationwideRegion } from "@/lib/geoIndexing";
import type { Coupon } from "@/lib/types";
import { CHANNELS, SITE_NAME, SITE_URL, telegramBotLink } from "@/lib/site";
import { isStoreIndexable, isStoreCatalogIndexable } from "@/lib/storeIndexing";

// New site-scoped Admitad stores arrive after deployment. Do not 404 on
// slugs absent from generateStaticParams at build time.
export const dynamicParams = true;
export const revalidate = 3600;

export async function generateStaticParams() {
  try {
    const stores = await getAllStores();
    if (stores.length > 0) return stores.map((store) => ({ slug: store.slug }));
    console.error(
      "[build] fetchCoupons пуст — /store и /category не сгенерированы; проверь PERFLUENCE_WIDGET_URL в build-окружении",
    );
  } catch (e) {
    console.error(
      "[build] ошибка fetchCoupons при генерации /store; проверь PERFLUENCE_WIDGET_URL в build-окружении",
      e,
    );
  }
  return [];
}

function getCapitalizedMonthYear(): string {
  const now = new Date();
  const months = [
    "Январь", "Февраль", "Март", "Апрель", "Май", "Июнь",
    "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"
  ];
  return `${months[now.getMonth()]} ${now.getFullYear()}`;
}

function getMonthRuPrep(): string {
  const now = new Date();
  const monthsPrep = [
    "январь", "февраль", "март", "апрель", "май", "июнь",
    "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"
  ];
  return `${monthsPrep[now.getMonth()]} ${now.getFullYear()}`;
}

// Даты фиксируем на уровне модуля — стабильны для SSR и клиента
const TODAY_RU = new Date().toLocaleDateString("ru-RU", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

const DODO_STORE = "dodo-pizza";
const DODO_OFFER_HELP =
  "Сначала проверьте город и тип заказа. В карточке промокода указаны ограничения, минимальная сумма и срок, если их сообщил партнёр.";

function getDodoPromoTitle(slug: string, coupons: Coupon[]): string | null {
  if (slug !== DODO_STORE) return null;
  const codes = coupons.filter(({ promocode }) =>
    !promocode.isBarcode && isRealPromoCode(promocode.code, promocode.group)
  );
  if (!codes.length) return null;
  const audiences = new Set(codes.map(({ promocode }) => getCouponAudience(promocode)));
  const hasFirst = audiences.has("first-order") || audiences.has("universal");
  const hasRepeat = audiences.has("repeat-order") || audiences.has("universal");
  const suffix = hasFirst && hasRepeat
    ? ": на первый и повторный заказ"
    : hasFirst ? ": на первый заказ" : hasRepeat ? ": на повторный заказ" : "";
  return `Промокоды Додо Пиццы${suffix}`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  if (isPausedPublisherStore(slug)) notFound();
  const stores = await getAllStores();
  const baseStore = stores.find((s) => s.slug === slug);
  if (!baseStore) return {};
  const store = withReviewedVkusVillSitePlacement(withReviewedAshanSitePlacement(withDec16SitePlacement(baseStore)));
  const pageUrl = `${SITE_URL}/store/${slug}`;
  const n = store.coupons.length;
  const { codes: realCodeCount, codeFree: codeFreeCount, barcodes: barcodeCount } = getStoreHeadlineOfferCounts(store.coupons);
  // KASSIR.RU percentages apply to different bases; do not aggregate them.
  const maxDisc = slug === "kassir-ru" ? null : getMaxVerifiedDiscount(store.coupons);
  const hasGift = hasGiftOffer(store.coupons);
  const monthYear = getCapitalizedMonthYear();
  const monthRu = getMonthRuPrep();
  const storeExtra = getStoreExtra(slug);

  // Кастомные SEO-метаданные с конкретными условиями разрешено применять ТОЛЬКО если
  // все требуемые промокоды действительно активны (не истекли) среди купонов магазина,
  // а при отсутствии купонов кастомный оффер-заголовок не используется.
  const useCustomMetadata = n > 0 && hasActiveRequiredCoupons(storeExtra, store.coupons);

  // Бренд к заголовку добавляет шаблон в layout («%s — ПромоФакт»), поэтому
  // сам заголовок его не содержит — иначе в выдаче получалось «… | ПромоФакт
  // — ПромоФакт». А вот в OpenGraph и Twitter шаблон не применяется, туда
  // бренд подставляем явно.
  const priorityTitle = formatPriorityStoreTitle({
    slug, month: monthRu, codes: realCodeCount, codeFree: codeFreeCount,
  });
  const dodoTitle = getDodoPromoTitle(slug, store.coupons);
  const rawTitle = dodoTitle ?? (useCustomMetadata && storeExtra?.customTitle
    ? storeExtra.customTitle(monthRu, monthYear)
    : priorityTitle) ?? (n > 0
      ? formatStoreOfferTitle({
          name: store.name,
          month: monthRu,
          codes: realCodeCount,
          codeFree: codeFreeCount,
          barcodes: barcodeCount,
          maxDiscount: maxDisc,
          searchBrandPromo: slug === "tasty-coffee",
        })
      : `Скидки и акции ${store.name} на ${monthYear}`);
  const seoOffers = store.coupons.map(toStoreSeoOffer);
  const title = seoOffers.reduce(withoutProtectedStoreCode, rawTitle);
  const titleWithBrand = `${title} | ${SITE_NAME}`;
  const rawDescription =
    n === 1 && isReviewedSokolovOfflineBarcode(store.coupons[0]) ? "Бесплатная подвеска SOKOLOV по штрихкоду на кассе магазина. Один подарок на человека. Сохраните штрихкод и проверьте срок действия." : dodoTitle ? DODO_OFFER_HELP : useCustomMetadata && storeExtra?.customDescription
      ? storeExtra.customDescription(monthRu, monthYear)
      : buildStoreDescription({
          name: store.name,
          category: store.category,
          categorySlug: store.categorySlug,
          about: store.about,
          conditions: store.conditions,
          coupons: store.coupons.map(toStoreSeoOffer),
          couponCount: n,
          maxDiscount: maxDisc,
           hasGiftOffer: hasGift,
          isFirstOrder: store.coupons.some((c) => c.promocode.isFirstOrderOnly),
          activeBloggers: store.activeBloggers,
          monthYear,
          monthRu,
          todayRu: TODAY_RU,
        });

  const description = seoOffers.reduce(withoutProtectedStoreCode, rawDescription);

  // Безопасное усечение Description по границе предложения или слова без обрезания на полуслове
  const safeOgDescription = (() => {
    if (description.length <= 160) return description;
    const truncated = description.slice(0, 160);
    const lastPunct = Math.max(truncated.lastIndexOf(". "), truncated.lastIndexOf("! "), truncated.lastIndexOf("? "));
    if (lastPunct > 50) return truncated.slice(0, lastPunct + 1).trim();
    const lastSpace = truncated.lastIndexOf(" ");
    if (lastSpace > 50) return truncated.slice(0, lastSpace).trim();
    return truncated.trim();
  })();

  const og = {
    title: titleWithBrand,
    description: safeOgDescription,
    url: pageUrl,
    type: "website" as const,
    locale: "ru_RU",
    siteName: SITE_NAME,
    images: [
      {
        url: `${SITE_URL}/og-image.png`,
        width: 1200,
        height: 630,
        alt: `Промокоды ${store.name} — ${SITE_NAME}`,
      },
    ],
  };
  return {
    title,
    description: safeOgDescription,
    alternates: { canonical: pageUrl },
    robots: {
      index: isStoreIndexable(slug, n) && isStoreCatalogIndexable(store),
      follow: true,
    },
    openGraph: og,
    twitter: {
      card: store.logo ? "summary_large_image" : "summary",
      title: titleWithBrand,
      description: safeOgDescription,
      images: store.logo ? [store.logo] : undefined,
    },
  };
}

export default async function StorePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (isPausedPublisherStore(slug)) notFound();
  const [stores, uses] = await Promise.all([getAllStores(), getUsesStats()]);
  const baseStore = stores.find((s) => s.slug === slug);
  if (!baseStore) notFound();
  const store = withReviewedVkusVillSitePlacement(withReviewedAshanSitePlacement(withDec16SitePlacement(baseStore)));

  const pageUrl = `${SITE_URL}/store/${slug}`;
  const { codes: realCodeCount, codeFree: codeFreeCount, barcodes: barcodeCount } = getStoreHeadlineOfferCounts(store.coupons);
  const offerCountLabel = formatStoreOfferCounts(realCodeCount, codeFreeCount, barcodeCount);
  const sokolovOnly = store.coupons.length === 1 && isReviewedSokolovOfflineBarcode(store.coupons[0]);
  const dodoTitle = getDodoPromoTitle(slug, store.coupons);
  const dodoCities = dodoTitle
    ? [...new Set(store.coupons
        .flatMap(({ promocode }) => (promocode.region ?? "").split(/[,;]+/))
        .map((city) => city.trim())
        .filter((city) => !isNationwideRegion(city)))]
    : [];
  const avitoByLink = slug === "avito-puteshestviya" && realCodeCount === 0 && codeFreeCount > 0;
  const noKnownExpiry = store.coupons.length > 0 && store.coupons.every(c => !c.promocode.expires);
  const storeProofCount = uses.usesByStore.get(store.id) ?? 0;
  const monthYear = getCapitalizedMonthYear();
  const monthRu = getMonthRuPrep();
  // KASSIR.RU percentages apply to different bases; do not aggregate them.
  const maxDisc = slug === "kassir-ru" ? null : getMaxVerifiedDiscount(store.coupons);
  const hasGift = hasGiftOffer(store.coupons);

  const firstOrderPromo = store.coupons.find((c) =>
    c.promocode.isFirstOrderOnly && isRealPromoCode(c.promocode.code)
  );


  // Уникальный SEO-текст: собирается из реальных фактов магазина, а не шаблона.
  const buyerGuide = store.coupons.length > 0 ? getStoreBuyerGuide(slug, store.coupons) : null;
  const storeArticle = sokolovOnly ? [SOKOLOV_OFFLINE.terms, "Сохраните изображение штрихкода или сделайте скриншот и покажите его кассиру. Проверьте срок действия в карточке."] : buildStoreArticle(
    {
      name: store.name,
      category: store.category,
      categorySlug: store.categorySlug,
      about: store.about,
      conditions: store.conditions,
      coupons: store.coupons.map(toStoreSeoOffer),
      couponCount: store.coupons.length,
      maxDiscount: maxDisc,
      hasGiftOffer: hasGift,
      isFirstOrder: Boolean(firstOrderPromo),
      activeBloggers: store.activeBloggers,
      monthYear,
      monthRu,
      todayRu: TODAY_RU,
    },
    slug,
  );

  const breadcrumb: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Главная", item: SITE_URL },
      {
        "@type": "ListItem",
        position: 2,
        name: store.category,
        item: `${SITE_URL}/category/${canonicalCategorySlug(store.categorySlug)}`,
      },
      { "@type": "ListItem", position: 3, name: store.name, item: pageUrl },
    ],
  };

  const couponsJsonLd: Record<string, unknown>[] = store.coupons.map((c) =>
    getOfferSchema(store.name, pageUrl, toStoreSeoOffer(c), store.logo),
  );
  const aggregateOfferJsonLd = getStoreAggregateOfferSchema(
    store.name,
    pageUrl,
    store.coupons.map(toStoreSeoOffer),
    store.logo,
  );

  const storeExtra = getStoreExtra(slug);
  // Offer-specific FAQ из StoreExtra фильтруем по сроку только если для магазина явно
  // заданы requiredActiveCodes. Если requiredActiveCodes нет (например, общие FAQ для
  // FARFOR, RUTUBE, СберЗдоровья) — FAQ сохраняется в полном объёме.
  const customFaqItems =
    !storeExtra?.faq
      ? []
      : storeExtra.requiredActiveCodes && storeExtra.requiredActiveCodes.length > 0
        ? hasActiveRequiredCoupons(storeExtra, store.coupons)
          ? storeExtra.faq
          : []
        : storeExtra.faq;

  // Narrow FAQs to the actual GSC search intent without promising unavailable coupons.
  const searchIntentFaq = slug === "tasty-coffee"
    ? [
        {
          q: "Где найти промокод Tasty Coffee на кофе?",
          a: store.coupons.length > 0
            ? "Действующие предложения Tasty Coffee перечислены в карточках выше. Перед заказом проверьте срок действия, минимальный чек и исключения."
            : "Сейчас в каталоге нет подтверждённого действующего промокода Tasty Coffee. Проверяйте условия акций в магазине.",
        },
      ]
    : slug === "pyaterochka"
      ? [
          {
            q: "Где взять промокод Пятёрочки Доставка на повторный заказ?",
            a: "Проверьте в карточке предложения, разрешено ли его использование постоянным покупателям. Код для первого заказа не обязательно подходит для повторного.",
          },
          {
            q: "Промокод Пятёрочки даёт бесплатную доставку?",
            a: "Скидка на товары и бесплатная доставка — разные условия. Итоговую стоимость доставки нужно проверить в корзине до оплаты.",
          },
        ]
      : slug === "yandex-eda"
        ? [
            {
              q: "Как найти действующий промокод Яндекс Еда?",
              a: realCodeCount > 0
                ? "Действующие коды и сроки указаны в карточках выше. Проверьте минимальную сумму, категорию заказа и применимость в своём городе до оплаты."
                : "Сейчас на этой странице нет подтверждённого вводимого промокода Яндекс Еда. Акции без кода, если они есть, показаны отдельно.",
            },
            {
              q: "Можно ли применить промокод Яндекс Еда на повторный заказ?",
              a: "Не каждый купон подходит для повторного заказа. Смотрите ограничения конкретного предложения и проверяйте скидку в корзине до оплаты.",
            },
          ]
        : slug === "yandeks-puteshestviya"
        ? [
            {
              q: "Есть ли промокод Яндекс Путешествий на первый заказ?",
              a: firstOrderPromo
                ? "Посмотрите действующее предложение для первого заказа в карточках выше: применимость зависит от дат, выбранного отеля и правил акции."
                : "Подтверждённого предложения именно на первый заказ сейчас в карточках нет. Не рассчитывайте на скидку без проверки условий при бронировании.",
            },
            {
              q: "Как проверить скидку при бронировании в Яндекс Путешествиях?",
              a: "Сравните итоговую цену, включая обязательные сборы, и условия отмены до и после применения кода. Оформляйте заказ только после подтверждения суммы.",
            },
          ]
        : [];

  const activeSberCodes = store.coupons.filter(c => isRealPromoCode(c.promocode.code));
  const sberAnalysisCodes = activeSberCodes.filter(c => ["PERPREGA309361", "SHD56E28", "SH40NOV0I6VB"].includes(c.promocode.code.trim().toUpperCase()));
  const sberConsultationCodes = activeSberCodes.filter(c => !["PERPREGA309361", "SHD56E28", "SH40NOV0I6VB"].includes(c.promocode.code.trim().toUpperCase()));
  const sberFaqItems = [
    {
      q: "Какие промокоды действуют на анализы в СберЗдоровье?",
      a: sberAnalysisCodes.length
        ? `Для медицинских анализов указаны: ${sberAnalysisCodes.map(c => c.promocode.code).join(", ")}. Код PERPREGA309361 относится к первым и повторным анализам для беременных, SH40NOV0I6VB — флеш-акция до 40% с бесплатной расшифровкой результатов врачом, а применимость остальных кодов уточняйте в сервисе. У каждого предложения собственная ссылка и ограничения.`
        : "На этой странице сейчас нет действующих промокодов на медицинские анализы. Проверяйте текущие предложения перед оформлением.",
    },
    {
      q: "Какие промокоды действуют на онлайн-консультации?",
      a: sberConsultationCodes.length
        ? `Для онлайн-консультаций доступны: ${sberConsultationCodes.map(c => c.promocode.code).join(", ")}. Конкретная скидка зависит от вида консультации; условия каждого кода указаны в его карточке.`
        : "Сейчас действующих промокодов на онлайн-консультации в этом каталоге нет.",
    },
    {
      q: "Как применить код на медицинскую услугу?",
      a: "Выберите нужные анализы или онлайн-консультацию, скопируйте подходящий код и откройте ссылку именно из его карточки. При оформлении проверьте доступность поля для промокода, окончательную стоимость и ограничения до подтверждения.",
    },
    {
      q: "Что проверить перед оформлением?",
      a: "Промокоды на анализы и онлайн-консультации не взаимозаменяемы. Сверьте вид услуги, ограничения, срок действия и цену. Имеются противопоказания, необходима консультация специалиста.",
    },
  ];

  const publicFaqItems = sokolovOnly ? [
    { q: "Как получить бесплатную подвеску SOKOLOV?", a: "Сохраните штрихкод или сделайте скриншот карточки и предъявите его на кассе розничного магазина SOKOLOV." },
    { q: "Сколько подарков можно получить?", a: "Один подарок на человека по этой акции; не более одного подарка в день при одновременном участии в других акциях организатора." },
    { q: "Где действует штрихкод?", a: "В розничном магазине, а не в корзине интернет-магазина. Срок указан в карточке." },
  ] : slug === "sberzdorovie" ? sberFaqItems : slug === "yandex-plus" ? [
    ...customFaqItems,
    {
      q: "Как активировать промокод Яндекс Плюс?",
      a: realCodeCount > 0
        ? `Скопируйте ${activeSberCodes[0]?.promocode.code || "актуальный промокод"} из карточки, откройте Яндекс Плюс по соответствующей партнёрской ссылке и войдите в аккаунт. Проверьте доступный пробный период, введите код при необходимости и подтвердите только подходящие условия.`
        : "Сейчас подтверждённого промокода с указанными условиями на странице нет. Проверьте предложения на сайте Яндекс Плюса.",
    },
    {
      q: "Почему промокод может не подойти?",
      a: "Акция зависит от статуса подписки и истории аккаунта. Перед активацией посмотрите доступный период и стоимость. Код из другой партнёрской кампании не обязательно подходит вашему аккаунту.",
    },
    {
      q: "Будет ли списание после пробного периода?",
      a: "Возможность автоматического продления и будущую стоимость показывает Яндекс при оформлении. Проверьте эти условия и настройки подписки до подтверждения.",
    },
  ] : slug === "citydrive" ? [
    {
      q: "Как применить промокод Ситидрайв?",
      a: realCodeCount > 0
        ? "Нажмите «Показать промокод» в нужной карточке, перейдите по партнёрской ссылке в Ситидрайв и введите код в приложении перед поездкой. Проверьте применение бонуса до начала аренды."
        : "Сейчас подтверждённых действующих кодов в каталоге нет. Проверьте доступные условия в приложении Ситидрайв.",
    },
    {
      q: "Есть ли промокод на первую поездку?",
      a: firstOrderPromo
        ? `Да! ${withoutProtectedStoreCode(firstOrderPromo.promocode.bonusName || "Есть предложение для первой поездки", toStoreSeoOffer(firstOrderPromo))}. Откройте код в карточке и проверьте условия для нового пользователя.`
        : "Сейчас подтверждённого предложения для первой поездки нет. Смотрите условия других действующих акций в карточках.",
    },
    {
      q: "Можно ли получить скидку на повторную поездку?",
      a: "Условия зависят от истории поездок и конкретного предложения. Проверьте ограничения по времени последней поездки, городу и максимальной сумме скидки в карточке и приложении.",
    },
    {
      q: "Почему промокод Ситидрайв может не сработать?",
      a: "Проверьте срок действия, историю поездок, ограничения конкретной акции и применение бонуса в приложении до начала аренды.",
    },
    {
      q: "Бесплатны ли промокоды Ситидрайв на ПромоФакт?",
      a: "Да. ПромоФакт может получать партнёрскую комиссию; просмотр предложений и получение кода бесплатны.",
    },
  ] : [
    ...customFaqItems,
    ...searchIntentFaq,
    slug === "t-bank"
      ? {
          q: "Как воспользоваться предложением Т-Банка?",
          a: "Условия акции указаны в карточке предложения.",
        }
      : avitoByLink
      ? {
          q: "Как получить скидку в Авито Путешествиях?",
          a: "Перейдите по ссылке конкретного предложения, авторизуйтесь в Авито и проверьте условия акции. Скидка может применяться по ссылке или потребовать персональный код из уведомлений Авито. Убедитесь в итоговой цене до оплаты.",
        }
      : realCodeCount > 0
      ? {
          q: `Как применить промокод ${store.name}?`,
          a: `Скопируйте код кнопкой «Копировать» на этой странице, перейдите в магазин ${store.name} по нашей ссылке и вставьте код в поле «Промокод» на этапе оформления заказа. Если условия выполнены, скидка отобразится в корзине до оплаты.`,
        }
      : {
          q: `Как воспользоваться акцией ${store.name} без промокода?`,
          a: `Откройте действующее предложение на этой странице, проверьте его условия и перейдите по ссылке в магазин ${store.name}. Для акций без кода вводить промокод не требуется.`,
        },
    {
      q: `Есть ли промокод ${store.name} на первый заказ в ${monthRu.replace(/ь\b/, "е")}?`,
      a: firstOrderPromo
        ? isProtectedStoreCode(firstOrderPromo)
          ? `Да! ${withoutProtectedStoreCode(firstOrderPromo.promocode.bonusName || "Есть скидка на первый заказ", toStoreSeoOffer(firstOrderPromo))}. Откройте промокод в карточке предложения и примените при оформлении первого заказа.`
          : `Да! Сейчас действует промокод «${firstOrderPromo.promocode.code}» — ${firstOrderPromo.promocode.bonusName || "скидка на первый заказ"}. Скопируйте его на этой странице и примените при оформлении первого заказа.`
        : `Подтверждённого предложения специально для первого заказа сейчас нет. Наличие других действующих предложений и их условия указаны в карточках выше.`,
    },
    {
      q: `Какие скидки и подарки есть в ${store.name} сейчас?`,
      a:
        maxDisc && maxDisc !== null
          ? `На ${monthYear} максимальная выгода по промокодам в ${store.name} составляет ${maxDisc}. Истёкшие коды убираются со страницы автоматически; перед заказом сверьте условия в карточке купона.`
          : slug === "kassir-ru" && store.coupons.length > 0
            ? "Скидка на сервисный сбор не уменьшает цену билета. Скидки на билеты могут действовать только на выбранные представления; проверьте условия в карточке."
          : store.coupons.length > 0
            ? `Для ${store.name} есть ${store.coupons.length} действующих предложений. Размер выгоды не указан в виде фиксированной денежной скидки; проверьте условия в карточках.`
            : `Сейчас для ${store.name} нет опубликованных действующих промокодов. Не используйте истёкшие коды без проверки на сайте магазина.`,
    },
    {
      q: `Почему промокод ${store.name} может не сработать?`,
      a: `Основные причины: сумма заказа меньше минимального порога, купон действует только на определенные товары/бренды или промокод не суммируется со спецпредложениями распродажи. Все ограничения подробно расписаны в карточке каждого купона.`,
    },
    {
      q: `Бесплатны ли промокоды ${store.name} на ПромоФакт?`,
      a: `Да, абсолютно все купоны бесплатны для пользователей. Мы зарабатываем на партнерских комиссиях магазинов, что никак не увеличивает стоимость ваших покупок.`,
    },
  ];

  const seoOffers = store.coupons.map(toStoreSeoOffer);
  const faqItems = publicFaqItems.map(item => ({
    q: seoOffers.reduce(withoutProtectedStoreCode, item.q),
    a: seoOffers.reduce(withoutProtectedStoreCode, item.a),
  }));

  const faqJsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqItems.map((it) => ({
      "@type": "Question",
      name: it.q,
      acceptedAnswer: { "@type": "Answer", text: it.a },
    })),
  };

  const howToJsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: slug === "sberzdorovie" ? "Как применить промокод на медицинские услуги СберЗдоровья" : avitoByLink ? "Как получить скидку в Авито Путешествиях" : `Как применить промокод ${store.name}`,
    totalTime: slug === "sberzdorovie" ? undefined : "PT2M",
    estimatedCost: slug === "sberzdorovie" ? undefined : {
      "@type": "MonetaryAmount",
      currency: "RUB",
      value: "0",
    },
    step: slug === "sberzdorovie" ? [
      { "@type": "HowToStep", name: "Выберите медицинскую услугу", text: "Определите, нужен ли промокод на анализы или на онлайн-консультацию." },
      { "@type": "HowToStep", name: "Откройте предложение", text: "Скопируйте соответствующий код и перейдите по ссылке его карточки." },
      { "@type": "HowToStep", name: "Проверьте условия", text: "При необходимости введите код и проверьте применимость, цену и ограничения до подтверждения." },
    ] : slug === "citydrive" ? [
      { "@type": "HowToStep", name: "Откройте промокод", text: "Выберите подходящую поездку и нажмите «Показать промокод» в карточке." },
      { "@type": "HowToStep", name: "Перейдите в Ситидрайв", text: "Откройте приложение по партнёрской ссылке из карточки и войдите в аккаунт." },
      { "@type": "HowToStep", name: "Проверьте применение бонуса", text: "Введите код в приложении и убедитесь, что бонус доступен, до начала аренды." },
    ] : avitoByLink ? [
      { "@type": "HowToStep", name: "Откройте предложение", text: "Перейдите по партнёрской ссылке предложения для жилья или отеля." },
      { "@type": "HowToStep", name: "Проверьте способ активации", text: "Авторизуйтесь в Авито и выполните условия акции. Если сервис требует персональный код, найдите его в доступных уведомлениях." },
      { "@type": "HowToStep", name: "Проверьте итоговую цену", text: "Перед оплатой проверьте сумму, сборы и условия отмены бронирования." },
    ] : [
      {
        "@type": "HowToStep",
        name: "Скопируйте промокод",
        text: "Нажмите кнопку «Копировать» на карточке купона на этой странице, чтобы скопировать код в буфер обмена.",
      },
      {
        "@type": "HowToStep",
        name: "Перейдите в магазин",
        text: `Откройте ${store.name} по нашей партнёрской ссылке с сайта.`,
      },
      {
        "@type": "HowToStep",
        name: "Вставьте код в корзине",
        text: "Добавьте товары в корзину и вставьте промокод в поле «Промокод» на этапе оплаты. Скидка применится автоматически.",
      },
    ],
  };

  // Разметку Product здесь не отдаём: промокод — не товар, а без настоящих
  // отзывов и рейтинга Google помечал её ошибками («нет review/aggregateRating»).
  // Подставлять выдуманный рейтинг нельзя — его уже убирали по аудиту.

  const storeJsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Store",
    name: store.name,
    url: pageUrl,
    ...(store.logo ? { image: store.logo } : {}),
    ...(store.site ? { sameAs: store.site } : {}),
  };

  const organizationJsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: store.name,
    ...(store.site ? { url: store.site } : {}),
    ...(store.logo ? { logo: store.logo } : {}),
  };

  const itemListJsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `Промокоды и купоны ${store.name}`,
    numberOfItems: store.coupons.length,
    itemListElement: store.coupons.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      item: {
        "@type": "Offer",
        name: getOfferDisplayName(store.name, toStoreSeoOffer(c)),
        description: withoutProtectedStoreCode(c.promocode.bonusName || store.name, toStoreSeoOffer(c)),
        url: pageUrl,
        priceValidUntil: c.promocode.expires,
        availability: "https://schema.org/InStock",
        seller: { "@type": "Organization", name: store.name, ...(store.logo ? { logo: store.logo } : {}) },
      },
    })),
  };

  return (
    <>
      <Header />
      <main className="overflow-x-clip">
      <JsonLd data={breadcrumb} />
      <JsonLd data={storeJsonLd} />
      <JsonLd data={faqJsonLd} />
      {realCodeCount > 0 && <JsonLd data={howToJsonLd} />}
      <JsonLd data={itemListJsonLd} />
      {aggregateOfferJsonLd && <JsonLd data={aggregateOfferJsonLd} />}
      <JsonLd data={organizationJsonLd} />
      {couponsJsonLd.map((c) => (
        <JsonLd key={(c.discountCode as string) ?? JSON.stringify(c)} data={c} />
      ))}

      <div className="mx-auto max-w-7xl px-4 pt-4 sm:px-6 sm:pt-8">
        <Breadcrumbs
          items={[
            { label: "Главная", href: "/" },
            { label: store.category, href: `/category/${canonicalCategorySlug(store.categorySlug)}` },
            { label: store.name },
          ]}
          className="mb-2"
        />

        <div className="mt-3 sm:mt-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="flex items-start gap-3 sm:gap-4 min-w-0 flex-1">
            <div className="flex h-12 w-12 sm:h-16 sm:w-16 shrink-0 items-center justify-center rounded-xl border border-line bg-white p-1">
              <StoreLogo
                slug={store.slug}
                name={store.name}
                logo={store.logo}
                site={store.site}
                size={56}
                className="max-h-full max-w-full object-contain"
                priority={true}
              />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-lg sm:text-2xl md:text-3xl font-extrabold leading-tight text-ink break-words">
                {dodoTitle ?? `${barcodeCount > 0 ? "Промокоды и штрихкоды" : realCodeCount > 0 ? (codeFreeCount > 0 ? "Промокоды и акции" : "Промокоды") : "Акции"} ${store.name} на ${monthYear}${avitoByLink ? " — 1 000 ₽ на жильё / 5% на отели" : maxDisc ? ` — скидки ${maxDisc}` : ""}`}
              </h1>
              <p className="mt-2 text-xs sm:text-sm text-ink/60">
                {slug === "kassir-ru" && offerCountLabel
                  ? `${offerCountLabel}. Скидка на сервисный сбор не уменьшает цену билета. Условия скидок на отдельные представления указаны в карточках.`
                  : dodoTitle ? DODO_OFFER_HELP : offerCountLabel
                  ? `${offerCountLabel}. ${noKnownExpiry ? "Срок действия партнёром не указан — проверьте в магазине." : "Срок действия указан в карточке."}`
                  : "Актуальные предложения в похожих магазинах категории смотрите ниже."}
              </p>
              {dodoCities.length > 0 && (
                <p className="mt-1 text-xs sm:text-sm text-ink/60">
                  Среди городов в условиях: {dodoCities.slice(0, 5).join(", ")}{dodoCities.length > 5 ? " и другие" : ""}. Доступность зависит от промокода.
                </p>
              )}
              {/* Плашка «Сроки и ограничения — в карточках» повторяла строку выше
                  и на телефоне отодвигала первый купон за первый экран. */}
              {storeProofCount > 0 && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-red/10 border border-red/30 px-2.5 py-1 text-[11px] sm:text-xs font-bold text-ink/70">
                    {storeProofCount}{" "}
                    {storeProofCount === 1
                      ? "заказ оформлен"
                      : storeProofCount >= 2 && storeProofCount <= 4
                        ? "заказа оформлено"
                        : "заказов оформлено"}{" "}
                    через нас
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Clear distinction between Flowwow and FMART by flowwow:
            separate publisher URLs, discount codes and ERID. */}
        {slug === "flowwow" && stores.some((s) => s.slug === "fmart" && s.coupons.length > 0) && (
          <aside aria-label="Отдельный проект FMART" className="mt-5 rounded-2xl border border-line bg-paper/60 px-4 py-4 sm:px-5">
            <p className="text-sm font-semibold text-ink">Ищете промокоды FMART by flowwow?</p>
            <p className="mt-1 text-xs leading-relaxed text-ink/70 sm:text-sm">
              FMART — отдельный проект с собственными промокодами и рекламной ссылкой.
              Их нет в купонах обычного Flowwow.
            </p>
            <Link href="/store/fmart#offers" className="mt-2 inline-flex min-h-11 items-center text-sm font-extrabold text-red underline-offset-4 hover:underline">
              Открыть актуальные промокоды FMART →
            </Link>
          </aside>
        )}
        {slug === "sberzdorovie" && (
          <aside aria-label="Медицинские анализы и консультации" className="mt-5 rounded-2xl border border-emerald-500/30 bg-emerald-50/50 p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-extrabold text-ink flex items-center gap-2">
                  Скидки на медицинские анализы и онлайн-врачей
                </p>
                <p className="mt-1 text-xs sm:text-sm text-ink/75 leading-relaxed">
                  На этой странице собраны все официальные промокоды проекта «СберЗдоровье (Анализы)»: скидки до 40% на любые лабораторные чекапы, 30% на анализы для беременных и консультации специалистов.
                </p>
              </div>
              <Link
                href="/sovety/promokody-sberzdorovie-analizy-apteki"
                className="inline-flex min-h-[38px] items-center justify-center shrink-0 rounded-xl bg-white border border-emerald-500/40 px-4 py-2 text-xs font-bold text-emerald-800 shadow-2xs hover:bg-emerald-50 transition-colors"
              >
                Гид по анализам →
              </Link>
            </div>
          </aside>
        )}
        {slug === "fmart" && (
          <p className="mt-4 rounded-xl border border-line bg-paper/60 px-4 py-3 text-xs leading-relaxed text-ink/75 sm:text-sm">
            Это предложения FMART by flowwow, а не отдельные промокоды сервиса Flowwow.
            Действующие коды, сроки и условия перечислены ниже. Применимость проверяйте в корзине.
          </p>
        )}

        {storeExtra?.offerIntro && hasActiveRequiredCoupons(storeExtra, store.coupons) && (
          <p className="mt-4 rounded-xl border border-line bg-paper/60 px-4 py-3 text-xs leading-relaxed text-ink/75 sm:text-sm">
            {storeExtra.offerIntro}
          </p>
        )}

        {/* 1. ГЛАВНЫЙ БЛОК: АКТИВНЫЕ КУПОНЫ И ПРОМОКОДЫ (СРАЗУ НА 1-М ЭКРАНЕ) */}
        <div id="offers" className="mt-6 scroll-mt-24">
          {(slug === "m-kosmetik" || slug === "yandeks-puteshestviya") && <Dec19FlashOfferCard key={slug} slug={slug} />}
          {store.coupons.length === 0 ? (
            <div className="rounded-xl border border-line bg-white p-6 sm:p-10 text-center">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-paper border border-line mb-3 text-ink/40">
                <Icon name="tag" size={24} />
              </div>
              <h3 className="font-display text-lg sm:text-xl font-bold text-ink">
                Подтверждённых промокодов для {store.name} пока нет
              </h3>
              <p className="mt-2 text-xs sm:text-sm text-ink/65 max-w-md mx-auto leading-relaxed">
                {slug === "winlab"
                  ? "Мы получили новые коды ВинЛаб от партнёрской сети, но для их публикации ещё нужно проверить рекламную маркировку. Старые коды не показываем. Магазин остаётся в каталоге."
                  : "На данный момент у нас нет подтверждённых действующих предложений этого магазина. Проверяйте ассортимент и цены на официальном сайте."}
              </p>
              {slug === "pyaterochka" && (
                <p className="mt-4 text-sm">
                  <Link href="/sovety/kak-vygodno-zakazyvat-v-pyaterochke" className="font-bold text-ink underline underline-offset-2">
                    Как сэкономить на первом заказе без промокода
                  </Link>
                </p>
              )}
              <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
                <Link
                  href={`/category/${canonicalCategorySlug(store.categorySlug)}`}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-red px-6 py-3 text-xs sm:text-sm font-bold text-white hover:bg-red-dark hover:shadow-none transition-all"
                >
                  <span>Смотреть скидки в категории «{store.category}» →</span>
                </Link>
                <Link
                  href="/promokody"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-paper px-5 py-3 text-xs sm:text-sm font-bold text-ink hover:border-ink transition-all"
                >
                  <span>Все магазины и акции →</span>
                </Link>
              </div>
              {store.site && (
                <p className="mt-4 text-xs text-ink/50">
                  Официальный сайт:{" "}
                  <a
                    href={store.site}
                    target="_blank"
                    rel="noopener nofollow"
                    className="underline hover:text-ink transition-colors"
                  >
                    {store.name}
                  </a>
                </p>
              )}
            </div>
          ) : (
            <StoreCouponBrowser
              coupons={store.coupons}
              storeName={store.name}
              usesMap={Object.fromEntries(
                store.coupons.map((c) => [c.promocode.code, uses.usesByCode.get(c.promocode.code) ?? 0])
              )}
              storeProofCount={storeProofCount}
            />
          )}
        </div>

        {/* Купоны конкретного магазина всегда выше партнёрского креатива.
            Баннеры показываем только для явно соответствующей страницы. */}
        {getActivePromoBanners({ storeSlug: store.slug }).map((banner) => (
          <div key={banner.id} className="mt-6">
            <PromoBanner banner={banner} />
          </div>
        ))}

        {/* Telegram-канал и бот уведомлений о промокодами магазина */}
        {!sokolovOnly && (() => {
          const repeatReadyCount = store.coupons.filter((c) => {
            const aud = getCouponAudience(c.promocode);
            return aud === "repeat-order" || aud === "universal";
          }).length;
          return (
            <div className="mt-8 border-y border-line py-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line text-[#0077b3]">
                    <Icon name="send" size={20} />
                  </div>
                  <div>
                    <h3 className="font-display text-base sm:text-lg font-extrabold text-ink">
                      {repeatReadyCount === 0
                        ? `Нужен промокод ${store.name} на повторный заказ?`
                        : `Свежие промокоды ${store.name} первыми в Telegram`}
                    </h3>
                    <p className="mt-0.5 text-xs sm:text-sm text-ink/65 leading-relaxed">
                      {repeatReadyCount === 0
                        ? `Включите алерты в боте — пришлём сообщение, как только появятся коды ${store.name} для постоянных клиентов или новые флеш-акции.`
                        : `Быстрый поиск рабочих кодов в боте (включая повторные заказы) и регулярные подборки в @smart_zakupka.`}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <a
                    href={telegramBotLink(`repeat_${store.slug}`)}
                    target="_blank"
                    rel="noopener nofollow"
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#0077b3] hover:bg-[#00649a] px-5 py-2.5 text-xs sm:text-sm font-extrabold text-white transition-colors"
                  >
                    🔔 Следить в боте →
                  </a>
                  <a
                    href={CHANNELS.telegram}
                    target="_blank"
                    rel="noopener nofollow"
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-line bg-white hover:border-ink px-4 py-2.5 text-xs sm:text-sm font-bold text-ink transition-colors"
                  >
                    Канал @smart_zakupka
                  </a>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Быстрая сводка: только то, что подтверждено данными */}
        <p className="mt-8 flex flex-wrap items-baseline gap-x-5 gap-y-1 text-sm text-ink/70">
          <span>
            Предложений сегодня: <b className="font-display font-extrabold tabular-nums text-ink">{store.coupons.length}</b>
          </span>
          {(avitoByLink || maxDisc || hasGift) && (
            <span>
              {avitoByLink ? "Выгода" : maxDisc ? "Макс. скидка" : "Бонус"}:{" "}
              <b className="font-display font-extrabold tabular-nums text-red">
                {avitoByLink ? "1 000 ₽ / 5%" : maxDisc ? maxDisc : sokolovOnly ? "бесплатная подвеска" : "подарок к заказу"}
              </b>
            </span>
          )}
        </p>

        {/* Реклама на карточке купонов работает против конверсии: человек
            пришёл скопировать код и уйти в магазин, а баннер рядом с кодом
            уводит его с CPA-перехода. Показываем только ниже, после всех
            предложений магазина, и только если ID блока реально задан. */}
        {isAdAllowedOnPath(`/store/${slug}`) && (
          <YandexAdBlock
            blockId={process.env.NEXT_PUBLIC_YANDEX_STORE_AD_ID || ""}
            className="my-10"
          />
        )}

        <section className="mt-10 max-w-3xl border-y border-line py-4">
          <Link
            href={`/category/${canonicalCategorySlug(store.categorySlug)}`}
            className="flex items-center justify-between gap-3 group"
          >
            <div>
              <div className="font-display font-extrabold group-hover:text-red transition-colors">
                Все промокоды в категории «{store.category}»
              </div>
              <p className="mt-1 text-sm text-ink/55">
                Смотреть скидки других магазинов в этой же категории
              </p>
            </div>
            <span className="text-lg font-bold text-ink/30 group-hover:text-red transition-colors shrink-0">
              →
            </span>
          </Link>
        </section>

        <OtherStores
          current={store.slug}
          category={store.categorySlug}
          storeName={store.name}
        />

        {/* Сводная таблица для Быстрого ответа (Колдунщика) Яндекса и Google */}
        <StoreSummaryTable
          coupons={store.coupons}
          storeName={store.name}
          storeSlug={store.slug}
        />

        {buyerGuide && (
          <section aria-labelledby="store-buyer-guide" className="mt-10 max-w-3xl border-t border-line pt-6">
            <h2 id="store-buyer-guide" className="font-display text-xl font-extrabold text-ink">
              {buyerGuide.heading}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink/70">
              Это памятка покупателю, а не гарантия применения промокода. Проверяйте условия конкретного предложения перед оплатой.
            </p>
            <ol className="mt-5 list-decimal space-y-4 pl-5">
              {buyerGuide.checks.map((check) => (
                <li key={check.title} className="pl-1 text-sm leading-relaxed text-ink/75">
                  <span className="font-bold text-ink">{check.title}. </span>
                  {check.explanation}
                </li>
              ))}
            </ol>
          </section>
        )}

        <HowToApply variant={sokolovOnly ? "sokolov-offline" : slug === "sberzdorovie" ? "sber-medical" : slug === "magnit-dostavka" ? "magnit-app" : slug === "yandex-plus" ? "subscription" : slug === "citydrive" ? "carsharing" : avitoByLink ? "avito-links" : "code"} />

        <article className="mt-12 max-w-3xl">
          <h2 className="font-display text-xl font-extrabold">
            {maxDisc ? `Предложения ${store.name} — условия максимальной скидки` : `Промокоды и акции ${store.name} — условия и подарки`}
          </h2>
          {storeArticle.map((paragraph, i) => (
            <p key={i} className="mt-3 leading-relaxed text-ink/70">
              {paragraph}
            </p>
          ))}
          <p className="mt-3 leading-relaxed text-ink/70">
            {sokolovOnly ? "Покажите сохранённое изображение на кассе розничного магазина." : store.coupons.length > 0 ? (
              <>
                Для перехода к {store.name}{" "}
                <a
                  href="#offers"
                  className="font-semibold text-ink underline underline-offset-2 hover:text-red transition-colors"
                >
                  выберите действующее предложение выше
                </a>
                . Переходите в магазин по партнёрской ссылке из карточки с условиями.
              </>
            ) : (
              <>Сейчас у нас нет подтверждённых предложений {store.name}. Проверяйте обновления каталога.</>
            )}
          </p>
        </article>

        {storeExtra?.cities && (
          <section className="mt-8 max-w-3xl" aria-label={storeExtra.cities.heading}>
            <h2 className="font-display text-xl font-extrabold">{storeExtra.cities.heading}</h2>
            <p className="mt-3 leading-relaxed text-ink/70">{storeExtra.cities.text}</p>
            <p className="mt-4 text-sm font-bold text-ink/60">Чаще всего промокоды {store.name} ищут в городах:</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {storeExtra.cities.list.map((city) => (
                <li key={city} className="rounded-full border border-line bg-white px-3 py-1 text-sm text-ink/70">
                  {city}
                </li>
              ))}
            </ul>
          </section>
        )}

        {!sokolovOnly && store.conditions && store.conditions.trim() !== "Условия и сроки действия актуальных предложений указаны в карточках промокодов." && (
          <article className="mt-8 max-w-3xl">
            <div className="font-display text-lg font-extrabold">Условия</div>
            <p className="mt-3 leading-relaxed text-ink/70">
              {store.conditions}
            </p>
          </article>
        )}

        <section className="mt-10 max-w-3xl" aria-label="Частые вопросы">
          <h2 className="font-display text-xl font-extrabold">
            Частые вопросы про промокоды {store.name}
          </h2>
          <div className="mt-4 divide-y divide-line border-y border-line">
            {faqItems.map((item) => (
              <details
                key={item.q}
                className="group py-4"
              >
                <summary className="cursor-pointer list-none font-bold text-ink">
                  {item.q}
                  <span className="float-right text-red group-open:hidden">+</span>
                  <span className="float-right text-red hidden group-open:inline">
                    −
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-ink/70">
                  {item.a}
                </p>
              </details>
            ))}
          </div>
        </section>

        {/* Ссылки на статьи блога по теме магазина (Двунаправленный граф перелинковки) */}
        {(() => {
          const storeArticles = getArticles().filter((a) =>
            a.related.some((link) => link.href === `/store/${store.slug}`) ||
            a.title.toLowerCase().includes(store.name.toLowerCase()) ||
            a.description.toLowerCase().includes(store.name.toLowerCase())
          ).slice(0, 3);

          // Never inject unrelated blog articles just to fill a widget.
          if (storeArticles.length === 0) return null;

          return (
            <section className="mt-10 max-w-3xl border-t border-line pt-6">
              <h3 className="font-display text-base font-extrabold text-ink mb-3 flex items-center gap-2">
                <span>Полезные гиды и советы по покупкам в {store.name}</span>
              </h3>
              <div className="grid sm:grid-cols-2 sm:gap-x-8">
                {storeArticles.map((a) => (
                  <Link
                    key={a.slug}
                    href={`/sovety/${a.slug}`}
                    className="group border-b border-line py-3"
                  >
                    <div className="font-display text-xs font-bold text-ink group-hover:text-red transition-colors line-clamp-2">
                      {a.title}
                    </div>
                    <span className="mt-2 text-[11px] font-bold text-red block">
                      Читать статью →
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          );
        })()}
      </div>
    </main>
    <Footer />
    </>
  );
}
