import { expiryTimestamp } from "./couponExpiry";

export function daysLeft(iso: string | null): number {
  if (!iso) return Infinity;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return Infinity;
  return Math.ceil((d.getTime() - Date.now()) / 86_400_000);
}

/** Format the same Moscow deadline used by coupon eligibility, independently
 * of the viewer's time zone. Date-only values stay dates, not invented times. */
export function formatExpires(
  iso: string | null | undefined,
  options: Pick<Intl.DateTimeFormatOptions, "month" | "year"> = {},
): string | null {
  const cutoff = expiryTimestamp(iso);
  if (!Number.isFinite(cutoff)) return null;
  const hasTime = iso?.trim().includes("T") === true;
  const formatted = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    ...options,
    ...(hasTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "Europe/Moscow",
  }).format(cutoff);
  return hasTime ? `${formatted} МСК` : formatted;
}

/**
 * Русское склонение по числу: plural(5, "предложение", "предложения", "предложений").
 * Нужен там, где число подставляется в текст — «4 предложений» читается как
 * машинный перевод и подрывает доверие к странице не меньше, чем битая вёрстка.
 */
export function plural(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return many;
  if (last === 1) return one;
  if (last >= 2 && last <= 4) return few;
  return many;
}

/**
 * Неразрывные пробелы в суммах: «1 500 ₽», «от 700 ₽», «−55 %» не рвутся на телефоне.
 * Текст не меняется, только пробелы внутри чисел и перед/после них.
 */
export function nbspMoney(text: string): string {
  return text
    .replace(/(\d)[ \u00a0\u202f](?=\d{3}(?!\d))/g, "$1\u00a0")
    .replace(/(\d)[ \u202f](?=[₽%$€]|руб)/g, "$1\u00a0")
    .replace(/(^|[\s(])(от|до|за|на) (?=\d)/gi, "$1$2\u00a0");
}
