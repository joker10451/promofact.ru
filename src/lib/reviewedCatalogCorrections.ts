import type { Coupon } from "@/lib/types";
import type { RefinedOffer } from "@/lib/offerRefiner";
import { SOKOLOV_OFFLINE, withReviewedSokolovOfflineBarcode } from "@/lib/sokolovOfflineOffer";

/**
 * Source-backed interpretations checked against the public catalogue and the
 * 24 Dec 2026 bundled external feed. Match the actual title/terms as well as
 * merchant/code: a changed offer must not inherit these conditions.
 * Raw records, codes, URLs, ERIDs and expiry dates are never rewritten.
 */
export function refineReviewedCatalogOffer(title: string, terms: string, code: string, store: string, isNoCode: boolean): RefinedOffer | null {
  const t = title.replace(/\u200b/g, "");
  const make = (type: RefinedOffer["type"], discount: string, condition: string, missingCodeClaim = false): RefinedOffer => ({
    type, discount, condition, fullTerms: terms || title, isNoCode,
    ...(missingCodeClaim ? { missingCodeClaim: true } : {}),
  });
  // Dec 30: exact signed website terms. The generic parser can otherwise
  // choose a percentage cap as the main ruble discount, or a ruble cap as
  // the primary decimal percentage. Keep the actual benefit and limit.
  if (!isNoCode && store === "Ситидрайв") {
    if (code === "BOOST13" && t === "Скидка 1 500 ₽ на первые 5 поездок (максимум 50% на каждую)" && !terms)
      return make("rub", "−1 500 ₽", "на первые 5 поездок (максимум 50% на каждую)");
    if (code === "MISS18" && t === "Скидка 500 ₽ на одну повторную поездку, но не более 50% стоимости" &&
        terms === "Для пользователей, которые не совершали поездок более 180 дней. Скидка на одну поездку, не более 50% её стоимости.")
      return { ...make("rub", "−500 ₽", "на одну повторную поездку, но не более 50% стоимости; если не ездили более 180 дней"), fullTerms: title + ". " + terms };
  }
  if (!isNoCode && store === "Poizon" && code === "AROMAK2ZRO6" &&
      t === "Скидка 12,5% на два заказа товаров из подборки парфюмерии, максимум 2 000 ₽" &&
      terms === "На сайте и в приложении. Промокод применяется к самому дорогому товару в корзине. Без минимальной суммы заказа. Суммируется со скидками. Не более двух заказов.")
    return { ...make("percent", "−12,5%", "на два заказа товаров из подборки парфюмерии, максимум 2 000 ₽"), fullTerms: title + ". " + terms };
  if (store === "SOKOLOV Offline" && code === SOKOLOV_OFFLINE.code && t === SOKOLOV_OFFLINE.title && terms === SOKOLOV_OFFLINE.terms)
    return make("gift", "Бесплатная подвеска", SOKOLOV_OFFLINE.condition);
  if (store === "IRNBY" && isNoCode) {
    if (/^Email рассылка Промокод на скидку 1000₽$/iu.test(t) && /при покупке от 1000 рублей/iu.test(terms) && /ссылка с промокодом приходит сразу на почту/iu.test(terms))
      return make("default", "1 000 ₽ по коду из рассылки", "Первый заказ от 1 000 ₽; код приходит на почту. Есть исключения.", true);
    if (/^1500 бонусов в честь дня рождения$/iu.test(t) && /за 7 дней до дня рождения начисляется 1 500 бонусов/iu.test(terms) && /через 7 дней после дня рождения бонусы сгорают/iu.test(terms))
      return make("default", "+1 500 бонусов", "Начисление за 7 дней до дня рождения; сгорают через 7 дней после него");
    if (/^1000 приветственных бонусов за регистрацию$/iu.test(t) && /через 7 дней после регистрации/iu.test(terms) && /сгорают через 1 месяц после начисления/iu.test(terms))
      return make("default", "+1 000 бонусов", "Доступны к списанию через 7 дней; сгорают через месяц после начисления");
    if (/^акция:\s*1\+1=3$/iu.test(t) && /третье изделие по наименьшей стоимости клиент получает в подарок/iu.test(terms))
      return make("gift", "Третье изделие в подарок", "При покупке двух изделий; в подарок изделие с наименьшей стоимостью");
  }
  if (store === "UVI") {
    if (/скидка\s+10\s*000 рублей \(до 20%\) \+ доставка за один рубль/iu.test(t) && /категории\s+"+люкс"+\s+и\s+"+аутлет/iu.test(terms) && /только для новых клиентов/iu.test(terms))
      return make("rub", "−10 000 ₽ (до 20%)", "Новым клиентам; доставка 1 ₽; кроме «люкс» и «аутлет»" + (isNoCode ? "; код не указан" : ""), isNoCode);
    if (/^Украшения для спокойствия и гармонии$/u.test(t) && /^гармония$/iu.test(code) && /скидка 1000р и доставка за 1р на первую покупку по промокоду/iu.test(terms))
      return make("rub", "−1 000 ₽", "Первая покупка украшения из подборки; доставка 1 ₽");
    if (/^Камни для «стрельцов»$/u.test(t) && isNoCode && /скидка 1000р и доставка за 1р на первую покупку по промокоду/iu.test(terms))
      return make("default", "Скидка 1 000 ₽ по промокоду", "Первая покупка из подборки; доставка 1 ₽. Код в карточке не указан.", true);
    if (/^Атулет Скидки до 70%$/iu.test(t) && /^Атулет Скидки до 70%$/iu.test(terms))
      return make("percent", "до 70%", "На изделия категории аутлет");
  }
  if (store === "DeWALT" && isNoCode) {
    if (/^Сертификаты DeWalt$/iu.test(t) && /выберите номинал сертификата/iu.test(terms) && /номинал сертификата будет вычтен/iu.test(terms))
      return make("default", "Подарочные сертификаты", "Выберите номинал и отправьте сертификат; это не подарок к заказу");
    if (/^Скидка до 75%$/iu.test(t) && /скидка уже включена в стоимость товара/iu.test(terms) && /только на товары с акционной страницы/iu.test(terms))
      return make("percent", "до 75%", "На товары с акционной страницы; скидка уже в цене");
  }
  if (store === "Горздрав") {
    if (/^GZNEW$/iu.test(code) && /5% на первый заказ, 7% на второй заказ, 10% на третий заказ при покупке от 1000 рублей/iu.test(terms) && /только для новых пользователей/iu.test(terms))
      return make("percent", "5% / 7% / 10%", "Первый, второй, третий заказ соответственно; от 1 000 ₽ по условиям; только новым клиентам");
    if (isNoCode && /^КОПИБАЛЛЫ$/iu.test(t) && /10 000 ₽ за 3 календарных месяца/iu.test(terms) && /в следующем месяце \(до 10% стоимости\)/iu.test(terms))
      return make("default", "КОПИБАЛЛЫ", "Покупки на 10 000 ₽ за 3 месяца; до 10% стоимости онлайн-заказа бонусами в следующем месяце");
    if (isNoCode && /^Новогодний калейдоскоп: скидки до 50%, акции 1\+1 и подарки$/iu.test(t) && /скидки до 50% на товары для здоровья и красоты/iu.test(terms))
      return make("default", "Скидки до 50%", "Товары для здоровья и красоты; также акции 1+1 и подарки за покупки");
  }
  if (store === "Старая ферма") {
    if (/^WOOFWOOF$/iu.test(code) && /первая покупка|первую покупку/iu.test(t) && /для всех пользователей\. без ограничений на количество покупок/iu.test(terms))
      return make("percent", "−10%", "Заголовок и условия расходятся по аудитории; уточните у магазина до заказа");
    if (isNoCode && /^Скидка 10% на первую покупку$/iu.test(t) && /промокод многоразовый/iu.test(terms))
      return make("default", "Скидка 10% на первую покупку", "В источнике упомянут промокод, но сам код не указан", true);
    if (isNoCode && /^Товар дня: лучшая цена$/iu.test(t) && /скидки до 30%/iu.test(terms))
      return make("percent", "до 30%", "Товар дня из выделенного ассортимента");
  }
  if (store === "PRO32") {
    if (isNoCode && /^-10% дополнительно на все антивирусные программы$/iu.test(t)) {
      if (/только на Казахской версии сайта https:\/\/pro32\.com\/kz\//iu.test(terms))
        return make("percent", "−10%", "Домашние антивирусы; только казахстанская версия сайта");
      if (/только на Белорусской версии сайта https:\/\/pro32\.by\//iu.test(terms))
        return make("percent", "−10%", "Домашние антивирусы; только белорусская версия сайта");
    }
    if (/^TSOFSPACK_15$/iu.test(code) && /комплект.+со скидкой до 15%/iu.test(t) && /PRO32 Total Security/iu.test(terms) && /OfficeSuite Personal/iu.test(terms))
      return make("percent", "до 15%", "Комплект Total Security и OfficeSuite Personal");
    if (/^NEWYEAR26$/iu.test(code) && /дополнительная скидка 20%/iu.test(t) && /получите дополнительную скидку 20%/iu.test(terms) && /PRO32 Total Security/iu.test(terms))
      return make("percent", "−20%", "На указанные антивирусы, itHelper и MobiOffice");
    if (/^proshop122$/iu.test(code) && /^10% на продукты TS и US на 3 устройства и 5% на остальные B2C продукты$/iu.test(t) && /скидки не суммируются/iu.test(terms))
      return make("percent", "10% / 5%", "10% на TS и US на 3 устройства; 5% — остальные B2C-продукты");
  }
  return null;
}

/** These exact external rows are not Winline offers. One is explicitly a
 * September 2026 lottery drawing, the other labels a different operator.
 * Keep raw feed for diagnostics; never replace the advertiser or ERID. */
export function isQuarantinedCatalogCoupon(c: Coupon): boolean {
  if (c.store.id !== 9158519 || c.store.slug !== "winline-ru" || c.promocode.code.trim()) return false;
  const erid = c.affiliate.ordMarker;
  return (erid === "2bL9aMPo2e49hMef4rrU6KAURK" && /^Мечталлион экспресс/iu.test(c.promocode.bonusName || "")) ||
    (erid === "2bL9aMPo2e49hMef4rrU6KAURJ" && /участвуй в розыгрыше промокодов/iu.test(c.promocode.terms || "") && /розыгрыш состоится 22\.09\.2026/iu.test(c.promocode.terms || ""));
}

/** Reconcile only explicit source restrictions; no change to links or coupon IDs. */
export function applyReviewedCatalogMetadata(c: Coupon): Coupon {
  const sokolov = withReviewedSokolovOfflineBarcode(c);
  if (sokolov !== c) return sokolov;
  const p = c.promocode, code = p.code.trim().toUpperCase(), terms = p.terms || "", title = p.bonusName || "";
  // Two independent regional placements have identical headings but different
  // ERIDs and explicit country-only restrictions; their raw region is RU.
  if (c.store.id === 9038329 && c.store.slug === "pro32-com" && !code && /^-10% дополнительно на все антивирусные программы$/iu.test(title)) {
    if (c.affiliate.ordMarker === "2bL9aMPo2e49hMef4piUjdWWpr" && /только на Казахской версии сайта https:\/\/pro32\.com\/kz\//iu.test(terms))
      return { ...c, promocode: { ...p, region: "Казахстан" } };
    if (c.affiliate.ordMarker === "2bL9aMPo2e49hMef4piUjdWWps" && /только на Белорусской версии сайта https:\/\/pro32\.by\//iu.test(terms))
      return { ...c, promocode: { ...p, region: "Беларусь" } };
  }
  let label: string | null = null;
  if (c.store.id === 8000772 && code === "GZNEW" && /5% на первый заказ, 7% на второй заказ, 10% на третий заказ при покупке от 1000 рублей/iu.test(terms) && /только для новых пользователей/iu.test(terms))
    label = "Первые 3 заказа новых клиентов";
  else if (c.store.id === 9110053 && /скидка\s+10\s*000 рублей \(до 20%\) \+ доставка за один рубль/iu.test(title) && /только для новых клиентов/iu.test(terms))
    label = "Только новые клиенты";
  else if (c.store.id === 8000035 && code === "WOOFWOOF" && /первую покупку/iu.test(title) && /для всех пользователей\. без ограничений на количество покупок/iu.test(terms))
    label = "Уточнить аудиторию";
  if (!label) return c;
  return { ...c, promocode: { ...p, customerTypeLabel: label, isFirstOrderOnly: false, isUniversal: false } };
}
