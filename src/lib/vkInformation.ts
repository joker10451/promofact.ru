import { createHash } from "node:crypto";

// Independent, genuinely informational posts about own-site tools. No retailer,
// coupon, affiliate link, financial product or third-party offer is advertised.
// These are prepared ideas, NOT permission to post; the review registry starts empty.
export const VK_INFORMATION = [
  {
    id: "calculator-percent-vs-fixed",
    path: "/calculator",
    heading: "Калькулятор скидок",
    copy: "Как понять, что выгоднее: 20% или 500 ₽?\n\nПри покупке на 2 000 ₽ скидка 20% — это 400 ₽. На 3 000 ₽ — уже 600 ₽. Не забывайте сравнивать итоговую сумму с учётом доставки и ограничений. Это пример расчёта, а не действующая акция.",
  },
  {
    id: "guide-check-before-order",
    path: "/guide",
    heading: "Как пользоваться промокодами",
    copy: "Промокод не сработал? Начните не с поиска нового.\n\nПроверьте срок действия, минимальную сумму, а также подходит ли код для первого или повторного заказа. Затем сравните итоговую цену корзины до оплаты.",
  },
] as const;

export type VkInformationReview = {
  id: string;
  ownerId: string;
  fingerprint: string;
  classification: "own-site-information";
  permissionSource: string; // documented own-community and non-promotional classification review
  reviewedAt: string;
  validUntil: string;
};

function withLink(item: typeof VK_INFORMATION[number]) {
  const url = new URL("https://promofact.ru" + item.path);
  url.search = new URLSearchParams({
    utm_source: "vk", utm_medium: "social", utm_campaign: "editorial-information", utm_content: item.id,
  }).toString();
  return { ...item, url: url.href, text: item.copy + "\n\nПодробнее: " + url.href };
}

export function vkInfoIdeas() {
  return VK_INFORMATION.map(withLink);
}

export function vkInfoFingerprint(item: typeof VK_INFORMATION[number]) {
  return createHash("sha256").update(JSON.stringify([item.id, item.path, item.heading, item.copy])).digest("hex");
}

function reviewedReference(value: unknown): boolean {
  try {
    if (typeof value !== "string" || value.length > 512) return false;
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch { return false; }
}

export function selectVkInformation(reviews: readonly VkInformationReview[], ownerId: string, now: number) {
  if (!/^-[1-9]\d{0,14}$/.test(ownerId)) return [];
  return VK_INFORMATION.flatMap(item => {
    const matches = reviews.filter(r => r?.id === item.id);
    if (matches.length !== 1) return [];
    const r = matches[0];
    const start = Date.parse(r.reviewedAt);
    const end = Date.parse(r.validUntil);
    if (r.ownerId !== ownerId || r.classification !== "own-site-information" ||
        !reviewedReference(r.permissionSource) ||
        r.fingerprint !== vkInfoFingerprint(item) || !Number.isFinite(start) || !Number.isFinite(end) ||
        start > now || end <= now || end > start + 7 * 86400000) return [];
    return [{
      ...withLink(item), review: r, storeSlug: "vk-information-" + item.path.slice(1),
      deliveryKey: createHash("sha256").update(JSON.stringify(["vk", "information", item.id])).digest("hex"),
    }];
  });
}
