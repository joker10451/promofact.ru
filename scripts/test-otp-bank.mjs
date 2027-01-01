import assert from "node:assert";
import fs from "node:fs";
import crypto from "node:crypto";
import { getActivePromoBanners } from "../src/lib/promoBanners.ts";
import { getCoupons, getAllStores } from "../src/lib/perfluence.ts";
import { isCouponActive } from "../src/lib/couponExpiry.ts";

console.log("=== Тестирование оффера и баннера ОТП Банк (Дебетовая ОТП Карта) ===");

const publicImagePath = "public/images/otp-bank-debet-card.png";
const EXPECTED_IMAGE_SHA256 = "200bd9de78a2fd6d0641f4fee72eecc25e269c7aaee21641b5a105396c0fffa8";
const EXPECTED_IMAGE_SIZE = 5165180;

// 1. Проверка файла изображения в public/images
assert(fs.existsSync(publicImagePath), "Файл public/images/otp-bank-debet-card.png должен существовать");
const publicBuf = fs.readFileSync(publicImagePath);
assert.strictEqual(publicBuf.length, EXPECTED_IMAGE_SIZE, `Размер изображения должен быть ровно ${EXPECTED_IMAGE_SIZE} байт`);

const publicHash = crypto.createHash("sha256").update(publicBuf).digest("hex");
console.log("Image size:", publicBuf.length, "bytes");
console.log("Image SHA256:", publicHash);
assert.strictEqual(publicHash, EXPECTED_IMAGE_SHA256, "Изображение в public/images должно строго совпадать с эталонным SHA256");
console.log("✓ Подтверждено: байты изображения строго идентичны эталонному макету");

// 2. Проверка баннера (активен в период 2026-10-01..2026-11-30, автоматически скрыт после 2026-11-30)
const promoWindowMs = Date.parse("2026-11-15T12:00:00+03:00");
const banners = getActivePromoBanners({ storeSlug: "otp-bank", now: promoWindowMs });
assert(banners.length > 0, "Должен быть активный баннер для otp-bank в период акции");
const banner = banners.find((b) => b.id === "otp-bank-debet-card-2026");
assert(banner, "Баннер otp-bank-debet-card-2026 должен существовать");
assert.strictEqual(
  getActivePromoBanners({ storeSlug: "otp-bank", now: Date.parse("2026-12-01T12:00:00+03:00") }).some((b) => b.id === "otp-bank-debet-card-2026"),
  false,
  "После 30 ноября баннер otp-bank-debet-card-2026 должен автоматически скрываться"
);
for (const slug of ["pyaterochka", "goldapple"]) {
  assert.equal(
    getActivePromoBanners({ storeSlug: slug, now: promoWindowMs }).some((b) => b.id === "otp-bank-debet-card-2026"),
    false,
    `Баннер ОТП не должен перекрывать купоны магазина ${slug}`
  );
}
assert.strictEqual(banner.creativeOnly, true, "creativeOnly должно быть true для показа макета как есть");
assert.strictEqual(banner.maxDisplayWidth, 900, "maxDisplayWidth должно быть 900 для полировки размера баннера");
assert.strictEqual(banner.imageWidth, 2600, "imageWidth должен оставаться 2600 для сохранения aspect ratio");
assert.strictEqual(banner.imageHeight, 1856, "imageHeight должен оставаться 1856 для сохранения aspect ratio");
assert.strictEqual(banner.image, "/images/otp-bank-debet-card.png", "Путь к изображению баннера должен совпадать");
assert(banner.exactCopy, "exactCopy должен присутствовать");
assert(banner.exactCopy.includes("Подарок за оформление дебетовой ОТП Карты!"), "exactCopy должен содержать заголовок акции");
assert(banner.exactCopy.includes("https://otpsert.prfl.me/sites/q3n058?erid=2RanynrNE1y"), "exactCopy должен содержать точную партнерскую ссылку");
assert(banner.exactCopy.includes("сертификат на 2000 ₽"), "exactCopy должен содержать сумму сертификата 2000 ₽");
assert(banner.exactCopy.includes("7708001614"), "exactCopy должен содержать ИНН 7708001614");
assert(banner.ordText && banner.ordText.includes("2RanynrNE1y"), "ordText должен содержать erid 2RanynrNE1y");
console.log("✓ Подтверждено: баннер активен, creativeOnly=true, exactCopy и маркировка ОРД корректны");

// 3. Проверка исторического каталога на дату макета, без продления офферов.
const currentNow = Date.now;
let historicalCoupons;
try {
  Date.now = () => promoWindowMs;
  const stores = await getAllStores();
  assert(stores.some((s) => s.slug === "otp-bank"), "Магазин otp-bank должен присутствовать в историческом каталоге");
  historicalCoupons = (await getCoupons()).filter((c) => c.store.slug === "otp-bank");
  assert(historicalCoupons.length > 0, "В период акции должны быть активные предложения otp-bank");
} finally {
  Date.now = currentNow;
}
const currentStores = await getAllStores();
assert(currentStores.some((s) => s.slug === "otp-bank"), "Страница otp-bank сохраняется после завершения акций");
const currentCoupons = (await getCoupons()).filter((c) => c.store.slug === "otp-bank");
const expiredHistorical = historicalCoupons.filter(c => !isCouponActive(c.promocode.expires));
assert(currentCoupons.every(c => isCouponActive(c.promocode.expires)), "В каталоге должны оставаться только действующие предложения");
assert(currentCoupons.every(c => !expiredHistorical.some(old => old.id === c.id && old.promocode.expires === c.promocode.expires)), "Истёкшие исторические предложения не должны возвращаться без подтверждённого продления");
assert(currentCoupons.every(c => c.id !== 147 || c.affiliate.ordMarker), "Неопознанный OTP виджет не должен публиковаться без маркировки");
for (const coupon of [...historicalCoupons, ...currentCoupons]) {
  assert(coupon.affiliate?.ordMarker, `У оффера otp-bank (${coupon.id}) должен быть ordMarker`);
  assert(coupon.affiliate?.ordText?.includes(coupon.affiliate.ordMarker), `ordText otp-bank должен содержать erid ${coupon.affiliate.ordMarker}`);
  assert(coupon.affiliate?.link.includes(coupon.affiliate.ordMarker), "Партнерская ссылка купона должна содержать erid");
}
console.log("✓ Подтверждено: исторический оффер имел маркировку, завершённые предложения не возвращаются");

console.log("🎉 Все проверки оффера ОТП Банк успешно пройдены!");
