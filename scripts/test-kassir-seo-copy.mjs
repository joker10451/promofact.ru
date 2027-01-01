import assert from "node:assert/strict";
import fs from "node:fs";
import { buildStoreArticle } from "../src/lib/storeSeoContent.ts";
const page = fs.readFileSync("src/app/store/[slug]/page.tsx","utf8");
const articleInput = { about: null, conditions: null, hasGiftOffer: false, activeBloggers: 0 };

// KASSIR-specific editorial clarification: percentages on a fee are not
// discounts on the ticket itself, and event-specific cards stay separate.
const kassirInput = {
  ...articleInput, name: "KASSIR.RU", category: "Развлечения и события", categorySlug: "razvlecheniya",
  coupons: [
    { code: "NSP529", bonusName: "Скидка 50% на сервисный сбор на каждый заказ", protectedCode: true },
    { code: "NPP1580", bonusName: "Скидка 60% на сервисный сбор на первый заказ", protectedCode: true },
    { code: "LPP101", bonusName: "Скидка 20% на билеты на «Лебединое озеро» в Москве", protectedCode: true },
  ],
  couponCount: 3, maxDiscount: null, isFirstOrder: true,
  monthYear: "Январь 2027", monthRu: "январь 2027", todayRu: "1 января 2027",
};
const kassirText = buildStoreArticle(kassirInput,"kassir-ru").join("\n");
assert.match(kassirText,/сервисный сбор уменьшает только сбор, а не номинальную стоимость билета/);
assert.match(kassirText,/Отдельная скидка на билет относится только к событиям и датам, указанным в её карточке/);
assert.match(kassirText,/50% на сервисный сбор/);
assert.match(kassirText,/60% на сервисный сбор/);
assert.match(kassirText,/20% на билеты на «Лебединое озеро»/);
assert.doesNotMatch(kassirText,/снижает цену билетов на концерты|скидка считается от суммы заказа|NSP529|NPP1580|LPP101/);
const feeOnly = buildStoreArticle({...kassirInput,coupons:kassirInput.coupons.slice(0,2),couponCount:2},"kassir-ru").join("\n");
assert.doesNotMatch(feeOnly,/20% на билеты|Лебединое озеро/);
const eventOnly = buildStoreArticle({...kassirInput,coupons:kassirInput.coupons.slice(2),couponCount:1},"kassir-ru").join("\n");
assert.doesNotMatch(eventOnly,/50% на сервисный сбор|60% на сервисный сбор/);
const noOffers = buildStoreArticle({...kassirInput,coupons:[],couponCount:0},"kassir-ru").join("\n");
assert.doesNotMatch(noOffers,/50%|60%|20%|Лебединое озеро/);
const otherStore = buildStoreArticle({...kassirInput,name:"Другой билетный сервис"},"other-ticket-store").join("\n");
assert.doesNotMatch(otherStore,/сервисный сбор уменьшает только сбор/);
const {getArticle} = await import("../src/lib/articles.ts");
const kassirGuide = getArticle("promokody-kassir-ru-dekabr-2026",Date.parse("2027-01-01T12:00:00+03:00"));
assert(kassirGuide);
assert.equal(kassirGuide.slug,"promokody-kassir-ru-dekabr-2026");
assert.equal(kassirGuide.published,"2026-12-11");
assert.equal(kassirGuide.ctaButton.href,"/store/kassir-ru");
assert.match(kassirGuide.title,/сервисном сборе/);
assert.doesNotMatch(kassirGuide.title+" "+kassirGuide.description+" "+kassirGuide.faq[0].q,/декабр[ея] 2026/);
assert.match(kassirGuide.faq[0].q,/сервисный сбор/);
assert.match(kassirGuide.body.join("\n"),/ни одна из этих скидок не уменьшает цену самого билета/i);
assert.match(kassirGuide.body.join("\n"),/26 января 2027 года/);
assert.match(page,/id="offers"/);
console.log("KASSIR copy: truthful fee-vs-event distinction, dynamic availability, protected codes, stable guide URL and anchor PASS");
