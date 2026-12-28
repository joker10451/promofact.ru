import assert from "node:assert/strict";
import fs from "node:fs";
import { getOfferSchema, getOfferDisplayName } from "../src/lib/seoOfferSchema.ts";

const url = "https://merchant.example/offer";
const deal = getOfferSchema("Магазин", url, { code: "НЕ НУЖЕН", bonusName: "Акция без кода" });
assert.equal(deal["@type"], "Offer");
assert.equal(deal.category, "Акция");
assert.equal(deal.url, url);
assert.ok(!("discountCode" in deal));
assert.ok(!("validThrough" in deal));
assert.ok(!("offers" in deal));
assert.equal(getOfferDisplayName("Магазин", { code: null }), "Акция Магазин");

const promo = getOfferSchema("Магазин", url, {
  code: "SAVE10", bonusName: null, expires: "2026-11-05",
});
assert.equal(promo["@type"], "Coupon");
assert.equal(promo.discountCode, "SAVE10");
assert.equal(promo.name, "Промокод SAVE10");
assert.equal(promo.validThrough, "2026-11-05");
assert.equal(promo.offers.priceValidUntil, "2026-11-05");
assert.equal(getOfferSchema("Магазин", url, { code: "NOT REQUIRED" })["@type"], "Offer");
assert.equal(getOfferSchema("Магазин", url, { code: "" })["@type"], "Offer");
const realLogo = "https://assets.example.com/merchant-logo.png";
const withLogo = getOfferSchema("Магазин", url, { code: "SAVE10" }, realLogo);
assert.deepEqual(withLogo.seller, { "@type": "Organization", name: "Магазин", logo: realLogo });
const withoutLogo = getOfferSchema("Магазин", url, { code: "SAVE10" });
assert.ok(!("logo" in withoutLogo.seller), "No invented logo on stores without trusted image");


const store = fs.readFileSync("src/app/store/[slug]/page.tsx", "utf8");
assert.ok(store.includes("getOfferSchema(store.name"));
assert.ok(store.includes("c.promocode, store.logo"), "Existing store logo is passed to Offer/Coupon JSON-LD");
assert.ok(store.includes("...(store.site ? { url: store.site } : {})"), "Merchant schema URL must be the merchant's site, not our own store landing");
assert.ok(store.includes("...(store.logo ? { logo: store.logo } : {})"), "Merchant logo must use an existing source only");

assert.ok(store.includes("realCodeCount > 0 && <JsonLd data={howToJsonLd} />"));
assert.ok(store.includes("Как воспользоваться акцией"));
assert.ok(store.includes("getOfferDisplayName(store.name"));


const stableRegistry = fs.readFileSync("src/lib/stableStores.ts", "utf8");
for (const slug of ["askona", "polzaru"]) {
  assert.ok(stableRegistry.includes(`"${slug}": {`), `${slug}: stable legacy destination exists`);
}
for (const originalWebsite of ["https://www.askona.ru/", "https://polza.ru/"]) {
  assert.ok(stableRegistry.includes(`site: "${originalWebsite}"`), "Uses verified official merchant destination");
}
assert.ok(!stableRegistry.includes('code: "ASKONA"'), "Do not fabricate an Askona promo code");
assert.ok(store.includes("index: isStoreIndexable(slug, n)"), "Never index a store without live offers");
assert.ok(store.includes("Подтверждённых промокодов для {store.name} пока нет"), "Empty-state text must be truthful");
assert.ok(!store.includes("в магазине действуют сезонные скидки"), "Do not imply unverified promotions exist");

const article = fs.readFileSync("src/app/sovety/[slug]/page.tsx", "utf8");
assert.ok(article.includes("article.image ? { image: new URL(article.image, SITE_URL).toString() }"));
assert.ok(article.includes("logo: {"));
assert.ok(article.includes("url: `${SITE_URL}/icon.png`"));
assert.ok(!article.includes("article.published ?? new Date().toISOString()"));

const faqContent = fs.readFileSync("src/lib/faqContent.ts", "utf8");
const howItWorks = fs.readFileSync("src/components/HowItWorks.tsx", "utf8");
const seoHelp = fs.readFileSync("src/components/SeoArticle.tsx", "utf8");
for (const [name, content] of [["FAQ",faqContent],["HowItWorks",howItWorks],["SeoArticle",seoHelp]]) {
  for (const unsupported of ["Скидка применится сразу","получи скидку мгновенно","почему они реально работают","Мы решили это","не передаём данные третьим лицам","добавляем новые купоны в день запуска"]) {
    assert.ok(!content.includes(unsupported), name+": remove unverified promise "+unsupported);
  }
}
assert.match(faqContent, /Admitad и Perfluence/);
assert.match(faqContent, /согласия/);
assert.match(faqContent, /итоговую сумму перед оплатой/);
assert.match(howItWorks, /проверь итоговую сумму/);
assert.match(seoHelp, /не подтверждает, что промокод подойдёт/);
const guidePage = fs.readFileSync("src/app/guide/page.tsx", "utf8");
assert.match(guidePage, /FAQ_ITEMS\.map/);
assert.match(guidePage, /<Faq \/>/);
console.log("Help and FAQ honest affiliate claims + shared structured answers PASS");

import { pickInlineArticlePromo } from "../src/lib/articlePromoPlacement.ts";

const nyBody = [
  "Введение о предновогодних покупках.",
  "## Закупаем продукты к столу заранее",
  "В сети **Глобус** по коду **p31fr6l** можно получить скидку 10% на доставку продуктов к новогоднему столу.",
  "## Развлечения на каникулах: Start.ru",
  "Новые пользователи START могут активировать код pf24b5xgj555.",
];
const startCoupon = {
  id: 1,
  promocode: { id: 1, code: "pf24b5xgj555", bonusName: "25 дней бесплатно", terms: "", expires: "2026-12-31", isHit: true, isUniversal: false, isFirstOrderOnly: true, customerTypeLabel: "", region: "RU", isBarcode: false, barcodeImage: null, group: "perfluence" },
  store: { id: 1623, slug: "start-ru", name: "Start.ru", category: "Онлайн-кинотеатры", categorySlug: "onlayn-kinoteatry", logo: "", site: "", about: "", activeBloggers: 10 },
  affiliate: { link: "", landingLink: "", ordMarker: "", ordText: "" },
  extraLinks: [],
};
const globusCoupon = {
  id: 2,
  promocode: { id: 2, code: "p31fr6l", bonusName: "Скидка 10% от 5500 ₽", terms: "", expires: "2026-12-31", isHit: false, isUniversal: true, isFirstOrderOnly: false, customerTypeLabel: "", region: "RU", isBarcode: false, barcodeImage: null, group: "perfluence" },
  store: { id: 266, slug: "globus", name: "Глобус", category: "Доставка продуктов", categorySlug: "dostavka-produktov", logo: "", site: "", about: "", activeBloggers: 10 },
  affiliate: { link: "", landingLink: "", ordMarker: "", ordText: "" },
  extraLinks: [],
};
const nyInline = pickInlineArticlePromo(nyBody, [startCoupon, globusCoupon]);
assert.equal(nyInline.insertAfterIndex, 2, "Inline promo must never break between an H2 heading and its first paragraph");
assert.equal(nyInline.coupon?.store.slug, "globus", "Grocery section must pair with Globus coupon, not Start.ru cinema coupon");
assert.equal(
  article.includes('related.some((r) => r.href === "/collections/finansy-i-karty")'),
  false,
  "Retail articles with a finance collection link in related must not be reclassified as finance articles",
);
assert.ok(
  article.includes('isFinanceArticle && c.promocode.group === "pampadu" && Boolean(c.promocode.productType)'),
  "Only typed finance products receive finance-article priority boost",
);

console.log("SEO truthful Offer/Article structured-data tests PASS");

// The current guide must agree with the exact active website placement and
// must not fall back to a generic unrelated offer when that placement expires.
const { getArticle } = await import("../src/lib/articles.ts");
const { reviewedArticleCouponScope } = await import("../src/lib/reviewedArticleCouponScope.ts");
const startGuide = getArticle("promokody-start-ru-gayd-2026");
assert.match(JSON.stringify(startGuide), /pf38bxpf773r/u);
assert.match(startGuide.title, /30 дней за 0 ₽/u);
assert.doesNotMatch(JSON.stringify(startGuide), /pf24b5xgj555/u);
assert.equal(startGuide.ctaButton.href, "/store/start-ru#offers");
assert.doesNotMatch(JSON.stringify(getArticle("promokody-kinopoisk-ivi-premier-2026")), /pf24b5xgj555/u);
const premierGuide = getArticle("promokody-premier-podpiska");
assert.match(JSON.stringify(premierGuide), /55fnncd8/u);
assert.match(JSON.stringify(premierGuide), /более 30 дней/u);
assert.doesNotMatch(JSON.stringify(premierGuide), /dcjutya4|180 дней|2RanykSwE92|sites\/chp8bj/u);
assert.equal(premierGuide.ctaButton.href, "/store/premier#offers");
const dodoGuide = getArticle("promokody-dodo-pizza");
assert.match(JSON.stringify(dodoGuide), /подтверждённых действующих промокодов/u);
assert.doesNotMatch(JSON.stringify(dodoGuide), /ZJ90DNLU8D|J8NIMGRGK9|UVTBG1DV24|72CVVN52RD/u);
assert.ok(dodoGuide.related.some((r) => r.href === "https://dodopizza.ru/"));
assert.ok(dodoGuide.related.some((r) => r.href === "https://dodopizza.ru/voronezh"));
const correctStart = {...startCoupon, id: 1759577015586, promocode: {...startCoupon.promocode, code: "pf38bxpf773r"}, affiliate: {link: "https://start.prfl.me/sites/diaot6?erid=2RanymZBxtk", landingLink: "https://start.prfl.me/sites/diaot6?erid=2RanymZBxtk", ordMarker: "2RanymZBxtk", ordText: "Реклама. ООО СТАРТ.РУ, ИНН 7728374780. erid: 2RanymZBxtk"}};
const correctPremier = {...startCoupon, id: 1752222115508, store: {...startCoupon.store, slug: "premier"}, promocode: {...startCoupon.promocode, code: "55fnncd8"}, affiliate: {link: "https://premier.prfl.me/sites/ih509h?erid=2RanykmGgTn", landingLink: "https://premier.prfl.me/sites/ih509h?erid=2RanykmGgTn", ordMarker: "2RanykmGgTn", ordText: "Реклама. ООО ПРЕМЬЕР. erid: 2RanykmGgTn"}};
const wrongStart = {...correctStart, affiliate: {...correctStart.affiliate, link: "https://start.prfl.me/smart_zakupka/wrong?erid=2RanymZBxtk"}};
const wrongPremier = {...correctPremier, affiliate: {...correctPremier.affiliate, ordMarker: "WRONG"}};
const wrongLanding = {...correctPremier, affiliate: {...correctPremier.affiliate, landingLink: "https://premier.prfl.me/smart_zakupka/wrong?erid=2RanykmGgTn"}};
const allReviewed = [globusCoupon, wrongStart, correctStart, wrongPremier, wrongLanding, correctPremier];
assert.deepEqual(reviewedArticleCouponScope(startGuide.slug, allReviewed), [correctStart]);
assert.deepEqual(reviewedArticleCouponScope(premierGuide.slug, allReviewed), [correctPremier]);
assert.deepEqual(reviewedArticleCouponScope(startGuide.slug, [wrongStart, globusCoupon]), []);
assert.deepEqual(reviewedArticleCouponScope(premierGuide.slug, [wrongPremier, wrongLanding, globusCoupon]), []);
assert.deepEqual(reviewedArticleCouponScope(dodoGuide.slug, allReviewed), []);
assert.equal(reviewedArticleCouponScope("unrelated-guide", allReviewed), allReviewed, "No global change to guide selection");
assert.match(article, /const reviewedPool = reviewedArticleCouponScope\(slug, articleCouponPool\)/u);
assert.match(article, /const hits = reviewedPool\.filter/u, "Generic fallback must use same scoped pool");
console.log("Reviewed START/PREMIER/Dodo guide copy and exact placement scope PASS");

// Article bylines and section navigation are part of the ordinary SEO CI gate.
await import("./test-article-presentation.mjs");
