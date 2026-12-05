import type { Coupon } from "@/lib/types";

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Finds the nearest paragraph index starting at `preferredIndex` that is NOT an `## ` heading,
 * so inline promos or ads never split a heading from its opening paragraph.
 */
export function findNonHeadingParagraphIndex(
  body: string[],
  preferredIndex: number,
  fallbackStart = 0,
): number {
  if (!Array.isArray(body) || body.length === 0) return -1;
  const clamped = Math.max(0, Math.min(preferredIndex, body.length - 1));
  for (let i = clamped; i < body.length; i++) {
    if (!body[i]?.trimStart().startsWith("## ")) return i;
  }
  for (let i = clamped - 1; i >= Math.max(0, fallbackStart); i--) {
    if (!body[i]?.trimStart().startsWith("## ")) return i;
  }
  return -1;
}

function getSectionHeadingForParagraph(body: string[], paragraphIndex: number): string {
  for (let i = paragraphIndex - 1; i >= 0; i--) {
    const line = body[i]?.trimStart() || "";
    if (line.startsWith("## ")) return line.slice(3).trim();
  }
  return "";
}

function scoreCouponForContext(coupon: Coupon, contextLower: string): number {
  let score = 0;
  const code = (coupon.promocode.code || "").trim().toLowerCase();
  if (code.length >= 4 && contextLower.includes(code)) {
    score += 500;
  }

  const name = coupon.store.name.trim().toLowerCase();
  const slugWords = coupon.store.slug.replace(/-/g, " ").trim().toLowerCase();
  const nameRoot = name.length >= 5 ? name.replace(/[аяоеыиу]$/i, "") : name;

  if (
    (name.length >= 3 && contextLower.includes(name)) ||
    (slugWords.length >= 3 && contextLower.includes(slugWords)) ||
    (nameRoot.length >= 4 && new RegExp(`(^|[^а-яёa-z0-9])${escapeRegExp(nameRoot)}`, "i").test(contextLower))
  ) {
    score += 300;
  }

  if (score > 0 && coupon.promocode.isHit) {
    score += 10;
  }
  return score;
}

/**
 * Picks both a clean insertion paragraph (never between an `<h2>` and its body text)
 * and the coupon matching that exact section's merchant/promocode when mentioned.
 */
export function pickInlineArticlePromo(
  body: string[],
  relevantCoupons: Coupon[],
  allSafeCoupons: Coupon[] = relevantCoupons,
): { insertAfterIndex: number; coupon: Coupon | null } {
  if (!Array.isArray(body) || body.length === 0) {
    return { insertAfterIndex: -1, coupon: null };
  }
  if (relevantCoupons.length === 0 && allSafeCoupons.length === 0) {
    return { insertAfterIndex: -1, coupon: null };
  }

  // If paragraph 1 (or 2 right after intro) is a heading `## `, place after its first body paragraph
  const preferred = body[1]?.trimStart().startsWith("## ") ? 2 : 1;
  const insertAfterIndex = findNonHeadingParagraphIndex(body, preferred, 0);
  if (insertAfterIndex === -1) {
    return { insertAfterIndex: -1, coupon: null };
  }

  const heading = getSectionHeadingForParagraph(body, insertAfterIndex);
  const sectionContext = `${heading}\n${body[insertAfterIndex] || ""}`.toLowerCase();

  // Prefer coupons already matched to the article, then fall back to any safe catalog offer mentioned in this section
  const orderedPool: Coupon[] = [
    ...relevantCoupons,
    ...allSafeCoupons.filter((c) => !relevantCoupons.some((r) => r.id === c.id)),
  ];

  let bestCoupon: Coupon | null = null;
  let bestScore = 0;
  for (const c of orderedPool) {
    const score = scoreCouponForContext(c, sectionContext);
    if (score > bestScore) {
      bestScore = score;
      bestCoupon = c;
    }
  }

  return {
    insertAfterIndex,
    coupon: bestCoupon ?? relevantCoupons[0] ?? null,
  };
}
