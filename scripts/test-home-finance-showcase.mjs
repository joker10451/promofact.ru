import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { isCouponActive } from "../src/lib/couponExpiry.ts";

// Only this test process resolves the real Next modules used by the SSR
// component through their explicit JS entrypoints. No production override.
const hook = registerHooks({ resolve(specifier, context, next) {
  return next(["next/link","next/script","next/navigation"].includes(specifier) ? specifier+".js" : specifier, context);
}});
const {default: source} = await import("../src/data/pampadu-offers.json", {with:{type:"json"}});
const {default: historical} = await import("./fixtures/pampadu-home-finance-2026-12-31.json", {with:{type:"json"}});
const {getFinanceComparisonCards} = await import("../src/lib/pampaduCards.ts");
const {default: HomeFinanceShowcase} = await import("../src/components/HomeFinanceShowcase.tsx");
const render = () => renderToStaticMarkup(createElement(HomeFinanceShowcase));
const count = (text, pattern) => (text.match(pattern)||[]).length;
const original = source.offers;
const originalNow = Date.now;
try {
  const now=Date.now();
  const active=original.filter(c=>["credit","debit","installment"].includes(c.productType)&&isCouponActive(c.expires,now));
  const actual=render();
  assert.equal(actual.includes('aria-labelledby="home-finance-heading"'),active.length>0,
    "Current inventory renders no placeholder if every card expired");
  assert.equal(count(actual, /<article\b/g), Math.min(4,new Set(active.map(c=>c.storeSlug)).size));
  assert.equal(count(actual,/Оформить карту →/g),Math.min(4,new Set(active.map(c=>c.storeSlug)).size));

  // Original authenticated historical offer rows, test-only in memory. A
  // future feed rotation cannot remove this positive/negative boundary test.
  assert.equal(historical.sourceCommit,"c3e30c3716e580c6a8e202ab0e0305819479ff90");
  assert.deepEqual(historical.offers.map(c=>c.id),[99101001,99268401,99169201,99283201,99177501,99155601,99142801]);
  assert.ok(historical.offers.every(c=>c.expires==="2026-12-31"));
  source.offers=structuredClone(historical.offers);
  const end=Date.parse("2026-12-31T23:59:59.999+03:00");
  Date.now=()=>end;
  const cards=getFinanceComparisonCards();
  assert.equal(cards.length,7);assert.ok(cards.every(c=>!("cpaRub" in c)));
  const html=render();
  assert.match(html,/aria-labelledby="home-finance-heading"/);
  assert.match(html,/grid-cols-1.*sm:grid-cols-2.*lg:grid-cols-4/);
  assert.equal(count(html,/<article\b/g),4);
  assert.equal(count(html,/Оформить карту →/g),4);
  assert.match(html,/Сравнить все 6 карт/);
  assert.match(html,/Кредитные и рассрочка/);assert.match(html,/Дебетовые с кэшбэком/);
  for(const slug of ["yandex-pay","t-bank","sovcombank","vtb"]){
    assert.equal(count(html,new RegExp(`href="/store/${slug}"`,"g")),1,"Distinct ranked banks");
  }
  assert.doesNotMatch(html,/href="\/store\/alfa-bank"|cpaRub/);
  Date.now=()=>end+1;
  assert.equal(getFinanceComparisonCards().length,0);
  assert.equal(render(),"","Expired cards must not leave a finance placeholder or application CTA");
} finally { source.offers=original;Date.now=originalNow;hook.deregister(); }
console.log("PASS current finance presence and real historical SSR at exact Moscow expiry; four distinct cards, responsive grid and partner CTA, no finance placeholder after expiry");
