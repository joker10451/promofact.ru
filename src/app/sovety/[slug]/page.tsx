import { Fragment } from "react";
import ArticleCover from "@/components/ArticleCover";
import Icon from "@/components/Icon";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isGoneArticle } from "@/lib/goneArticles";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import JsonLd from "@/components/JsonLd";
import TrackedAffiliateLink from "@/components/TrackedAffiliateLink";
import CouponTicket from "@/components/CouponTicket";
import SunlightGuideOffers from "@/components/SunlightGuideOffers";
import NewsletterBox from "@/components/NewsletterBox";
import Breadcrumbs from "@/components/Breadcrumbs";
import YandexAdBlock from "@/components/YandexAdBlock";
import { getArticlesNewestFirst, getArticle } from "@/lib/articles";
import { getAllStores, getCoupons, getUsesStats } from "@/lib/perfluence";
import { isPausedPublisherStore } from "@/lib/publisherPauses";
import { findNonHeadingParagraphIndex, pickInlineArticlePromo } from "@/lib/articlePromoPlacement";
import { withoutForbiddenCoPromotions } from "@/lib/publisherPlacementRules";
import { getKassirFeeGuideOffers, isKassirFeeGuideCode } from "@/lib/kassirArticleOffers";
import { reviewedArticleCouponScope } from "@/lib/reviewedArticleCouponScope";
import { SUNLIGHT_GUIDE_SLUG } from "@/lib/sunlightGuideOffers";
import {
  articlePublicationDate, formatArticlePublicationDate, articleReadingMinutes, articleSections,
} from "@/lib/articlePresentation";
import { SITE_NAME, SITE_URL, CHANNELS } from "@/lib/site";

export const revalidate = false;

export async function generateStaticParams() {
  return getArticlesNewestFirst().map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = getArticle(slug);
  if (!article) return {};
  const url = `${SITE_URL}/sovety/${slug}`;
  const published = articlePublicationDate(article.published);
  return {
    title: article.title,
    description: article.description,
    alternates: { canonical: url },
    openGraph: {
      title: article.title,
      description: article.description,
      url,
      type: "article",
      ...(published ? { publishedTime: published } : {}),
      locale: "ru_RU",
      siteName: SITE_NAME,
      ...(article.image ? {
        images: [{
          url: new URL(article.image, SITE_URL).toString(),
          width: 1200,
          height: 630,
          alt: article.title,
        }],
      } : {}),
    },
  };
}

function renderParagraph(text: string) {
  const parts = text.split(/(\*\*.*?\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-bold text-ink">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}

export default async function ArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  // Proxy returns HTTP 410 before rendering a deliberately removed article.
  // Keep notFound here as a defensive fallback (Next.js pages cannot return Response).
  if (isGoneArticle(slug)) notFound();

  const article = getArticle(slug);
  if (!article) notFound();

  const [allCoupons, uses, stores] = await Promise.all([getCoupons(), getUsesStats(), getAllStores()]);
  // The KASSIR guide explains distinct eligibility by section and sends readers to the merchant page for codes.
  const isKassirDecemberGuide = slug === "promokody-kassir-ru-dekabr-2026";
  const isPerekrestokPauseGuide = slug === "promokody-perekrestok-dostavka";
  const isPyaterochkaDeliveryGuide = slug === "kak-vygodno-zakazyvat-v-pyaterochke";
  const isPlatiDecemberGuide = slug === "promokody-plati-po-miru-dekabr-2026";
  const isSunlightGuide = slug === SUNLIGHT_GUIDE_SLUG;
  const platiGuideOfferIds = new Set([17527860001, 17527862001]);
  const articleCouponPool = isPerekrestokPauseGuide || isPyaterochkaDeliveryGuide || isSunlightGuide
    ? []
    : isKassirDecemberGuide
      ? allCoupons.filter((coupon) => coupon.store.slug === "kassir-ru")
      : isPlatiDecemberGuide
        ? allCoupons.filter((coupon) => coupon.store.slug === "plati-po-miru" && platiGuideOfferIds.has(coupon.id))
        : allCoupons;

  // Магазин может уйти из фида партнёра. Ссылка на его /store/ без страницы — битая
  // и останавливает SEO-аудит в автосинхронизации каталога, поэтому её не выводим.
  const storeSlugs = new Set(stores.map((s) => s.slug));
  const related = article.related.filter((r) => {
    const store = r.href.match(/^\/store\/([^/?#]+)/)?.[1];
    return !store || (storeSlugs.has(store) && !isPausedPublisherStore(store));
  });

  // Подбираем до 3–4 релевантных предложений с учётом article.related, текста статьи и
  // правил совместного показа на одной странице (без вырезания брендов из-за отсутствующих на странице магазинов).
  const relatedStoreOrder = related
    .map((r) => r.href.match(/^\/store\/([^/?#]+)/)?.[1])
    .filter((s): s is string => Boolean(s));
  const ctaStore = article.ctaButton?.href.match(/^\/store\/([^/?#]+)/)?.[1];
  if (ctaStore && !relatedStoreOrder.includes(ctaStore)) {
    relatedStoreOrder.unshift(ctaStore);
  }
  const relatedStoreRank = new Map(relatedStoreOrder.map((s, idx) => [s, idx]));

  const textToMatch = `${article.title} ${article.description} ${article.slug}`.toLowerCase();
  const bodyLower = article.body.join("\n").toLowerCase();
  const isFinanceArticle =
    article.ctaButton?.href === "/collections/finansy-i-karty" ||
    /карт|кэшбэк|кешбэк|кредит|рассроч|финанс|р\.?к\.?о|расчетн|120-dney/i.test(textToMatch);

  const canCoPromoteWithPicked = (picked: typeof allCoupons, candidate: (typeof allCoupons)[number]) => {
    const next = [...picked, candidate];
    return withoutForbiddenCoPromotions(next).length === next.length;
  };

  const feeGuideOffers = isKassirDecemberGuide
    ? getKassirFeeGuideOffers(stores.find(s => s.slug === "kassir-ru"))
    : [];

  // Use one tracked card renderer for both the early fee selection and the
  // related-offer grid so the new placement cannot bypass article analytics.
  const renderArticleCoupon = (c: (typeof allCoupons)[number]) => (
    <CouponTicket key={c.id} coupon={c} placement="article_coupon"
      proofCount={uses.usesByCode.get(c.promocode.code) ?? 0}
      storeProofCount={uses.usesByStore.get(c.store.id) ?? 0} />
  );

  const relevantCoupons = (() => {
    // SUNLIGHT uses only live catalog cards, never frozen SSR or unrelated hits.
    if (isSunlightGuide) return [];
    const isSingleStoreGuide = isKassirDecemberGuide || relatedStoreOrder.length === 1;
    const targetMax = isFinanceArticle || relatedStoreOrder.length >= 4 ? 4 : 3;

    const reviewedPool = reviewedArticleCouponScope(slug, articleCouponPool);
    const scored = reviewedPool
      .filter(c => !isKassirDecemberGuide || !isKassirFeeGuideCode(c))
      .map((c) => {
        let score = 0;
        const slugRank = relatedStoreRank.get(c.store.slug);
        if (slugRank !== undefined) score += 200 - slugRank * 5;
        if (isFinanceArticle && c.promocode.group === "pampadu" && Boolean(c.promocode.productType)) score += 120;
        const storeNameLower = c.store.name.toLowerCase();
        const codeLower = (c.promocode.code || "").trim().toLowerCase();
        if (
          textToMatch.includes(storeNameLower) ||
          textToMatch.includes(c.store.category.toLowerCase()) ||
          textToMatch.includes(c.store.slug.replace(/-/g, " "))
        ) {
          score += 50;
        }
        if (storeNameLower.length >= 4 && bodyLower.includes(storeNameLower)) {
          score += 40;
        }
        if (codeLower.length >= 4 && bodyLower.includes(codeLower)) {
          score += 100;
        }
        if (c.promocode.isHit) score += 5;
        return { coupon: c, score };
      })
      .filter((x) => x.score >= 50)
      .sort((a, b) => b.score - a.score);

    const picked: typeof allCoupons = [];
    const perStoreCount = new Map<string, number>();
    const storeCap = isSingleStoreGuide ? 3 : 1;

    for (const { coupon } of scored) {
      if (picked.length >= targetMax) break;
      const cnt = perStoreCount.get(coupon.store.slug) ?? 0;
      if (cnt >= storeCap) continue;
      if (!canCoPromoteWithPicked(picked, coupon)) continue;
      picked.push(coupon);
      perStoreCount.set(coupon.store.slug, cnt + 1);
    }

    if (picked.length >= 2 || isFinanceArticle) {
      return picked;
    }

    // Для нефинансовых обзорных статей при малом числе совпадений аккуратно добираем совместимые хиты
    if (isKassirDecemberGuide) return picked;
    const hits = reviewedPool.filter((c) => c.promocode.isHit && !picked.some((m) => m.id === c.id));
    for (const c of hits) {
      if (picked.length >= 3) break;
      if ((perStoreCount.get(c.store.slug) ?? 0) >= 1) continue;
      if (!canCoPromoteWithPicked(picked, c)) continue;
      picked.push(c);
      perStoreCount.set(c.store.slug, 1);
    }
    return picked;
  })();

  const hideGenericInlinePromo = isPlatiDecemberGuide || isKassirDecemberGuide || slug === "promokody-kassir-ru-novogodnie-elki-2027";
  const inlinePromo = pickInlineArticlePromo(article.body, hideGenericInlinePromo ? [] : relevantCoupons);
  const rawAdIndex = findNonHeadingParagraphIndex(
    article.body,
    Math.max(3, Math.floor(article.body.length / 2)),
    inlinePromo.insertAfterIndex + 1,
  );
  const adInsertIndex =
    rawAdIndex === inlinePromo.insertAfterIndex
      ? findNonHeadingParagraphIndex(article.body, rawAdIndex + 1, rawAdIndex + 1)
      : rawAdIndex;

  const relatedHrefs = new Set(article.related.map((r) => r.href));
  const moreArticles = getArticlesNewestFirst()
    .filter((a) => a.slug !== slug)
    .sort((a, b) => {
      const aOverlap = a.related.filter((r) => relatedHrefs.has(r.href)).length;
      const bOverlap = b.related.filter((r) => relatedHrefs.has(r.href)).length;
      return bOverlap - aOverlap;
    })
    .slice(0, 3);

  const url = `${SITE_URL}/sovety/${slug}`;
  const published = articlePublicationDate(article.published);
  const readingMinutes = articleReadingMinutes([
    article.description, ...article.body, ...(article.faq?.flatMap(({ q, a }) => [q, a]) ?? []),
  ]);
  const sections = articleSections(article.body);
  const sectionByIndex = new Map(sections.map((section) => [section.index, section]));
  const articleJsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.description,
    // Publish only recorded dates. No synthetic first-published/updated timestamps.
    ...(published ? { datePublished: published } : {}),
    ...(article.image ? { image: new URL(article.image, SITE_URL).toString() } : { image: `${SITE_URL}/sovety/${slug}/opengraph-image` }),
    author: { "@type": "Organization", name: SITE_NAME, url: `${SITE_URL}/about` },
    publisher: {
      "@type": "Organization",
      name: SITE_NAME,
      url: SITE_URL,
      logo: { "@type": "ImageObject", url: `${SITE_URL}/icon.png` },
    },
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
  };

  const breadcrumbJsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Главная", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Советы", item: `${SITE_URL}/sovety` },
      {
        "@type": "ListItem",
        position: 3,
        name: article.title,
        item: url,
      },
    ],
  };

  return (
    <>
      <Header />

      <main className="min-h-screen bg-paper/30 py-10 sm:py-14 border-b border-line">
        <JsonLd data={articleJsonLd} />
        <JsonLd data={breadcrumbJsonLd} />
        {article.faq && article.faq.length > 0 && (
          <JsonLd
            data={{
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: article.faq.map((item) => ({
                "@type": "Question",
                name: item.q,
                acceptedAnswer: { "@type": "Answer", text: item.a },
              })),
            }}
          />
        )}

        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <Breadcrumbs
            items={[
              { label: "Главная", href: "/" },
              { label: "Советы", href: "/sovety" },
              { label: article.title },
            ]}
            className="mb-2"
          />

          <article className="mt-6 rounded-xl border border-line bg-white p-6 sm:p-10">
            <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-ink/70">
              <Link href="/about" className="font-semibold underline underline-offset-2 hover:text-red">
                Редакция «{SITE_NAME}»
              </Link>
              {published && (
                <span>Опубликовано: <time dateTime={published}>{formatArticlePublicationDate(published)}</time></span>
              )}
              <span>Примерно {readingMinutes} мин чтения</span>
              <span>Условия могут меняться</span>
            </div>

            <h1 className="font-display text-2xl sm:text-4xl font-extrabold leading-tight text-ink">
              {article.title}
            </h1>
            <p className="mt-4 text-base sm:text-lg leading-relaxed text-ink/70 font-medium pb-6 border-b border-line">
              {article.description}
            </p>

            {feeGuideOffers.length > 0 && (
              <section aria-label="Промокоды на сервисный сбор KASSIR.RU" id="kassir-service-fee" className="mt-6 mb-8 border-b border-line pb-6">
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-ink">
                  Выберите промокод на сервисный сбор
                </h2>
                <p className="mt-2 mb-4 text-sm leading-relaxed text-ink/75">
                  Если раньше не покупали билеты с этой почты, выбирайте предложение для первого заказа.
                  Для повторных покупок предусмотрен отдельный код. Скидка относится только к сбору, не к цене билета.
                  Прочитайте условия и исключения перед оформлением.
                </p>
                <div className="grid grid-cols-1 gap-4">
                  {feeGuideOffers.map(renderArticleCoupon)}
                </div>
              </section>
            )}

            {article.image ? (
              <div className="mt-6 overflow-hidden rounded-xl border border-line bg-paper/30">
                <Image
                  src={article.image}
                  alt={article.title}
                  width={1200}
                  height={630}
                  className="w-full h-auto object-contain max-h-[480px]"
                />
              </div>
            ) : (
              /* Своей иллюстрации нет: у статьи про магазин — логотип и выгода,
                 у остальных обложки нет. */
              <ArticleCover
                slug={article.slug}
                title={article.title}
                related={article.related}
                iconSize={64}
                className="mt-6 h-40 w-full sm:h-52"
              />
            )}

            {sections.length >= 3 && (
              <nav aria-label="Оглавление статьи" className="mt-6 rounded-xl border border-line bg-paper/30 p-4 sm:p-5">
                <p className="font-display text-sm font-bold text-ink">Оглавление</p>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-ink/80">
                  {sections.map((section) => (
                    <li key={section.id}>
                      <a href={`#${section.id}`} className="inline-block py-1 underline decoration-ink/30 underline-offset-4 hover:text-red">
                        {section.title}
                      </a>
                    </li>
                  ))}
                </ol>
              </nav>
            )}

            <div className="mt-6 space-y-4 text-base leading-relaxed text-ink/80">
              {article.body.map((p, i) => (
                <Fragment key={i}>
                  {p.startsWith("## ") ? (
                    <h2
                      id={sectionByIndex.get(i)?.id}
                      className="!mt-8 scroll-mt-32 font-display text-xl sm:text-2xl font-extrabold text-ink"
                    >
                      {p.slice(3)}
                    </h2>
                  ) : (
                    <p className="leading-relaxed">
                      {renderParagraph(p)}
                    </p>
                  )}
                  {i === inlinePromo.insertAfterIndex && inlinePromo.coupon && (
                    <div className="my-6 border-y border-line py-4 sm:py-5">
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
                          <Icon name="flame" size={15} />
                          <span>
                            {inlinePromo.coupon.promocode.group === "pampadu" && Boolean(inlinePromo.coupon.promocode.productType)
                              ? "Рекомендованное предложение к статье"
                              : "Горячий промокод к статье"}
                          </span>
                        </div>
                        <span className="text-[11px] font-bold text-mint-dark">
                          Проверено сегодня
                        </span>
                      </div>
                      <CouponTicket
                        coupon={inlinePromo.coupon}
                        placement="article_coupon"
                        proofCount={uses.usesByCode.get(inlinePromo.coupon.promocode.code) ?? 0}
                        storeProofCount={uses.usesByStore.get(inlinePromo.coupon.store.id) ?? 0}
                      />
                    </div>
                  )}
                  {i === adInsertIndex && (
                    <YandexAdBlock
                      blockId={process.env.NEXT_PUBLIC_YANDEX_ARTICLE_AD_ID || ""}
                      className="my-6"
                    />
                  )}
                </Fragment>
              ))}
            </div>

            {isSunlightGuide && <SunlightGuideOffers />}

            {article.ctaButton && (
              <div className="mt-8 border-y border-line py-5 sm:flex sm:items-center sm:justify-between gap-4">
                <div className="min-w-0">
                  {article.ctaButton.href.startsWith("/") ? (
                    <Link
                      href={article.ctaButton.href}
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-red hover:bg-red-dark text-white px-6 py-3.5 font-display text-sm sm:text-base font-extrabold transition-colors"
                    >
                      <span>{article.ctaButton.text}</span>
                    </Link>
                  ) : (
                    <TrackedAffiliateLink
                      href={article.ctaButton.href}
                      storeSlug={slug}
                      couponId={0}
                      placement="article_cta"
                      pageType="article"
                      offerType="article_cta"
                      sourceComponent="article_page"
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-red hover:bg-red-dark text-white px-6 py-3.5 font-display text-sm sm:text-base font-extrabold transition-colors"
                    >
                      <span>{article.ctaButton.text}</span>
                    </TrackedAffiliateLink>
                  )}
                  {article.ctaButton.disclaimer && (
                    <div className="text-[11px] text-ink/40 mt-2.5 font-mono">
                      {article.ctaButton.disclaimer}
                    </div>
                  )}
                </div>
              </div>
            )}

            {article.faq && article.faq.length > 0 && (
              <section className="mt-10 pt-8 border-t border-line" aria-label="Частые вопросы">
                <h2 className="font-display text-lg sm:text-xl font-bold text-ink mb-4">
                  Частые вопросы
                </h2>
                <div className="space-y-3">
                  {article.faq.map((item) => (
                    <details
                      key={item.q}
                      className="group border-b border-line py-4"
                    >
                      <summary className="cursor-pointer list-none font-bold text-ink flex items-center justify-between gap-3">
                        <span>{item.q}</span>
                        <span className="text-ink/40 transition-transform group-open:rotate-45">+</span>
                      </summary>
                      <p className="mt-2 text-sm leading-relaxed text-ink/75">{item.a}</p>
                    </details>
                  ))}
                </div>
              </section>
            )}

            {/* SEO Воронка: Встроенные рабочие промокоды по теме статьи */}
            {relevantCoupons.length > 0 && (
              <div className="mt-10 pt-8 border-t border-line">
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div className="flex items-center gap-2">
                    <Icon name="flame" size={16} />
                    <h2 className="font-display text-lg sm:text-xl font-bold text-ink">
                      {relevantCoupons.every((c) => c.promocode.group === "pampadu")
                        ? "Подходящие банковские карты по теме статьи"
                        : "Рабочие промокоды и акции по теме статьи"}
                    </h2>
                  </div>
                  <span className="text-xs font-bold text-mint-dark">
                    Действующие
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-4">
                  {relevantCoupons.map(renderArticleCoupon)}
                </div>
              </div>
            )}

            {/* Призыв подписаться в Telegram */}
            <div className="mt-8 border-y border-line py-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line text-[#0077b3]">
                    <Icon name="send" size={18} />
                  </div>
                  <div>
                    <h3 className="font-display text-sm sm:text-base font-extrabold text-ink">
                      Свежие промокоды моментально — в Telegram
                    </h3>
                    <p className="mt-0.5 text-xs text-ink/70 leading-relaxed">
                      Горячие скидки, промокоды с суммированием и закрытые акции выкладываем в канале @smart_zakupka
                    </p>
                  </div>
                </div>
                <a
                  href="https://t.me/smart_zakupka"
                  target="_blank"
                  rel="noopener nofollow"
                  className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-[#0077b3] hover:bg-[#00649a] px-5 py-2 text-xs font-extrabold text-white transition-colors shrink-0"
                >
                  Подписаться →
                </a>
              </div>
            </div>

            {/* Внутренние ссылки на промокоды */}
            {related.length > 0 && (
              <div className="mt-8 border-y border-line py-5">
                <div className="font-display text-sm font-bold text-ink mb-3 flex items-center gap-2">
                  <Icon name="tag" size={14} />
                  <span>Смотрите также скидки по магазинам:</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {related.map((r) => (
                    <Link
                      key={r.href}
                      href={r.href}
                      className="inline-flex items-center gap-1 rounded-lg bg-white border border-line px-3.5 py-2 text-xs font-bold text-ink hover:border-ink/40 transition-colors"
                    >
                      <span>{r.text}</span>
                      <span>→</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </article>
 
          {/* Рекламный блок РСЯ под статьей */}
          <YandexAdBlock
            blockId={
              process.env.NEXT_PUBLIC_YANDEX_ARTICLE_BOTTOM_AD_ID ||
              process.env.NEXT_PUBLIC_YANDEX_ARTICLE_AD_ID ||
              ""
            }
            className="my-8"
          />

          {/* Читайте также */}
          <section className="mt-8 border-t border-line pt-6">
            <h2 className="font-display text-lg font-extrabold text-ink mb-4">
              Другие полезные гиды
            </h2>
            <div className="grid gap-3">
              {moreArticles.map((a) => (
                <Link
                  key={a.slug}
                  href={`/sovety/${a.slug}`}
                  className="group flex items-center justify-between border-b border-line py-4"
                >
                  <span className="font-display text-sm font-bold text-ink group-hover:text-red transition-colors">
                    {a.title}
                  </span>
                  <span className="text-xs font-bold text-red shrink-0 ml-3">
                    Читать →
                  </span>
                </Link>
              ))}
            </div>
          </section>

          {/* Соцсети */}
          <section className="mt-6 border-y border-line py-6 text-center sm:text-left sm:flex sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-ink">
                Свежие промокоды в Telegram
              </h2>
              <p className="mt-1 text-xs text-ink/60">
                Новые промокоды и акции магазинов
              </p>
            </div>
            <a
              href={CHANNELS.telegram}
              target="_blank"
              rel="noopener nofollow"
              className="mt-3 sm:mt-0 inline-flex items-center justify-center gap-1.5 shrink-0 rounded-lg bg-ink px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-ink-soft"
            >
              Подписаться на канал →
            </a>
          </section>

          {/* Email дайджест лучших скидок */}
          <div className="mt-6">
            <NewsletterBox source={`article_${slug}`} />
          </div>

          <div className="mt-8 flex items-center justify-between">
            <Link
              href="/sovety"
              className="text-xs font-bold text-ink/60 hover:text-ink transition-colors"
            >
              ← Назад ко всем статьям
            </Link>
            <Link
              href="/"
              className="text-xs font-bold text-red hover:underline"
            >
              На главную →
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </>
  );
}
