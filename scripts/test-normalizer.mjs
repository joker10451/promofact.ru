/**
 * scripts/test-normalizer.mjs
 * Автоматизированный тестовый сьют нормализатора Admitad и регрессионных тестов каталога.
 * Тестирует РЕАЛЬНЫЕ продакшен-модули проекта (src/lib/admitadNormalizer.ts, categoryTaxonomy.ts, sync-catalog.mjs).
 * Запуск: node --experimental-strip-types scripts/test-normalizer.mjs
 */

import assert from "node:assert";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { register } from "node:module";
import { pathToFileURL } from "node:url";

// Подключаем загрузчик модулей для прозрачного резолва @/lib -> src/lib в ESM/TS
register("./scripts/ts-loader.mjs", pathToFileURL("./"));

const {
  stripHtml,
  extractMinimumOrder,
  cleanConditionText,
  normalizeAdmitadCoupon,
  validateOffer,
} = await import("@/lib/admitadNormalizer");

const { canonicalCategorySlug } = await import("@/lib/categoryTaxonomy");
const { parseDateTs, filterExpiredOffers } = await import("./sync-catalog.mjs");

console.log("================================================================================");
console.log("🚀 ЗАПУСК ТЕСТОВ ПРОДАКШЕН-НОРМАЛИЗАТОРА ADMITAD И РЕГРЕССИОННОГО СЬЮТА");
console.log("================================================================================\n");

let passed = 0;

// Test 1: Процентная скидка
{
  const res = normalizeAdmitadCoupon({
    id: 1,
    name: "Скидка 55% на первый заказ от 700 рублей",
    description: "Полные правила акции",
    discount: "55%",
    promocode: "PROMO55",
    customerType: "new_customers",
  });
  assert.strictEqual(res.discount.formatted, "−55%", "Test 1 failed: discount formatted");
  assert.strictEqual(res.discount.value, 55, "Test 1 failed: discount value");
  console.log("✓ Test 1: Процентная скидка 55% -> −55% (PASS)");
  passed++;
}

// Test 2: Фиксированная скидка 1050 RUB
{
  const res = normalizeAdmitadCoupon({
    id: 2,
    name: "Скидка 1050 RUB на заказ букетов",
    description: "Условия",
    discount: "1050 RUB",
    promocode: "FLOWERS1050",
    customerType: "all_customers",
  });
  assert.strictEqual(res.discount.formatted.replace(/\s+/g, " "), "−1 050 ₽", "Test 2 failed");
  console.log("✓ Test 2: Фиксированная скидка 1050 RUB -> −1 050 ₽ (PASS)");
  passed++;
}

// Test 3: Промокод существует -> CTA: Скопировать код
{
  const res = normalizeAdmitadCoupon({
    id: 3,
    name: "Скидка 20%",
    description: "Описание",
    discount: "20%",
    promocode: "SALE20",
    customerType: "all_customers",
  });
  assert.strictEqual(res.ctaText, "Скопировать код", "Test 3 failed");
  console.log("✓ Test 3: Промокод существует -> CTA: Скопировать код (PASS)");
  passed++;
}

// Test 4: Промокода нет -> CTA: Получить предложение
{
  const res = normalizeAdmitadCoupon({
    id: 4,
    name: "Скидка 30% в каталоге",
    description: "Описание",
    discount: "30%",
    promocode: "Not required",
    customerType: "all_customers",
  });
  assert.strictEqual(res.ctaText, "Получить предложение", "Test 4 failed");
  assert.strictEqual(res.promoCode, null, "Test 4 failed: promoCode must be null");
  console.log("✓ Test 4: Промокода нет -> CTA: Получить предложение (PASS)");
  passed++;
}

// Test 5: HTML в description
{
  const res = normalizeAdmitadCoupon({
    id: 5,
    name: "Скидка 15%",
    description: "<p>Купон <b>действует</b> на <a href='#'>товары</a>&nbsp;для дома.</p>",
    discount: "15%",
    promocode: "HOME15",
    customerType: "all_customers",
  });
  assert.ok(!res.fullDescription.includes("<p>"), "Test 5 failed: HTML exists");
  assert.ok(!res.fullDescription.includes("&nbsp;"), "Test 5 failed: HTML entities exist");
  assert.strictEqual(res.fullDescription, "Купон действует на товары для дома.", "Test 5 failed: clean text");
  console.log("✓ Test 5: HTML в description полностью очищен (PASS)");
  passed++;
}

// Test 6: Очень длинное описание
{
  const longDesc =
    "Скидка 55% на первый заказ от 700 руб. Промокод действует на товары из каталога. Предложение распространяется на новых пользователей. Не суммируется с другими предложениями. " +
    "Правила использования: добавьте товар в корзину, перейдите к оформлению, укажите промокод в специальном поле ввода и нажмите кнопку 'Применить'.";
  const res = normalizeAdmitadCoupon({
    id: 6,
    name: "Скидка 55% на первый заказ от 700 руб",
    description: longDesc,
    discount: "55%",
    promocode: "NEW55",
    customerType: "new_customers",
  });
  assert.ok(res.shortDescription.length < 50, "Test 6 failed: shortDescription is too long");
  assert.strictEqual(res.fullDescription, longDesc, "Test 6 failed: fullDescription must be preserved");
  console.log("✓ Test 6: Лаконичный shortDescription и сохранённый fullDescription (PASS)");
  passed++;
}

// Test 7: Первый заказ (new_customers)
{
  const res = normalizeAdmitadCoupon({
    id: 7,
    name: "Скидка 10% для новых клиентов",
    description: "Только для новых клиентов",
    discount: "10%",
    promocode: "FIRST10",
    customerType: "new_customers",
  });
  assert.strictEqual(res.customerType, "new_customers", "Test 7 failed: customerType");
  assert.strictEqual(res.customerTypeLabel, "Первый заказ", "Test 7 failed: label");
  console.log("✓ Test 7: customer_type=new_customers -> 'Первый заказ' (PASS)");
  passed++;
}

// Test 8: Подарок к заказу (не 0%)
{
  const res = normalizeAdmitadCoupon({
    id: 8,
    name: "Ролл Калифорния в подарок при заказе от 1500 ₽",
    description: "Добавьте ролл и примените промокод",
    discount: "",
    promocode: "ROLLGIFT",
    customerType: "all_customers",
  });
  assert.strictEqual(res.type, "gift", "Test 8 failed: type must be gift");
  assert.strictEqual(res.discount, null, "Test 8 failed: discount must be null for gift");
  assert.strictEqual(res.title, "Ролл в подарок", "Test 8 failed: title");
  console.log("✓ Test 8: Подарок к заказу распознан корректно (type=gift, discount=null) (PASS)");
  passed++;
}

// Test 9: Бесплатная доставка
{
  const res = normalizeAdmitadCoupon({
    id: 9,
    name: "Бесплатная доставка от 2000 ₽",
    description: "Бесплатная доставка по промокоду",
    discount: "",
    promocode: "FREESHIP",
    customerType: "all_customers",
  });
  assert.strictEqual(res.type, "free_shipping", "Test 9 failed: type");
  assert.strictEqual(res.discount.formatted, "Бесплатная доставка", "Test 9 failed: formatted");
  console.log("✓ Test 9: Бесплатная доставка распознана как free_shipping (PASS)");
  passed++;
}

// Test 10: Истёкший купон
{
  const res = normalizeAdmitadCoupon({
    id: 10,
    name: "Скидка 40%",
    description: "Старая акция",
    discount: "40%",
    promocode: "OLD40",
    customerType: "all_customers",
    dateEnd: "2020-01-01T00:00:00",
  });
  assert.strictEqual(res.status, "expired", "Test 10 failed: status must be expired");
  assert.strictEqual(validateOffer(res), false, "Test 10 failed: validateOffer must return false");
  console.log("✓ Test 10: Истёкший купон помечен как expired и отфильтрован (PASS)");
  passed++;
}

// Test 11: Gift with minimum order
{
  const res = normalizeAdmitadCoupon({
    id: 11,
    name: "Фреш ролл с креветкой и авокадо в подарок при каждом заказе от 4 299 ₽",
    description: "Подарок к заказу",
    discount: "4299 RUB",
    promocode: "FRESH4299",
    customerType: "all_customers",
  });
  assert.strictEqual(res.type, "gift", "Test 11 failed: type must be gift");
  assert.strictEqual(res.discount, null, "Test 11 failed: discount must be null");
  assert.ok(res.minimumOrder, "Test 11 failed: minimumOrder must exist");
  assert.strictEqual(res.minimumOrder.value, 4299, "Test 11 failed: minimumOrder.value === 4299");
  console.log("✓ Test 11: Gift with minimum order (type=gift, discount=null, minOrder=4299) (PASS)");
  passed++;
}

// Test 12: Gift must never become discount
{
  const res = normalizeAdmitadCoupon({
    id: 12,
    name: "Пицца в подарок при заказе от 1 200 ₽",
    description: "Подарок к заказу",
    discount: "1200 RUB",
    promocode: "PIZZAGIFT",
    customerType: "all_customers",
  });
  assert.strictEqual(res.discount, null, "Test 12 failed: normalized.discount === null");
  console.log("✓ Test 12: Gift must never become discount (normalized.discount === null) (PASS)");
  passed++;
}

// Test 13: Minimum order extraction
{
  const extracted1 = extractMinimumOrder("в подарок при каждом заказе от 4 299 ₽");
  const extracted2 = extractMinimumOrder("от 4 299 руб.");
  const extracted3 = extractMinimumOrder("от 4.299 рублей");
  const extracted4 = extractMinimumOrder("при заказе на сумму от 4299");
  assert.strictEqual(extracted1?.value, 4299, "Test 13 failed: extracted1");
  assert.strictEqual(extracted2?.value, 4299, "Test 13 failed: extracted2");
  assert.strictEqual(extracted3?.value, 4299, "Test 13 failed: extracted3");
  assert.strictEqual(extracted4?.value, 4299, "Test 13 failed: extracted4");
  console.log("✓ Test 13: Minimum order extraction (4299 from various formats) (PASS)");
  passed++;
}

// Test 14: Customer type conflict
{
  const res = normalizeAdmitadCoupon({
    id: 14,
    name: "Скидка 10%",
    description: "Промокод действует для всех пользователей на любые заказы",
    discount: "10%",
    promocode: "ALL10",
    customerType: "new_customers", // Конфликт!
  });
  assert.notStrictEqual(res.customerTypeLabel, "Первый заказ", "Test 14 failed: label must not be 'Первый заказ'");
  assert.strictEqual(res.customerTypeLabel, "Условия заказа", "Test 14 failed: conflict fallback");
  console.log("✓ Test 14: Customer type conflict resolved safely (badge !== 'Первый заказ') (PASS)");
  passed++;
}

// Test 15: Repeat customer
{
  const res = normalizeAdmitadCoupon({
    id: 15,
    name: "Скидка на первый или один повторный заказ",
    description: "Действует на первый или один повторный заказ",
    discount: "15%",
    promocode: "REPEAT15",
    customerType: "all_customers",
  });
  assert.notStrictEqual(res.customerTypeLabel, "Для всех", "Test 15 failed: label must not be 'Для всех'");
  assert.strictEqual(res.customerTypeLabel, "Первый и повторный заказ", "Test 15 failed: label");
  console.log("✓ Test 15: Repeat customer resolved ('Первый и повторный заказ') (PASS)");
  passed++;
}

// Test 16: Real Plati po Miru
{
  const res = normalizeAdmitadCoupon({
    id: 16,
    name: "Скидка 500 ₽ на оформление международной карты",
    description: "Действует на выпуск виртуальной карты для оплаты зарубежных сервисов.",
    discount: "500 RUB",
    promocode: "SALEADS2026",
    customerType: "all_customers",
    rawCampaignName: "Плати по миру",
  });
  assert.strictEqual(res.discount.formatted.replace(/\s+/g, " "), "−500 ₽", "Test 16 failed: discount formatted");
  assert.strictEqual(res.discount.value, 500, "Test 16 failed: discount value");
  console.log("✓ Test 16: Real Plati po Miru -> −500 ₽ (PASS)");
  passed++;
}

// Test 17: Real SberPrime
{
  const res = normalizeAdmitadCoupon({
    id: 17,
    name: "СберПрайм 60 дней за 1 ₽",
    description: "Для новичков действует пробный период СберПрайм 60 дней за 1 ₽.",
    discount: "",
    promocode: "",
    customerType: "all_customers",
    rawCampaignName: "СберПрайм",
  });
  assert.strictEqual(res.type, "subscription", "Test 17 failed: type must be subscription");
  assert.strictEqual(res.promoCode, null, "Test 17 failed: promoCode must be null");
  assert.strictEqual(res.ctaText, "Получить предложение", "Test 17 failed: CTA");
  console.log("✓ Test 17: Real SberPrime -> subscription, no code, 'Получить предложение' (PASS)");
  passed++;
}

// Test 18: Real Kinopoisk
{
  const res = normalizeAdmitadCoupon({
    id: 18,
    name: "Скидка 50% + 60 дней подписки в подарок",
    description: "Скидка 50% на подписку Яндекс Плюс и Кинопоиск + 60 дней бесплатного доступа для новых пользователей.",
    discount: "50%",
    promocode: "6ZJP6PZFQH",
    customerType: "new_customers",
    rawCampaignName: "Кинопоиск",
  });
  assert.strictEqual(res.discount.formatted, "−50%", "Test 18 failed: discount formatted");
  assert.ok(res.gift || res.shortDescription.includes("60 дней"), "Test 18 failed: gift info preserved");
  console.log("✓ Test 18: Real Kinopoisk -> discount + gift combined (PASS)");
  passed++;
}

// Test 19: Real Yandex Travel
{
  const res = normalizeAdmitadCoupon({
    id: 19,
    name: "Скидка 2 500 ₽ на бронирование отелей от 25 000 ₽",
    description: "Промокод действует для всех пользователей на бронирование от 25 000 ₽",
    discount: "2500 RUB",
    promocode: "TRAVEL2500",
    customerType: "new_customers",
    rawCampaignName: "Яндекс Путешествия",
  });
  assert.strictEqual(res.discount.formatted.replace(/\s+/g, " "), "−2 500 ₽", "Test 19 failed: discount formatted");
  assert.ok(res.minimumOrder, "Test 19 failed: minimumOrder exists");
  assert.strictEqual(res.minimumOrder.value, 25000, "Test 19 failed: minimumOrder value");
  assert.notStrictEqual(res.customerTypeLabel, "Первый заказ", "Test 19 failed: customerType conflict resolved");
  console.log("✓ Test 19: Real Yandex Travel -> −2 500 ₽, minOrder=25 000 ₽, conflict safe (PASS)");
  passed++;
}

// Test 20: Real Vazhnaia Ryba
{
  const res = normalizeAdmitadCoupon({
    id: 20,
    name: "Фреш ролл с креветкой и авокадо в подарок при каждом заказе от 4 299 ₽",
    description: "Условия: Фреш ролл с креветкой и авокадо в подарок при заказе от 4 299 ₽",
    discount: "4299",
    promocode: "VRGIFT4299",
    customerType: "all_customers",
    rawCampaignName: "Важная Рыба",
  });
  assert.strictEqual(res.type, "gift", "Test 20 failed: type must be gift");
  assert.strictEqual(res.discount, null, "Test 20 failed: discount must be null");
  assert.ok(res.minimumOrder, "Test 20 failed: minimumOrder exists");
  assert.strictEqual(res.minimumOrder.value, 4299, "Test 20 failed: minimumOrder.value");
  assert.strictEqual(res.title, "Ролл с креветкой и авокадо в подарок", "Test 20 failed: title");
  assert.strictEqual(res.shortDescription, "При заказе от 4 299 ₽", "Test 20 failed: shortDescription");
  console.log("✓ Test 20: Real Vazhnaia Ryba -> gift, minOrder=4299, discount=null (PASS)");
  passed++;
}

// Test 21: Dirty punctuation & '1 заказ' normalization -> 'на первый заказ'
{
  const res = normalizeAdmitadCoupon({
    id: 21,
    name: "Скидка 300 руб. на 1 заказ",
    description: "Скидка 300 руб. на 1 заказ",
    discount: "300 руб.",
    promocode: "PROMO300",
    customerType: "new_customers",
    rawCampaignName: "Самокат",
  });
  assert.strictEqual(res.title, "−300 ₽", "Test 21 failed: title");
  assert.strictEqual(res.shortDescription, "на первый заказ", "Test 21 failed: shortDescription must be 'на первый заказ'");
  console.log("✓ Test 21: Dirty '300 руб. на 1 заказ' -> title: '−300 ₽', condition: 'на первый заказ' (PASS)");
  passed++;
}

// Test 22: Stray dots, broken duplicate prepositions & minOrder -> 'на первый заказ от 1 000 ₽'
{
  const res = normalizeAdmitadCoupon({
    id: 22,
    name: "−300 ₽ на . на 1 заказ от 1 000 руб.",
    description: "Скидка 300 руб на 1-й заказ при заказе от 1000 руб",
    discount: "300 руб",
    promocode: "PROMO1000",
    customerType: "new_customers",
    rawCampaignName: "Самокат",
  });
  assert.strictEqual(res.title, "−300 ₽", "Test 22 failed: title");
  assert.strictEqual(res.shortDescription, "на первый заказ от 1 000 ₽", "Test 22 failed: shortDescription must be 'на первый заказ от 1 000 ₽'");
  console.log("✓ Test 22: Stray 'на . на 1 заказ от 1000 руб' -> 'на первый заказ от 1 000 ₽' (PASS)");
  passed++;
}

// Test 23: Cyrillic typo 'на се' -> 'на все' and safe prepositions for antivirus
{
  const res = normalizeAdmitadCoupon({
    id: 23,
    name: "Скидка 20% на се антивирусы для дома на любой срок действия и количество устройств",
    description: "Промокод предоставляет скидку 20% на се антивирусы для дома на любой срок действия и количество устройств",
    discount: "20%",
    promocode: "ANTIVIRUS20",
    customerType: "all_customers",
    rawCampaignName: "PRO32",
  });
  assert.strictEqual(res.title, "−20%", "Test 23 failed: title");
  assert.strictEqual(
    res.shortDescription,
    "на все антивирусы для дома на любой срок действия и количество устройств",
    "Test 23 failed: shortDescription must be 'на все антивирусы...'"
  );
  assert.ok(!res.shortDescription.includes("на се"), "Test 23 failed: must not contain 'на се'");
  console.log("✓ Test 23: Feed typo 'на се антивирусы...' -> 'на все антивирусы...' (PASS)");
  passed++;
}

// ================= РЕГРЕССИОННЫЕ ТЕСТЫ =================

// Test 24: Категории-алиасы не создают 404 и нормализуются к каноническим слагам
{
  assert.strictEqual(canonicalCategorySlug("krasota-i-uhod"), "kosmetika-i-parfyumeriya");
  assert.strictEqual(canonicalCategorySlug("eda-i-dostavka"), "dostavka-produktov");
  assert.strictEqual(canonicalCategorySlug("knigi-i-obuchenie"), "onlayn-obrazovanie");
  assert.strictEqual(canonicalCategorySlug("kino-i-teatr"), "onlayn-kinoteatry");
  console.log("✓ Test 24 [Регрессия]: Все устаревшие алиасы категорий нормализуются к каноническим (PASS)");
  passed++;
}

// Test 25: Валидация и фильтрация истёкших дат в каталоге
{
  const pastTs = parseDateTs("01.01.2020");
  const futureTs = parseDateTs("31.12.2030");
  const malformedTs = parseDateTs("невалидная дата");

  assert.ok(pastTs !== null && pastTs < Date.now(), "Past date must parse to past ts");
  assert.ok(futureTs !== null && futureTs > Date.now(), "Future date must parse to future ts");
  assert.strictEqual(malformedTs, null, "Malformed date must return null");

  const mockFeed = {
    data: [
      {
        id: 1,
        groups: [
          {
            promocodes: [
              { code: "VALID", date: "31.12.2030" },
              { code: "EXPIRED", date: "01.01.2020" },
              { code: "INVALID", date: "bad-date" },
            ],
          },
        ],
      },
    ],
  };

  const { cleanData, activePromos, expiredPromos } = filterExpiredOffers(mockFeed);
  assert.strictEqual(activePromos, 1, "Only 1 promo should be active");
  assert.strictEqual(expiredPromos, 2, "2 promos should be filtered as expired/invalid");
  assert.strictEqual(cleanData.data[0].groups[0].promocodes[0].code, "VALID");
  console.log("✓ Test 25 [Регрессия]: Фильтрация истёкших и повреждённых дат каталога работает корректно (PASS)");
  passed++;
}

// Test 26: Отсутствие битых ссылок на СберКарту и удаленные магазины в базе статей
{
  const articlesFile = fs.readFileSync(path.resolve("src/lib/articles.ts"), "utf-8");
  assert.ok(!articlesFile.includes("/store/kreditnaya-sberkarta"), "Must not link to /store/kreditnaya-sberkarta");
  assert.ok(!articlesFile.includes("/store/fix-price"), "Must not link to /store/fix-price");
  assert.ok(!articlesFile.includes("/category/yuvelirnye-izdeliya"), "Must not link to /category/yuvelirnye-izdeliya");
  console.log("✓ Test 26 [Регрессия]: В статьях устранены ссылки на несуществующие магазины и алиасы (PASS)");
  passed++;
}

// Test 27 [Регрессия]: Акции с кодом, без кода, с истёкшим сроком и без срока (сохранение групп)
{
  const testFeed = {
    data: [
      {
        id: 101,
        name: "Shop With Codes",
        groups: [
          {
            id: "g1",
            promocodes: [
              { code: "VALID_CODE", date: "31.12.2030" },
              { code: "EXPIRED_CODE", date: "01.01.2020" },
              { code: "PERPETUAL_CODE" }, // без срока
            ],
          },
        ],
      },
      {
        id: 102,
        name: "Shop Link Only",
        groups: [
          {
            id: "g2",
            promocodes: [],
            landing: { link: "https://partner.link/offer1", name: "Link Promo Active" },
          },
          {
            id: "g3",
            promocodes: [],
            date_end: "01.01.2021",
            landing: { link: "https://partner.link/offer2", name: "Link Promo Expired" },
          },
          {
            id: "g4",
            promocodes: [],
            landing: { name: "No Link At All" }, // без ссылки
          },
        ],
      },
      {
        // Legacy-структура (без поля groups, группа прямо в корне элемента)
        id: 103,
        name: "Legacy Shop Link",
        landing: { link: "https://partner.link/legacy-offer", name: "Legacy Promo" },
      },
    ],
  };

  const {
    cleanData,
    activePromos,
    expiredPromos,
    activeLinkOffers,
    expiredLinkOffers,
    totalOffers,
    activeOffers,
  } = filterExpiredOffers(testFeed);

  assert.strictEqual(activePromos, 2, "Должно быть 2 активных промокода (VALID_CODE, PERPETUAL_CODE)");
  assert.strictEqual(expiredPromos, 1, "Должен быть 1 истёкший промокод (EXPIRED_CODE)");
  assert.strictEqual(activeLinkOffers, 2, "Должно быть 2 активных оффера по ссылке (Shop Link Only g2 + Legacy Shop)");
  assert.strictEqual(expiredLinkOffers, 1, "Должен быть 1 истёкший оффер по ссылке (g3)");
  assert.strictEqual(activeOffers, 4, "Всего активных предложений: 4");
  assert.strictEqual(cleanData.data.length, 3, "Все 3 магазина должны быть сохранены");

  console.log("✓ Test 27 [Регрессия]: Фильтрация акций с кодом, без кода, без срока и legacy-структур (PASS)");
  passed++;
}

const realFeedContentBefore = fs.readFileSync("src/data/perfluence-feed.json", "utf-8");
const realMetaContentBefore = fs.readFileSync("src/data/sync-meta.json", "utf-8");

// Test 28 [Регрессия]: Защита от случайного обнуления каталога (с изоляцией от рабочих файлов)
{
  const { runCatalogSync } = await import("./sync-catalog.mjs");
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pf-test-wipeout-"));
  const tmpFeed = path.join(tmpDir, "perfluence-feed.json");
  const tmpMeta = path.join(tmpDir, "sync-meta.json");

  try {
    // Начальное валидное состояние
    fs.writeFileSync(tmpFeed, JSON.stringify({ data: [{ id: 1, groups: [{ promocodes: [{ code: "ACT" }] }] }] }));
    fs.writeFileSync(
      tmpMeta,
      JSON.stringify({
        lastSuccessSync: "2026-09-26T12:00:00.000Z",
        projectCount: 35,
        activeOffers: 77,
        status: "success",
      })
    );

    // Симуляция ответа API, где после фильтрации остаётся 0 активных предложений
    const wipeoutData = {
      data: [
        {
          id: 999,
          groups: [{ promocodes: [{ code: "OLD", date: "01.01.2020" }] }],
        },
      ],
    };

    const result = await runCatalogSync({
      rawFeed: wipeoutData,
      feedPath: tmpFeed,
      metaPath: tmpMeta,
    });

    assert.strictEqual(result.status, "fallback", "При обнулении каталога статус должен быть fallback");
    assert.ok(result.meta.error.includes("Аномальное обнуление"), "Должна быть зафиксирована ошибка обнуления");
    assert.strictEqual(result.meta.lastSuccessSync, "2026-09-26T12:00:00.000Z", "Честный lastSuccessSync должен сохраниться");
    console.log("✓ Test 28 [Регрессия]: Защита от случайного обнуления каталога блокирует повреждение данных (PASS)");
    passed++;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

// Test 29 [Регрессия]: Защита от резкого аномального сокращения каталога (>60% падение)
{
  const { runCatalogSync } = await import("./sync-catalog.mjs");
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pf-test-drop-"));
  const tmpFeed = path.join(tmpDir, "perfluence-feed.json");
  const tmpMeta = path.join(tmpDir, "sync-meta.json");

  try {
    fs.writeFileSync(tmpFeed, JSON.stringify({ data: [{ id: 1, groups: [{ promocodes: [{ code: "ACT" }] }] }] }));
    fs.writeFileSync(
      tmpMeta,
      JSON.stringify({
        lastSuccessSync: "2026-09-26T12:00:00.000Z",
        projectCount: 35,
        activeOffers: 77,
        status: "success",
      })
    );

    // Симуляция ответа, где вернулся всего 1 проект вместо 35
    const truncatedData = {
      data: [
        {
          id: 111,
          groups: [{ promocodes: [{ code: "SINGLE", date: "31.12.2030" }] }],
        },
      ],
    };

    const result = await runCatalogSync({
      rawFeed: truncatedData,
      feedPath: tmpFeed,
      metaPath: tmpMeta,
    });

    assert.strictEqual(result.status, "fallback", "При аномальном сокращении статус должен быть fallback");
    assert.ok(result.meta.error.includes("Аномальное сокращение"), "Должна быть зафиксирована ошибка сокращения");
    assert.strictEqual(result.meta.lastSuccessSync, "2026-09-26T12:00:00.000Z", "Честный lastSuccessSync должен сохраниться");
    console.log("✓ Test 29 [Регрессия]: Защита от резкого сокращения каталога блокирует срез данных (PASS)");
    passed++;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

// Test 30 [Регрессия]: Безопасная обработка повреждённого rawFeed без необработанных исключений
{
  const { runCatalogSync } = await import("./sync-catalog.mjs");
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pf-test-corrupt-"));
  const tmpFeed = path.join(tmpDir, "perfluence-feed.json");
  const tmpMeta = path.join(tmpDir, "sync-meta.json");

  try {
    fs.writeFileSync(tmpFeed, JSON.stringify({ data: [{ id: 1, groups: [{ promocodes: [{ code: "ACT" }] }] }] }));
    fs.writeFileSync(
      tmpMeta,
      JSON.stringify({
        lastSuccessSync: "2026-09-26T12:00:00.000Z",
        projectCount: 1,
        activeOffers: 1,
        status: "success",
      })
    );

    // Тест с повреждёнными структурами: null, {} и объект без data массива
    const corruptInputs = [
      null,
      {},
      { data: null },
      { data: "not-an-array" },
      { error: "Internal Server Error" },
      { data: [null] },
      { data: [{ id: 1, groups: null }] },
      { data: [{ id: 2, groups: [{ promocodes: [null] }] }] },
    ];

    for (const corruptInput of corruptInputs) {
      const result = await runCatalogSync({
        rawFeed: corruptInput,
        feedPath: tmpFeed,
        metaPath: tmpMeta,
      });

      assert.strictEqual(
        result.status,
        "fallback",
        `При повреждённом входе (${JSON.stringify(corruptInput)}) скрипт должен перейти в fallback`
      );
      assert.strictEqual(result.meta.lastSuccessSync, "2026-09-26T12:00:00.000Z");
    }

    assert.strictEqual(
      fs.readFileSync("src/data/perfluence-feed.json", "utf-8"),
      realFeedContentBefore,
      "Тесты нарушили изоляцию: рабочий perfluence-feed.json был модифицирован!"
    );
    assert.strictEqual(
      fs.readFileSync("src/data/sync-meta.json", "utf-8"),
      realMetaContentBefore,
      "Тесты нарушили изоляцию: рабочий sync-meta.json был модифицирован!"
    );
    console.log("✓ Test 30 [Регрессия]: Повреждённый rawFeed не вызывает необработанных исключений и рабочие файлы изолированы (PASS)");
    passed++;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

// Test 31 [Регрессия]: Игнорирование изменений только timestamp/счётчиков при проверке изменений фида
{
  const { extractSubstantiveCatalog } = await import("./check-feed-changes.mjs");
  const feedA = {
    data: [
      {
        project: { id: 10, name: "Store A", activeBloggers: 100 },
        groups: [
          {
            promocodes: [{ code: "PROMO1", discount: 10 }],
            links_for_subscribers: [{ id: 1, link: "https://link.com" }],
          },
        ],
      },
    ],
  };

  const feedB = {
    data: [
      {
        project: { id: 10, name: "Store A", activeBloggers: 105 }, // изменился только счётчик блогеров
        groups: [
          {
            promocodes: [{ code: "PROMO1", discount: 10 }],
            links_for_subscribers: [{ id: 1, link: "https://link.com" }],
          },
        ],
      },
    ],
  };

  const catA = extractSubstantiveCatalog(feedA);
  const catB = extractSubstantiveCatalog(feedB);

  assert.strictEqual(
    JSON.stringify(catA),
    JSON.stringify(catB),
    "Изменение только волатильных счетчиков или временных меток не должно считаться содержательным"
  );
  console.log("✓ Test 31 [Регрессия]: Игнорирование изменений только timestamp/счётчиков работает корректно (PASS)");
  passed++;
}

// Test 32 [Регрессия]: Детекция реальных содержательных изменений предложений и ссылок
{
  const { extractSubstantiveCatalog } = await import("./check-feed-changes.mjs");
  const feedA = {
    data: [
      {
        project: { id: 10, name: "Store A" },
        groups: [
          {
            promocodes: [{ code: "PROMO1", discount: 10 }],
            links_for_subscribers: [{ id: 1, link: "https://link.com" }],
          },
        ],
      },
    ],
  };

  const feedChangedPromo = {
    data: [
      {
        project: { id: 10, name: "Store A" },
        groups: [
          {
            promocodes: [{ code: "PROMO_NEW", discount: 20 }], // новое предложение!
            links_for_subscribers: [{ id: 1, link: "https://link.com" }],
          },
        ],
      },
    ],
  };

  const catA = extractSubstantiveCatalog(feedA);
  const catChanged = extractSubstantiveCatalog(feedChangedPromo);

  assert.notStrictEqual(
    JSON.stringify(catA),
    JSON.stringify(catChanged),
    "Изменение предложений должно быть зафиксировано"
  );
  console.log("✓ Test 32 [Регрессия]: Содержательные изменения предложений успешно детектируются (PASS)");
  passed++;
}

// Test 33 [Hotfix]: Баннер СберЗдоровья перестаёт показываться после 30 сентября 2026 г. 23:59 МСК
{
  const { PROMO_BANNERS, getActivePromoBanners } = await import("@/lib/promoBanners");
  const sberBanner = PROMO_BANNERS.find((b) => b.id === "sberzdorovie-telemed-2026");

  assert.ok(sberBanner, "Баннер sberzdorovie-telemed-2026 должен присутствовать");
  assert.strictEqual(sberBanner.endsAt, "2026-09-30", "endsAt должен быть строго 2026-09-30");

  const activeBefore = getActivePromoBanners({
    storeSlug: "sberzdorovie",
    now: new Date("2026-09-30T23:59:58+03:00").getTime(),
  });
  assert.strictEqual(
    activeBefore.some((b) => b.id === "sberzdorovie-telemed-2026"),
    true,
    "До конца 30 сентября баннер СберЗдоровья должен быть активен"
  );

  const activeAfter = getActivePromoBanners({
    storeSlug: "sberzdorovie",
    now: new Date("2026-10-01T00:00:01+03:00").getTime(),
  });
  assert.strictEqual(
    activeAfter.some((b) => b.id === "sberzdorovie-telemed-2026"),
    false,
    "После 30 сентября (1 октября 00:00:01 МСК) баннер не должен отображаться"
  );

  console.log("✓ Test 33 [Hotfix]: Баннер СберЗдоровья скрывается после завершения акции (PASS)");
  passed++;
}

// Test 34 [Hotfix]: Корректное объединение фидов при наличии проекта Островок (ID 2271)
{
  const { runCatalogSync } = await import("./sync-catalog.mjs");
  const os = await import("node:os");
  const path = await import("node:path");

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sync-test-feed-merge-"));
  const tmpFeed = path.join(tmpDir, "feed.json");
  const tmpSupp = path.join(tmpDir, "supp.json");
  const tmpMeta = path.join(tmpDir, "meta.json");

  try {
    const suppContent = JSON.parse(fs.readFileSync("src/data/supplemental-projects.json", "utf-8"));
    const ostrovok = suppContent.find((p) => p.project?.id === 2271);
    assert.ok(ostrovok, "Островок должен быть представлен структурой с project.id === 2271");
    assert.strictEqual(ostrovok.project.id, 2271);

    const codes = (ostrovok.groups || []).flatMap((g) => g.promocodes || []).map((p) => p.code);
    assert.ok(codes.includes("PFRUS414"), "Должен присутствовать промокод PFRUS414");
    assert.ok(codes.includes("PFWOR417"), "Должен присутствовать промокод PFWOR417");

    // Изолированный прогон синхронизации во временном каталоге
    fs.writeFileSync(tmpFeed, JSON.stringify({ data: [] }), "utf-8");
    fs.writeFileSync(tmpSupp, JSON.stringify([ostrovok]), "utf-8");

    await runCatalogSync({
      rawFeed: { data: [] },
      feedPath: tmpFeed,
      supplementalPath: tmpSupp,
      metaPath: tmpMeta,
    });

    const result = JSON.parse(fs.readFileSync(tmpFeed, "utf-8"));
    const mergedOstrovok = result.data.find((p) => p.project?.id === 2271);
    assert.ok(mergedOstrovok, "Островок должен успешно попадать в объединённый фид");
    assert.strictEqual(mergedOstrovok.project.name, "Островок!");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log("✓ Test 34 [Hotfix]: Корректное объединение фида с Островком (ID 2271) (PASS)");
  passed++;
}

// Test 35 [Hotfix]: Fallback store 4025 (detskie-platezhnye-aksessuary-ot-sbera)
// гарантированно присутствует в getAllStores() даже при отсутствии оффера в Perfluence,
// а при появлении оффера не создает дублей страниц
{
  const { getAllStores, parsePayload } = await import("@/lib/perfluence");

  // 1. Проверяем, что getAllStores() содержит detskie-platezhnye-aksessuary-ot-sbera
  const stores = await getAllStores();
  const sberKids = stores.find((s) => s.slug === "detskie-platezhnye-aksessuary-ot-sbera");
  assert.ok(sberKids, "Магазин 'detskie-platezhnye-aksessuary-ot-sbera' должен присутствовать в getAllStores()");
  assert.strictEqual(sberKids.id, 4025, "ID магазина должен быть 4025");
  assert.strictEqual(sberKids.categorySlug, "finansy", "Категория должна быть 'finansy'");

  // 2. Проверяем дедупликацию: если в фид приходит активный оффер 4025
  const mockPayloadWith4025 = JSON.stringify({
    data: [
      {
        project: {
          id: 4025,
          name: "Детские платёжные аксессуары от Сбера",
          category_name: "Банковские карты",
          site: "https://www.sberbank.com/ru",
        },
        groups: [
          {
            landing: {
              id: 9999,
              link: "https://sberbank.ru/kids",
            },
            promocodes: [
              {
                id: 111,
                code: "KIDS2026",
                discount: "500 ₽",
                date_to: "2026-12-31",
              },
            ],
          },
        ],
      },
    ],
  });

  const parsedCoupons = parsePayload(mockPayloadWith4025);
  assert.strictEqual(parsedCoupons.length, 1, "Должен распарситься 1 купон");
  assert.strictEqual(parsedCoupons[0].store.slug, "detskie-platezhnye-aksessuary-ot-sbera");
  assert.strictEqual(parsedCoupons[0].store.id, 4025);
  assert.strictEqual(parsedCoupons[0].store.categorySlug, "finansy");

  console.log("✓ Test 35 [Hotfix]: Fallback store 4025 доступен без офферов и дедуплицируется (PASS)");
  passed++;
}

// Test 36: Спортмастер "Скидка месяца" не превращается в "на месяца".
{
  const terms =
    "Скидка месяца — скидка на индивидуальную подборку товара. " +
    "Чтобы увидеть подборку, откройте раздел «Мои скидки» в приложении Спортмастер.";
  for (const name of ["Скидка месяца", "Скидка 15% месяца"]) {
    const res = normalizeAdmitadCoupon({
      id: 935878,
      advcampaignId: "14647",
      rawCampaignName: "Спортмастер",
      rawCampaignSite: "https://www.sportmaster.ru",
      name,
      description: terms,
      discount: "15%",
      promocode: "Not required",
      customerType: "all_customers",
    });
    assert.ok(res, "Спортмастер: нормализация должна пройти");
    assert.strictEqual(res.shortDescription, "Скидка месяца на подборку товаров");
    assert.ok(res.fullDescription.includes("индивидуальную подборку"));
    assert.strictEqual(res.promoCode, null, "Не придумываем отсутствующий код");
  }

  const mountain = normalizeAdmitadCoupon({
    id: 919725,
    advcampaignId: "14647",
    rawCampaignName: "Спортмастер",
    rawCampaignSite: "https://www.sportmaster.ru",
    name: "Скидки на обувь для горного туризма по промокоду",
    description: "Скидка до 20% на обувь для горного туризма по промокоду MOUNTAIN",
    discount: "20%",
    promocode: "MOUNTAIN",
    customerType: "all_customers",
  });
  assert.ok(mountain, "Спортмастер: скидка на обувь должна пройти нормализацию");
  assert.ok(mountain.shortDescription.startsWith("Скидки на обувь"),
    "Не добавлять «на» перед завершённым названием скидки");
  assert.ok(!mountain.shortDescription.startsWith("на Скидки"));
  console.log("✓ Test 36: Скидка месяца — короткое описание без обрывков (PASS)");
  passed++;
}

console.log(`\n🎉 ВСЕ ${passed}/36 ТЕСТОВ (24 Admitad + 12 Регрессий/Hotfix) УСПЕШНО ПРОЙДЕНЫ! (PASS)`);

// Admitad has moved Tefal program 14113 to 182750. Test stale snapshots
// and repeated imports even when the XML still advertises both programs.
{
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "promofact-tefal-retirement-"));
  const xmlImporter = path.resolve("scripts/import-admitad-xml.mjs");
  const retired = 9014113;
  const replacement = 9182750;
  const base = "https://affiliate.example.invalid";
  const oldLink = `${base}/legacy?erid=fixtureOld123`;
  const newLink = `${base}/new?erid=fixtureNew123`;
  const project = (id, link, marker) => ({
    project: { id, name: String(id) },
    groups: [{ promocodes: [], links_for_subscribers: [{ id, link, title: "Test", ord_marker: marker }] }],
  });
  const oldProject = project(String(retired), oldLink, "fixtureOld123");
  const newProject = project(replacement, newLink, "fixtureNew123");
  const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
  try {
    const dataDir = path.join(cwd, "src/data");
    fs.mkdirSync(dataDir, { recursive: true });
    const supp = path.join(dataDir, "supplemental-projects.json");
    const feed = path.join(dataDir, "perfluence-feed.json");
    const meta = path.join(dataDir, "sync-meta.json");
    const xml = path.join(cwd, "test.xml");
    const coupon = (program, label, link) => `<coupon id="${program}"><advcampaign_id>${program}</advcampaign_id><advcampaign_name>${label}</advcampaign_name><name>Test</name><gotolink>${link.replaceAll("&", "&amp;")}</gotolink></coupon>`;
    fs.writeFileSync(xml, `<coupons>${coupon(14113, "Tefal (old)", oldLink)}${coupon(182750, "TefalRU", newLink)}</coupons>`);
    fs.writeFileSync(supp, JSON.stringify([oldProject, newProject]));
    for (let pass = 0; pass < 2; pass++) {
      execFileSync(process.execPath, [xmlImporter, "--file", xml], { cwd });
      const output = read(supp);
      assert.deepEqual(output.map((p) => p.project.id), [replacement]);
      assert.equal(output[0].groups[0].links_for_subscribers[0].link, newLink);
      assert.equal(output[0].groups[0].promocodes[0].ord_marker, "fixtureNew123");
    }
    const { runCatalogSync } = await import("./sync-catalog.mjs");
    for (let pass = 0; pass < 2; pass++) {
      // Reintroduce a stale supplemental file every time, independent of the importer.
      fs.writeFileSync(supp, JSON.stringify([oldProject, newProject]));
      const result = await runCatalogSync({
        rawFeed: { data: [oldProject, newProject] },
        feedPath: feed, metaPath: meta, supplementalPath: supp, sessionPath: path.join(cwd, "no-session"),
      });
      assert.equal(result.status, "success");
      assert.deepEqual(read(feed).data.map((p) => p.project.id), [replacement]);
      assert.equal(read(feed).data[0].groups[0].links_for_subscribers[0].link, newLink);
    }
    const supplementalOnly = await runCatalogSync({
      rawFeed: { data: [project(999, "https://other.example.invalid", "fixtureOther123")] },
      feedPath: feed, metaPath: meta, supplementalPath: supp, sessionPath: path.join(cwd, "no-session"),
    });
    assert.equal(supplementalOnly.status, "success");
    assert.deepEqual(read(feed).data.map((p) => p.project.id), [999, replacement]);
    assert.equal(read(feed).data[1].groups[0].links_for_subscribers[0].link, newLink);
    const { getCoupons, getAllStores } = await import("@/lib/perfluence");
    const [coupons, stores] = await Promise.all([getCoupons(), getAllStores()]);
    assert.ok(!coupons.some((c) => c.store.id === retired));
    assert.ok(!stores.some((s) => s.id === retired));
    assert.ok(stores.find((s) => s.id === replacement)?.coupons.length, "Replacement storefront stays available");
    console.log("PASS: retired Admitad Tefal is absent after repeated XML import, sync, and public catalog load");
  } finally {
    fs.rmSync(cwd, { force: true, recursive: true });
  }
}
