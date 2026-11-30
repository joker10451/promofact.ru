/** Parse explicit same-unit discount ladders, never arbitrary prices. */
export interface DiscountTier { value: number; minimum: number }
export interface DiscountLadder {
  type: "percent" | "rub";
  tiers: DiscountTier[];
  heading: string;
  remainder: string;
}
const PAIR = /^(\d{1,9}(?:[ \u00a0\u202f]\d{3})*)\s*(%|₽|руб(?:лей|ля|ль)?\.?)\s+от\s+(\d{1,9}(?:[ \u00a0\u202f]\d{3})*)\s*(?:₽|руб(?:лей|ля|ль)?\.?)(?=$|[\s,;.!?])/iu;
const SEPARATOR = /^\s*(?:[,;]\s*(?:и\s+)?|(?:и|или)\s+)(?:скидка\s+)?/iu;
const number = (s: string) => Number(s.replace(/\s/g, ""));
const format = (n: number) => n.toLocaleString("ru-RU").replace(/\s/g, " ");

export function parseDiscountLadder(input: string): DiscountLadder | null {
  const title = input.trim();
  const prefix = title.match(/^скидка\s*:?\s+/iu);
  if (!prefix) return null;
  let remainder = title.slice(prefix[0].length);
  let type: DiscountLadder["type"] | undefined;
  const tiers: DiscountTier[] = [];
  for (;;) {
    const pair = remainder.match(PAIR);
    if (!pair) return null;
    const value = number(pair[1]), minimum = number(pair[3]);
    const unit = pair[2] === "%" ? "percent" : "rub";
    if (!Number.isSafeInteger(value) || !Number.isSafeInteger(minimum) ||
        value <= 0 || minimum <= 0 || (unit === "percent" ? value > 100 : value > minimum) ||
        (type !== undefined && type !== unit)) return null;
    if (tiers.length && minimum <= tiers[tiers.length - 1].minimum) return null;
    type = unit;
    tiers.push({ value, minimum });
    remainder = remainder.slice(pair[0].length);
    const separator = remainder.match(SEPARATOR);
    if (!separator) break;
    const next = remainder.slice(separator[0].length);
    if (!PAIR.test(next)) {
      if (/^\d/u.test(next)) return null;
      break;
    }
    remainder = next;
    if (tiers.length >= 12) return null;
  }
  if (!type || tiers.length < 2) return null;
  const parts = tiers.map(t => format(t.value) + (type === "percent" ? "%" : " ₽") + " от " + format(t.minimum) + " ₽");
  return { type, tiers, heading: parts.slice(0, -1).join(", ") + " и " + parts[parts.length - 1],
    remainder: remainder.replace(/^[\s,;]+/u, "").trim() };
}

/** Explicit mixed audience; do not infer it from the word "первый" alone. */
export function hasMixedOrderAudience(text: string): boolean {
  const mixed = /(?:на\s+)?первый(?:\s+заказ)?\s+(?:и|или)\s+(?:на\s+)?(?:все\s+)?(?:повторн[а-яё]*|последующ[а-яё]*)\s+заказ[а-яё]*/iu;
  return mixed.test(text) &&
    !/(?:не\s+(?:действует|распространяется|применяется)|только)\s+(?:на\s+)?(?:первый|повторн[а-яё]*|последующ[а-яё]*)/iu.test(text);
}
