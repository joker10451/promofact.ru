import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildStoreArticle } from "../src/lib/storeSeoContent.ts";

const input = {
  name: "Т-Банк", category: "Финансы", categorySlug: "finansy",
  coupons: ["Drive", "All Airlines"].map((bonusName) => ({
    code: "", bonusName, group: "pampadu", productType: "credit",
  })),
  couponCount: 2, maxDiscount: null, isFirstOrder: false, activeBloggers: 0,
  monthYear: "Декабрь 2026", monthRu: "декабре", todayRu: "17.12.2026",
};
const text = buildStoreArticle(input, "t-bank").join(" ");
assert.match(text, /Условия акции указаны в карточке предложения/);
assert.match(text, /Drive; All Airlines/);
assert.doesNotMatch(text, /без промокода|без кода|не нужно|не требуется/);
assert.match(buildStoreArticle(input, "another-bank").join(" "), /по оформлению карт без промокода/);
const read = (file) => readFileSync(new URL("../" + file, import.meta.url), "utf8");
assert.match(read("src/app/collections/[slug]/page.tsx"), /<FinanceComparisonHub cards=\{financeCards\} intro="Условия акции указаны в карточке предложения\." \/>/);
assert.match(read("src/app/store/[slug]/page.tsx"), /slug === "t-bank"\s*\? \{\s*q: "Как воспользоваться предложением Т-Банка\?",\s*a: "Условия акции указаны в карточке предложения\."/);
console.log("T-Bank and finance copy passed");
