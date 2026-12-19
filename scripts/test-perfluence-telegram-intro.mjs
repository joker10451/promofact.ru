import assert from "node:assert/strict";
import { applyChannelPromo, buildPerfluenceTelegramIntro, getPerfluenceTelegramExpiryBlock, readPerfluenceBoolean } from "./perfluence-telegram-intro.mjs";
const tools = { cleanText: (x) => String(x || "").trim(), escapeHtml: (x) => String(x).replaceAll("&", "&amp;").replaceAll("<", "&lt;"), formatExpires: () => "20 декабря" };
const yandex = { storeName: "Яндекс Путешествия", code: "PF-PIKNIKI5-TDQ5NT", isHit:true,
  bonus: "Скидка 15% (до 100 000 ₽) для всех при бронировании отелей",
  terms: "Одно применение на аккаунт. 100% предоплата.",
  expires:"2026-12-20",
  flashDeal: { badge: "🎁 НОВЫЙ БОНУС", title: "Новый бонус!", audienceDesc: "Новый бонус на проекте Яндекс Путешествия!" },
};
const draw = (x) => buildPerfluenceTelegramIntro(x, tools).lines.join("\n");
assert.match(draw(yandex), /Яндекс Путешествия — Скидка 15%/);
assert.match(draw(yandex), /Для всех пользователей/);
assert.match(draw(yandex), /Одно применение на аккаунт/);
assert.match(draw(yandex), /Действует до 20 декабря/);
assert.doesNotMatch(draw(yandex), /новый бонус|только первый заказ/iu);
assert.equal((draw(yandex).match(/<b>Яндекс/g)||[]).length,1);
const base = { storeName: "Магазин", code: "SAMPLE", bonus: "Скидка 100 ₽" };
assert.match(draw({ ...base, terms: "Скидка на первый заказ от 1 000 ₽" }), /Только первый заказ/);
assert.match(draw({ ...base, firstOrderOnly: true }), /Только первый заказ/);
assert.doesNotMatch(draw({ ...base, repeatOrder: readPerfluenceBoolean("0") }), /первый заказ|повторный заказ|Условия/iu);
assert.doesNotMatch(draw(base), /первый заказ|повторный заказ|Условия/iu);
assert.match(draw({ ...base, repeatOrder: readPerfluenceBoolean("1") }), /Повторный заказ возможен/);
assert.match(draw({ ...base, terms: "Скидка на первый заказ и повторный заказ" }), /Первый и повторные заказы/);
assert.equal(buildPerfluenceTelegramIntro({ ...yandex, firstOrderOnly: true }, tools).blocked, true);
assert.equal(buildPerfluenceTelegramIntro({ ...yandex, terms: "Только первый заказ" }, tools).blocked, true);
const changed = { ...base, terms:"Только первый заказ", region:"Москва", expires:"2026-12-19", repeatOrder:false, firstOrderOnly:true };
applyChannelPromo(changed, { code:"OTHER", bonus:yandex.bonus }, changed);
assert.deepEqual([changed.terms, changed.region, changed.expires, changed.firstOrderOnly], ["","",null,undefined]);
assert.doesNotMatch(draw(changed), /Только первый заказ/);
const exact = { ...base, code:"other", terms:yandex.terms, expires:"2026-12-20" };
applyChannelPromo(changed, { code:" OTHER ", bonus:yandex.bonus }, exact);
assert.equal(changed.terms, exact.terms);
assert.equal(changed.expires, exact.expires);
assert.equal(readPerfluenceBoolean("false"), false);
assert.equal(readPerfluenceBoolean("true"), true);
for (const value of ["", "no", null, undefined]) assert.equal(readPerfluenceBoolean(value), undefined);
assert.equal(buildPerfluenceTelegramIntro({ ...base, firstOrderOnly: true, repeatOrder: true }, tools).blocked, true);
const allAtFirst = { ...base, bonus: "Для всех пользователей при первом заказе" };
assert.equal(buildPerfluenceTelegramIntro(allAtFirst, tools).blocked, true);
const expiryParser = (x) => x === "2026-12-20" ? 100 : null;
assert.equal(getPerfluenceTelegramExpiryBlock(yandex, 90, expiryParser), null);
assert.equal(getPerfluenceTelegramExpiryBlock(yandex, 101, expiryParser), "expired-promo");
assert.equal(getPerfluenceTelegramExpiryBlock({ ...yandex, expires: null }, 90, expiryParser), "missing-flash-expiry");
assert.equal(getPerfluenceTelegramExpiryBlock({ ...yandex, expires: "не указано" }, 90, expiryParser), "missing-flash-expiry");
assert.equal(getPerfluenceTelegramExpiryBlock(base, 90, expiryParser), null);
console.log("Telegram promo intro regressions passed");
