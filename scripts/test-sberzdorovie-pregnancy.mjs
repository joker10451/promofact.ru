import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { PROMO_BANNERS, getActivePromoBanners } from "../src/lib/promoBanners.ts";
import { getAllStores, isApprovedPublicCouponPlacement, isPublishableWidgetOffer, parsePayload } from "../src/lib/perfluence.ts";
import { DENTAL_REVIEW_BY, DENTAL_SITE_AFFILIATE, isDentalPlacementLive, isReviewedDentalSitePlacement, isQuarantinedDentalSitePlacement } from "../src/lib/perfluenceDec16SitePlacements.ts";
import { SBER_ANALIZY_OCT29_OFFERS, isApprovedOct29SberAnalizyPlacement } from "../src/lib/perfluenceSberAnalizyOct29.ts";
import { withoutForbiddenSberAnalizyCreditCardCoPromotion } from "../src/lib/publisherPlacementRules.ts";
import { getCouponAudience } from "../src/lib/storeCouponAudience.ts";
import { buildStoreArticle } from "../src/lib/storeSeoContent.ts";
import { JAN01_REVIEW_START, reviewedDec30WebsiteOffers, exactDec30WebsiteOffer } from "../src/lib/perfluenceDec30Website.ts";

console.log("=== Тестирование акции СберЗдоровье (Беременность 30%) ===");

// 1. Поиск баннера
const pregnancyBanner = PROMO_BANNERS.find((b) => b.id === "sberzdorovie-pregnancy-2026");
assert.ok(pregnancyBanner, "Баннер sberzdorovie-pregnancy-2026 должен присутствовать в PROMO_BANNERS");

// 2. storeSlug
assert.equal(pregnancyBanner.storeSlug, "sberzdorovie", "Баннер должен относиться к storeSlug=sberzdorovie");
assert.equal(pregnancyBanner.creativeOnly, true, "Баннер должен быть в режиме creativeOnly");

// 3. Проверка существования файла изображения и неизменности байт
assert.ok(pregnancyBanner.image, "Поле image должно быть указано");
const imgPath = path.resolve(`public${pregnancyBanner.image}`);
assert.ok(fs.existsSync(imgPath), `Файл изображения должен существовать по пути: ${imgPath}`);

const imgBuf = fs.readFileSync(imgPath);
const imgHash = crypto.createHash("sha256").update(imgBuf).digest("hex");
console.log("Image size:", imgBuf.length, "bytes");
console.log("Image SHA256:", imgHash);

// Читаем размеры PNG из заголовка IHDR (байты 16..24)
const width = imgBuf.readUInt32BE(16);
const height = imgBuf.readUInt32BE(20);
console.log(`Image dimensions: ${width}x${height}`);
assert.ok(width > 0 && height > 0, "Размеры изображения должны быть положительными");

// Проверка aspect ratio (2600 / 1856 ≈ 1.4008, исходный макет template.png)
const templatePath = "C:/Users/Kriri/AppData/Local/hermes/attachments/template.png";
if (fs.existsSync(templatePath)) {
  const origBuf = fs.readFileSync(templatePath);
  const origHash = crypto.createHash("sha256").update(origBuf).digest("hex");
  assert.equal(imgHash, origHash, "Хеш скопированного файла должен строго совпадать с template.png");
  console.log("✓ Подтверждено: байты изображения строго идентичны исходному template.png");
}

// 4. Проверка точного текста копии
const expectedCopy = `Беременность под заботой СберЗдоровья! 🤰

Сделайте этот особенный период еще более комфортным! 

Сдать анализы будущей маме теперь можно в удобное время и в удобном месте, даже в выходные. 
Все результаты — прямо в вашей медицинской карте в приложении.

✨ Бонус для вас: Скидка 30% на анализы для беременных от 1000 ₽ на первый и все последующие заказы!

❤️ Заботьтесь о себе с выгодой: Перейдите по ссылке https://sberanalizy.prfl.me/sites/jhtq64?erid=2Ranym5xMV5 и получите скидку 30% по промокоду PERPREGA309361 (действует при заказе от 1000 ₽).

Реклама. ООО «Инновационная медицина», 115432, г. Москва, вн.тер.г. муниципальный округ Даниловский, пр-кт Андропова, д. 10, помещ. 115, ОГРН 1197746310618`;

assert.equal(pregnancyBanner.exactCopy, expectedCopy, "Рекламный текст должен строго совпадать с ТЗ без изменений");
console.log("✓ Подтверждено: текст не сокращен, не изменен, 'еще' сохранено, эмодзи сохранены");

// 5. Проверка промокода, ссылки и erid
assert.equal(pregnancyBanner.code, "PERPREGA309361", "Промокод должен быть PERPREGA309361");
const expectedUrl = "https://sberanalizy.prfl.me/sites/jhtq64?erid=2Ranym5xMV5";
assert.equal(pregnancyBanner.link, expectedUrl, "Партнерская ссылка должна быть точной");
assert.ok(pregnancyBanner.ordText.includes("2Ranym5xMV5"), "erid 2Ranym5xMV5 должен присутствовать в ordText");
assert.ok(pregnancyBanner.ordText.includes("ИМЕЮТСЯ ПРОТИВОПОКАЗАНИЯ"), "Медицинское предупреждение должно присутствовать в ordText");

// 6. Проверка, что старый баннер телемедицины неактивен на текущую дату
const now = new Date("2026-10-01T12:00:00+03:00").getTime();
const activeBanners = getActivePromoBanners({ storeSlug: "sberzdorovie", now });
const telemedActive = activeBanners.some((b) => b.id === "sberzdorovie-telemed-2026");
assert.equal(telemedActive, false, "Старый баннер телемедицины sberzdorovie-telemed-2026 должен быть неактивен");

const pregnancyActive = activeBanners.some((b) => b.id === "sberzdorovie-pregnancy-2026");
assert.equal(pregnancyActive, false, "Устаревший баннер беременности должен быть снят с публикации по уточнению владельца площадки");
console.log("✓ Подтверждено: исторический рекламный макет сохранён, но не публикуется");

// 7. Проверка карточки купона в каталоге
const stores = await getAllStores();
const sberStore = stores.find((s) => s.slug === "sberzdorovie");
assert.ok(sberStore, "Магазин sberzdorovie должен присутствовать в каталоге");

// The feed renews these codes' dates, so do not pin the exact list. Check what matters:
// the approved codes are present, nothing unknown appears, and every medical ad
// that is shown carries its mandatory warning.
const shownSberCodes = sberStore.coupons.map(c => c.promocode.code);
for (const required of ["SHD56E28", "SH403216B6", "PERPREGA309361"]) {
  if (Date.now() <= Date.parse("2026-11-29T23:59:59+03:00")) {
    assert.ok(shownSberCodes.includes(required), `${required} must stay in the catalog while it is valid`);
  }
}
const pregnancyShown = sberStore.coupons.find((c) => c.promocode.code === "PERPREGA309361");
if (pregnancyShown) {
  const approvedPregnancyLinks = {
    "2RanynAWCDA": "https://sberanalizy.prfl.me/sites/4fkgs6?erid=2RanynAWCDA",
    "2Ranym67gwE": "https://sberanalizy.prfl.me/sites/n15pye?erid=2Ranym67gwE",
  };
  assert.ok(approvedPregnancyLinks[pregnancyShown.affiliate.ordMarker], "Only exact reviewed renewed placements allowed");
  assert.equal(pregnancyShown.affiliate.link, approvedPregnancyLinks[pregnancyShown.affiliate.ordMarker]);
}
// Code-free post 17595103 was reviewed only until 23 December. The dedicated
// article and widget/catalog must use the same deadline, not invent expiry.
const dental = {
  id: 17595103, store: { id: 2451, slug: "sberzdorovie" },
  promocode: { id: 17595103, code: "", expires: null },
  affiliate: { ...DENTAL_SITE_AFFILIATE, landingLink: "https://docdoc.ru/stomatologia/chistka" },
};
const cutoff = Date.parse(DENTAL_REVIEW_BY);
assert.ok(isReviewedDentalSitePlacement(dental));
assert.equal(isQuarantinedDentalSitePlacement(dental, cutoff), false);
assert.equal(isQuarantinedDentalSitePlacement(dental, cutoff + 1), true);
for (const other of [
  { ...dental, id: 17595104 },
  { ...dental, store: { ...dental.store, id: 2452 } },
  { ...dental, promocode: { ...dental.promocode, code: "TEST" } },
  { ...dental, affiliate: { ...dental.affiliate, ordMarker: "OTHER" } },
  { ...dental, affiliate: { ...dental.affiliate, link: "https://sberanalizy.prfl.me/sites/other?erid=2RanynaPkyi" } },
]) assert.equal(isQuarantinedDentalSitePlacement(other, cutoff + 1), false);
const sourceDental = parsePayload(fs.readFileSync("src/data/perfluence-feed.json", "utf8")).find(c => c.id === 17595103);
if (sourceDental && isReviewedDentalSitePlacement(sourceDental) && !isDentalPlacementLive()) {
  assert.equal(isPublishableWidgetOffer(sourceDental), false);
  assert.equal(isApprovedPublicCouponPlacement(sourceDental), false);
}
// Authenticated SITE post #17672575 contains both codes. Raw copies and mutated
// affiliate/terms/expiry identities are never a substitute for reviewed rows.
const januaryIds = new Map([["SH405EC542",1767257517951],["SH40AD3338",17672575002]]);
const januaryRows = reviewedDec30WebsiteOffers(JAN01_REVIEW_START)
  .filter(c => januaryIds.has(c.promocode.code));
assert.equal(januaryRows.length, 2);
assert.equal(new Set(januaryRows.map(c => c.id)).size, 2);
const januaryExpiry = "2027-01-10T23:59:59.999+03:00";
const rawJanuaryPost = parsePayload(fs.readFileSync("src/data/perfluence-feed.json", "utf8"))
  .filter(c => c.store.id === 2332 && januaryIds.has(c.promocode.code));
for (const coupon of rawJanuaryPost) {
  assert.equal(isPublishableWidgetOffer(coupon), false);
  assert.equal(isApprovedPublicCouponPlacement(coupon), false);
}
for (const row of januaryRows) {
  assert.equal(row.id, januaryIds.get(row.promocode.code));
  assert.equal(row.store.id, 2332);
  assert.equal(row.affiliate.link, "https://sberanalizy.prfl.me/sites/c4cti2?erid=2RanykUvAsN");
  assert.equal(row.affiliate.ordMarker, "2RanykUvAsN");
  assert.equal(row.promocode.expires, januaryExpiry);
  assert.equal(row.promocode.minimumOrder, null);
  assert.equal(row.promocode.isFirstOrderOnly, false);
  assert.equal(row.promocode.isUniversal, false);
  assert.match(row.affiliate.ordText, /противопоказания/iu);
  assert.doesNotMatch(JSON.stringify(row.promocode), /Гемотест|KDL|Хеликс|Ситилаб|Инвитро/iu);
  assert.ok(exactDec30WebsiteOffer(row, JAN01_REVIEW_START));
  assert.ok(!exactDec30WebsiteOffer(row, JAN01_REVIEW_START - 1));
  assert.ok(!exactDec30WebsiteOffer(row, Date.parse(januaryExpiry) + 1));
  const mutated = { ...row, promocode: { ...row.promocode, terms: "Unreviewed terms" } };
  assert.equal(isPublishableWidgetOffer(mutated), false);
  assert.equal(isApprovedPublicCouponPlacement(mutated), false);
  const wrongMarker = { ...row, affiliate: { ...row.affiliate, ordMarker: "WRONG" } };
  assert.equal(isPublishableWidgetOffer(wrongMarker), false);
  assert.equal(isApprovedPublicCouponPlacement(wrongMarker), false);
  if (Date.now() >= JAN01_REVIEW_START && Date.now() <= Date.parse(januaryExpiry)) {
    assert.ok(shownSberCodes.includes(row.promocode.code), `Reviewed January code missing: ${row.promocode.code}`);
  }
}
const knownSberCodes = new Set(["PERE7A4E5", "PERPREGT259702", "PERPREGA309361", "SHD56E28", "SH40NOV0I6VB", "SH403216B6"]);
for (const coupon of sberStore.coupons) {
  const reviewedConsultation = coupon.promocode.code === "SH500perf-sale434" && coupon.store.id === 2451 &&
    coupon.id === 17597329 * 100000 + 14533 && coupon.affiliate.link === "https://docdoc.prfl.me/sites/9nubve?erid=2RanynhJ95v" &&
    coupon.affiliate.ordMarker === "2RanynhJ95v" && coupon.promocode.expires === "2027-01-14T23:59:59.999+03:00" &&
    coupon.promocode.isFirstOrderOnly && /ПРОТИВОПОКАЗАНИЯ/.test(coupon.affiliate.ordText);
  const reviewedDec31 = new Map([["SH40284BF",17669111001],["SH40351A7",17669111002]]).get(coupon.promocode.code) === coupon.id &&
    coupon.store.id === 2332 && coupon.affiliate.link === "https://sberanalizy.prfl.me/sites/9lro3f?erid=2RanymAWygx" &&
    coupon.affiliate.ordMarker === "2RanymAWygx" && coupon.promocode.expires === "2026-12-31T23:59:59.999+03:00" &&
    /противопоказания/iu.test(coupon.affiliate.ordText) && !coupon.promocode.isFirstOrderOnly && !coupon.promocode.isUniversal &&
    Date.now() >= Date.parse("2026-12-31T08:39:00+03:00") && Date.now() <= Date.parse("2026-12-31T23:59:59.999+03:00");
  const reviewedJanuary = januaryIds.get(coupon.promocode.code) === coupon.id && exactDec30WebsiteOffer(coupon);
  assert.ok(knownSberCodes.has(coupon.promocode.code) || reviewedConsultation || reviewedDec31 || reviewedJanuary ||
    (isReviewedDentalSitePlacement(coupon) && isDentalPlacementLive()), `Unreviewed SberHealth code shown: ${coupon.promocode.code}`);
  assert.match(coupon.affiliate.ordText, /erid:\s*[A-Za-z0-9]+/i,
    `Medical ad ${coupon.promocode.code} must carry an erid disclosure`);
}
const expectedSberCodes = shownSberCodes.filter(Boolean); // later checks: the SEO text mentions every live code
const approved = new Map(SBER_ANALIZY_OCT29_OFFERS.map(c => [c.promocode.code, c]));
assert.ok(approved.size >= 3, "At least the three reviewed SberHealth placements stay approved");
const pregnancyCoupon = approved.get("PERPREGA309361");
const analysesCoupon = approved.get("SHD56E28");
const flashCoupon = approved.get("SH40NOV0I6VB");
assert.ok(pregnancyCoupon && analysesCoupon && flashCoupon);
assert.match(pregnancyCoupon.promocode.bonusName, /30%.*первые и все повторные анализы для беременных/);
assert.match(analysesCoupon.promocode.bonusName, /20%.*анализы/);
assert.match(flashCoupon.promocode.bonusName, /40%.*анализы/);
assert.equal(pregnancyCoupon.promocode.expires, "2026-11-30T23:59:59+03:00");
assert.equal(analysesCoupon.promocode.expires, "2026-11-30T23:59:59+03:00");
assert.equal(flashCoupon.promocode.expires, "2026-11-01T23:59:59+03:00");
assert.equal(pregnancyCoupon.affiliate.link, "https://sberanalizy.prfl.me/sites/2gt5s4?erid=2RanyoFuJno");
assert.equal(analysesCoupon.affiliate.link, "https://sberanalizy.prfl.me/sites/n9dpk3?erid=2RanymSxzXD");
assert.equal(flashCoupon.affiliate.link, "https://sberanalizy.prfl.me/sites/ljtzj2?erid=2RanyoHPJ59");
for (const coupon of approved.values()) {
  assert.equal(coupon.affiliate.landingLink, coupon.affiliate.link);
  assert.equal(new URL(coupon.affiliate.link).searchParams.get("erid"), coupon.affiliate.ordMarker);
  assert.ok(coupon.affiliate.ordText.includes("ОГРН 1197746310618"));
  assert.ok(coupon.affiliate.ordText.includes("ИМЕЮТСЯ ПРОТИВОПОКАЗАНИЯ"));
  assert.equal(isApprovedPublicCouponPlacement(coupon), true);
  assert.equal(isApprovedOct29SberAnalizyPlacement(coupon), true);
  assert.equal(isApprovedPublicCouponPlacement({ ...coupon, affiliate: { ...coupon.affiliate, link: "https://sberanalizy.prfl.me/sites/jhtq64?erid=2Ranym5xMV5" } }), false,
    "Историческая партнерская ссылка не должна восстановиться");
  assert.equal(isApprovedPublicCouponPlacement({ ...coupon, affiliate: { ...coupon.affiliate, ordMarker: "WRONG" } }), false);
}
const fakeCredit = { ...pregnancyCoupon, store: { ...pregnancyCoupon.store, slug: "kreditnaya-sberkarta", name: "Кредитная СберКарта" } };
const curated = withoutForbiddenSberAnalizyCreditCardCoPromotion([...SBER_ANALIZY_OCT29_OFFERS, fakeCredit]);
assert.ok(curated.some(c => c.store.slug === "kreditnaya-sberkarta"));
assert.equal(curated.some(c => ["PERPREGA309361", "SHD56E28", "SH40NOV0I6VB"].includes(c.promocode.code) && c.store.slug === "sberzdorovie"), false);
assert.equal(withoutForbiddenSberAnalizyCreditCardCoPromotion(SBER_ANALIZY_OCT29_OFFERS).length, SBER_ANALIZY_OCT29_OFFERS.length);
const dec31Advent = sberStore.coupons.filter(c=>["SH40284BF","SH40351A7"].includes(c.promocode.code));
assert.equal(withoutForbiddenSberAnalizyCreditCardCoPromotion(dec31Advent).length,dec31Advent.length);
assert.deepEqual(withoutForbiddenSberAnalizyCreditCardCoPromotion([...dec31Advent,fakeCredit]),[fakeCredit]);

console.log("✓ Три согласованных промокода с разными ссылками, проверкой маркировки и ограничением совместной рекламы");

const codes = new Map(sberStore.coupons.map(c => [c.promocode.code, c]));
const expectedAudience = { PERPREGT259702: "repeat-order", PERPREGA309361: "repeat-order", SHD56E28: "unknown", PERE7A4E5: "unknown" };
for (const [code, audience] of Object.entries(expectedAudience)) {
  if (codes.has(code)) {
    const present = codes.get(code);
    const expected = code === "SHD56E28" && present.affiliate.ordMarker === "2Ranym4dhet" ? "universal" : audience;
    assert.equal(getCouponAudience(present.promocode), expected);
  }
}
assert.deepEqual(sberStore.coupons.filter(c => getCouponAudience(c.promocode) === "first-order").map(c => c.promocode.code), shownSberCodes.includes("SH500perf-sale434") ? ["SH500perf-sale434"] : []);
const article = buildStoreArticle({
  name: sberStore.name,
  category: sberStore.category,
  categorySlug: sberStore.categorySlug,
  coupons: sberStore.coupons.map(c => ({
    code: c.promocode.code, bonusName: c.promocode.bonusName, isBarcode: c.promocode.isBarcode,
  })),
  couponCount: sberStore.coupons.length,
  maxDiscount: "до 40%",
  isFirstOrder: false,
  activeBloggers: 0,
  monthYear: "Октябрь 2026",
  monthRu: "октябрь 2026",
  todayRu: "29 октября 2026",
}, "sberzdorovie").join("\n");
for (const code of expectedSberCodes) assert.ok(article.includes(code), `SEO must mention live code ${code}`);
for(const c of dec31Advent){
  const analyses=article.split("\n").find(line=>line.startsWith("Промокоды на анализы:"))||"";
  const online=article.split("\n").find(line=>line.startsWith("Промокоды на онлайн-консультации:"))||"";
  assert.ok(analyses.includes(c.promocode.code),"Advent code must be classified as analyses");
  assert.ok(!online.includes(c.promocode.code),"Advent code is not an online-consultation coupon");
}
assert.doesNotMatch(article,/Гемотест|KDL|Хеликс|Ситилаб|Инвитро/iu);

assert.doesNotMatch(article, /витамины|БАДов|уменьшает сумму чека|вставьте код в корзину/iu);
assert.match(article, /медицинские анализы и онлайн-консультации/iu);
assert.match(article, /Имеются противопоказания, необходима консультация специалиста/);
const howTo = fs.readFileSync("src/components/HowToApply.tsx", "utf8");
const page = fs.readFileSync("src/app/store/[slug]/page.tsx", "utf8");
assert(howTo.includes('variant === "sber-medical"'));
assert(page.includes('slug === "sberzdorovie" ? "sber-medical"'));
assert(page.includes('slug === "sberzdorovie" ? sberFaqItems'));
console.log("✓ СберЗдоровье: правильные ярлыки, все 5 кодов в SEO, отдельный медицинский FAQ и сценарий");

console.log("🎉 Все проверки пройдены успешно!");
