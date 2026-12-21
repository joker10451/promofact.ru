import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import {
  matchStoreSearch,
  normalizeSearchTerm,
  convertKeyboardLayout,
  transliterateRuToEn,
  STORE_ALIASES,
} from "../src/lib/searchUtils.ts";

console.log("--- TEST: Brand Search Aliases & Transliteration ---");

// 1. Проверка RUTUBE
console.log("Test 1: RUTUBE search queries");
const rutube = { name: "RUTUBE", slug: "rutube", category: "Онлайн-кинотеатры" };
assert.ok(matchStoreSearch(rutube, "рутуб"), "рутуб must match RUTUBE");
assert.ok(matchStoreSearch(rutube, "рутьюб"), "рутьюб must match RUTUBE");
assert.ok(matchStoreSearch(rutube, "рутубе"), "рутубе must match RUTUBE");
assert.ok(matchStoreSearch(rutube, "rutube"), "rutube must match RUTUBE");
assert.ok(matchStoreSearch(rutube, "рутуб премиум"), "рутуб премиум must match RUTUBE");
assert.ok(matchStoreSearch(rutube, "видео"), "видео must match RUTUBE");
console.log("✓ Test 1 passed: RUTUBE matches ru/en/alias queries");

// 2. Проверка PREMIER
console.log("Test 2: PREMIER search queries");
const premier = { name: "PREMIER", slug: "premier", category: "Онлайн-кинотеатры" };
assert.ok(matchStoreSearch(premier, "премьер"), "премьер must match PREMIER");
assert.ok(matchStoreSearch(premier, "premier"), "premier must match PREMIER");
assert.ok(matchStoreSearch(premier, "премьер тв"), "премьер тв must match PREMIER");
console.log("✓ Test 2 passed: PREMIER matches ru/en queries");

// 3. Проверка Делимобиль & Ситидрайв (каршеринг)
console.log("Test 3: Carsharing search queries");
const delimobil = { name: "Делимобиль", slug: "delimobil", category: "Транспорт" };
const citydrive = { name: "Ситидрайв", slug: "citydrive", category: "Транспорт" };
assert.ok(matchStoreSearch(delimobil, "делимобиль"), "делимобиль must match Delimobil");
assert.ok(matchStoreSearch(delimobil, "delimobil"), "delimobil must match Delimobil");
assert.ok(matchStoreSearch(delimobil, "делик"), "делик must match Delimobil");
assert.ok(matchStoreSearch(delimobil, "каршеринг"), "каршеринг must match Delimobil");
assert.ok(matchStoreSearch(citydrive, "ситидрайв"), "ситидрайв must match Citydrive");
assert.ok(matchStoreSearch(citydrive, "citydrive"), "citydrive must match Citydrive");
assert.ok(matchStoreSearch(citydrive, "каршеринг"), "каршеринг must match Citydrive");
console.log("✓ Test 3 passed: Carsharing brands match correctly");

// 4. Проверка латинских брендов на кириллице
console.log("Test 4: Latin brands searched in Cyrillic");
const cozyHome = { name: "Cozy Home", slug: "cozy-home" };
const elementaree = { name: "Elementaree", slug: "elementaree" };
const geltek = { name: "Geltek", slug: "geltek" };
const poizon = { name: "Poizon", slug: "poizon" };
const carely = { name: "Carely", slug: "carely" };
const markFormelle = { name: "Mark Formelle", slug: "mark-formelle" };

assert.ok(matchStoreSearch(cozyHome, "кози хоум"), "кози хоум must match Cozy Home");
assert.ok(matchStoreSearch(cozyHome, "cozy home"), "cozy home must match Cozy Home");
assert.ok(matchStoreSearch(elementaree, "элементари"), "элементари must match Elementaree");
assert.ok(matchStoreSearch(elementaree, "elementaree"), "elementaree must match Elementaree");
assert.ok(matchStoreSearch(geltek, "гельтек"), "гельтек must match Geltek");
assert.ok(matchStoreSearch(geltek, "geltek"), "geltek must match Geltek");
assert.ok(matchStoreSearch(poizon, "пойзон"), "пойзон must match Poizon");
assert.ok(matchStoreSearch(poizon, "poizon"), "poizon must match Poizon");
assert.ok(matchStoreSearch(carely, "керли"), "керли must match Carely");
assert.ok(matchStoreSearch(carely, "carely"), "carely must match Carely");
assert.ok(matchStoreSearch(markFormelle, "марк формель"), "марк формель must match Mark Formelle");
assert.ok(matchStoreSearch(markFormelle, "mark formelle"), "mark formelle must match Mark Formelle");
console.log("✓ Test 4 passed: Cozy Home, Elementaree, Geltek, Poizon, Carely, Mark Formelle");

// 5. Проверка русских брендов, искомых на латинице/алиасам
console.log("Test 5: Cyrillic brands searched with Latin / keywords");
const yandexPlus = { name: "Яндекс Плюс", slug: "yandex-plus" };
const avito = { name: "Авито Путешествия", slug: "avito-puteshestviya" };
const tbank = { name: "Т-Банк Джуниор", slug: "t-bank-junior" };
const winlab = { name: "ВинЛаб", slug: "winlab" };
const podruzhka = { name: "Подружка", slug: "podruzhka" };

assert.ok(matchStoreSearch(yandexPlus, "плюс"), "плюс must match Яндекс Плюс");
assert.ok(matchStoreSearch(yandexPlus, "yandex plus"), "yandex plus must match Яндекс Плюс");
assert.ok(matchStoreSearch(avito, "авито"), "авито must match Авито Путешествия");
assert.ok(matchStoreSearch(avito, "avito"), "avito must match Авито Путешествия");
assert.ok(matchStoreSearch(tbank, "тинькофф"), "тинькофф must match Т-Банк Джуниор");
assert.ok(matchStoreSearch(tbank, "детская карта"), "детская карта must match Т-Банк Джуниор");
assert.ok(matchStoreSearch(tbank, "t-bank"), "t-bank must match Т-Банк Джуниор");
assert.ok(matchStoreSearch(winlab, "винлаб"), "винлаб must match ВинЛаб");
assert.ok(matchStoreSearch(winlab, "winlab"), "winlab must match ВинЛаб");
assert.ok(matchStoreSearch(podruzhka, "подружка"), "подружка must match Подружка");
assert.ok(matchStoreSearch(podruzhka, "podruzhka"), "podruzhka must match Подружка");
console.log("✓ Test 5 passed: Яндекс Плюс, Авито, Т-Банк Джуниор, ВинЛаб, Подружка");

// 6. Проверка fallback по названию магазина (когда slug пустой)
console.log("Test 6: Fallback when slug is empty");
assert.ok(matchStoreSearch({ name: "RUTUBE", slug: "" }, "рутуб"), "RUTUBE by name matches рутуб");
assert.ok(matchStoreSearch({ name: "Делимобиль", slug: "" }, "delimobil"), "Делимобиль by name matches delimobil");
assert.ok(matchStoreSearch({ name: "PREMIER", slug: "" }, "премьер"), "PREMIER by name matches премьер");
console.log("✓ Test 6 passed: Fallback by store name when slug is empty works");

// 7. Проверка транслитерации
console.log("Test 7: Phonetic transliteration helper");
assert.equal(transliterateRuToEn("рутуб"), "rutub");
assert.equal(transliterateRuToEn("делимобиль"), "delimobil");
assert.equal(transliterateRuToEn("вайлдберриз"), "vayldberriz");
console.log("✓ Test 7 passed: Transliteration helper works as expected");

console.log("\nALL SEARCH TESTS PASSED SUCCESSFULLY! 🎉");

// Search derives stores and categories from one active catalogue snapshot.
// Supplying an empty snapshot must not silently fall back to another catalogue read.
const { getCategories, getCoupons, getStores } = await import("../src/lib/perfluence.ts");
const active = await getCoupons();
assert.ok(active.length > 0, "Take parity check from a populated catalogue");
assert.deepEqual(await getStores(active), await getStores(), "One snapshot keeps store order and offer counts");
assert.deepEqual(await getCategories(active), await getCategories(), "One snapshot keeps category order and counts");
assert.deepEqual(await getStores([]), []);
assert.ok((await getCategories([])).every((category) => category.count === 0));
console.log("✓ Shared active snapshot keeps search catalogue projections unchanged");

const { compactStoreSearchSeed, projectSearchStores, serializeStoreSearchSeed } = await import("../src/lib/searchIndex.ts");
const seedSource = projectSearchStores(await getStores(active));
const seed = compactStoreSearchSeed(seedSource);
assert.deepEqual(seed, seedSource.map(({ slug, name, category }) => [slug, name, category]));
assert.deepEqual(JSON.parse(serializeStoreSearchSeed(seed)), seed);
const specialName = [["example", "Магазин < формат", "Разное"]];
const serializedSpecial = serializeStoreSearchSeed(specialName);
assert.equal(serializedSpecial.includes("<"), false, "Inline JSON must escape opening angle brackets");
assert.deepEqual(JSON.parse(serializedSpecial), specialName);

const browserSeed = seed.map(([slug, name, category]) => ({ slug, name, category, logo: null }));
for (const query of ["ашан", "вкус", "нетология", "афкащк", "доставка", "цветы", "hjl", "zzznomatch"]) {
  const topSlugs = (stores) => stores.filter((store) => matchStoreSearch(store, query)).slice(0, 6).map((store) => store.slug);
  assert.deepEqual(topSlugs(browserSeed), topSlugs(seedSource), `Cold brand result order for ${query}`);
}
const seedWireBytes = gzipSync(JSON.stringify(seed)).length;
assert.ok(seedWireBytes < 15 * 1024, `Header seed is too large: ${seedWireBytes} bytes gzipped`);
console.log(`✓ Compact seed preserves all approved store names and order (${seed.length}; ${seedWireBytes} B gzip)`);

const { GET: searchCatalog } = await import("../src/app/api/catalog/search/route.ts");
const { toCatalogCoupon } = await import("../src/lib/catalogCoupon.ts");
const fullWireBytes = gzipSync(JSON.stringify({ coupons: active.map(toCatalogCoupon) })).length;
for (const input of [" Ашан ", "НЕТоЛОгИЯ", "вкусвилл", "farfor", "zzzz-search-no-results-unique"]) {
  const query = input.trim().toLowerCase();
  const expected = active.filter(({ store, promocode }) =>
    [store.name, promocode.code, promocode.bonusName ?? ""].some((field) => field.toLowerCase().includes(query)),
  ).map(toCatalogCoupon);
  const response = await searchCatalog(new Request("https://example.test/api/catalog/search?q=" + encodeURIComponent(input)));
  assert.equal(response.status, 200);
  const scoped = await response.json();
  assert.deepEqual(scoped, JSON.parse(JSON.stringify({ coupons: expected })), `Scoped catalog wire parity for ${input}`);
  console.log(`✓ Catalog query ${input.trim()}: ${expected.length} results; ${gzipSync(JSON.stringify(scoped)).length} B gzip vs ${fullWireBytes} B full catalog`);
}
const emptySearch = await searchCatalog(new Request("https://example.test/api/catalog/search?q=%20"));
assert.deepEqual(await emptySearch.json(), { coupons: [] }, "Empty search must not send the full catalog");
