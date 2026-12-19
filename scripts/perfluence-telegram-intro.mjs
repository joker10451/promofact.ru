// Public copy is derived from the exact selected promo, never the project news.
export function readPerfluenceBoolean(value) {
  if (value === true || value === 1) return true;
  if (value === false || value === 0) return false;
  const text = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (text === "1" || text === "true") return true;
  if (text === "0" || text === "false") return false;
  return undefined;
}

const normalizeCode = (code) => String(code || "").trim().toUpperCase();

export function applyChannelPromo(candidate, promo, exactWidgetPromo) {
  const match = normalizeCode(exactWidgetPromo?.code) === normalizeCode(promo.code)
    ? exactWidgetPromo : undefined;
  // Do not keep another coupon's conditions if TG selects a new code.
  Object.assign(candidate, {
    code: promo.code,
    bonus: promo.bonus,
    terms: match?.terms || "",
    expires: promo.expires || match?.expires || null,
    region: match?.region || "",
    repeatOrder: match?.repeatOrder,
    isUniversal: match?.isUniversal,
    firstOrderOnly: match?.firstOrderOnly,
  });
}

export function buildPerfluenceTelegramIntro(selected, { cleanText, escapeHtml, formatExpires }) {
  const bonus = cleanText(selected.bonus).replace(/^(?:[🎁🔥⚡📢]\s*)*(?:новый\s+бонус|флеш[-\s]*акция)[!.:\s—–-]*/iu, "")
    || "Скидка по промокоду";
  const terms = cleanText(selected.terms);
  const scopeText = [bonus, terms].join("\n");
  const allUsers = /для\s+всех(?:\s+(?:пользовател[а-яё]*|клиент[а-яё]*)|(?=\s*(?:[,.;!]|(?:при|в|на)\s|$)))/iu.test(scopeText);
  const mixed = /(?:перв[а-яё]*|1-й)\s+(?:(?:заказ|бронирован)[а-яё]*\s+)?(?:и|или)\s+(?:на\s+)?повторн[а-яё]*\s+(?:заказ|бронирован)/iu.test(scopeText);
  const onlyFirst = /только\s+(?:(?:на\s+)?перв[а-яё]*\s+(?:заказ|бронирован)|для\s+новых\s+(?:пользовател|клиент))/iu.test(scopeText) &&
    !/не\s+только\s+(?:на\s+)?перв/iu.test(scopeText);
  const firstOrder = onlyFirst || (!mixed && /(?:на|при|за)\s+перв[а-яё]*\s+(?:заказ|бронирован)/iu.test(scopeText) &&
    !/не\s+только\s+(?:на\s+)?перв/iu.test(scopeText));
  const onePerAccount = /(?:одн[оа]\s+(?:применени[ея]|использовани[ея])\s+на\s+аккаунт|(?:только\s+)?один\s+раз\s+на\s+аккаунт|1\s+раз\s+на\s+аккаунт)/iu.test(scopeText);
  // A negative repeat flag alone is not proof of acquisition-only; this feed
  // also returns it for offers with conditions other than first order.
  const positiveFirst = selected.firstOrderOnly === true;
  const positiveUniversal = selected.isUniversal === true;
  if ((firstOrder || positiveFirst) &&
      (allUsers || mixed || positiveUniversal || selected.repeatOrder === true)) {
    return { blocked: true, reason: "contradictory-promo-eligibility" };
  }
  const lines = [
    (selected.isHit ? "🔥" : "🏷") + " <b>" + escapeHtml(selected.storeName) + " — " + escapeHtml(bonus) + "</b>\n",
    "🎟 Промокод: <code>" + escapeHtml(selected.code) + "</code>",
    "<i>(нажмите на код — он скопируется в буфер)</i>\n",
  ];
  const facts = [];
  if (allUsers || positiveUniversal) facts.push("Для всех пользователей");
  else if (firstOrder || positiveFirst) facts.push("Только первый заказ");
  else if (mixed) facts.push("Первый и повторные заказы");
  else if (selected.repeatOrder === true) facts.push("Повторный заказ возможен");
  if (onePerAccount) facts.push("Одно применение на аккаунт");
  if (selected.region && selected.region !== "RU") facts.push("Города: " + selected.region);
  if (selected.expires) facts.push("Действует до " + formatExpires(selected.expires));
  if (facts.length) lines.push("📌 <b>Условия:</b>", ...facts.map((f) => "• " + escapeHtml(f)));
  return { blocked: false, lines };
}

export function getPerfluenceTelegramExpiryBlock(selected, nowMs, parseExpiryMs) {
  const expiryMs = parseExpiryMs(selected.expires);
  if (!Number.isFinite(expiryMs)) {
    return selected.flashDeal ? "missing-flash-expiry" : null;
  }
  return nowMs > expiryMs ? "expired-promo" : null;
}
