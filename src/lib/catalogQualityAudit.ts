import type { Coupon } from "@/lib/types";
import { refineOffer } from "@/lib/offerRefiner";
import { isRealPromoCode, normalizeCode } from "@/lib/dedupe";
import { isCouponActive } from "@/lib/couponExpiry";
import { perfluencePlacementChannel } from "@/lib/perfluenceAffiliateSafety";
import { parseDiscountLadder, hasMixedOrderAudience } from "@/lib/discountLadder";

export type CatalogFindingKind =
  | "lost_discount_tier" | "mixed_audience_first_only" | "audience_conflict"
  | "complex_discount_review" | "missing_code" | "expired_offer"
  | "duplicate_code" | "erid_conflict" | "render_failure" | "telegram_placement_on_site";

export interface CatalogFinding {
  store: string;
  couponId: number;
  kind: CatalogFindingKind;
  severity: "error" | "review";
}

// Independent recognition of explicit benefit/threshold pairs for audit.
// Avoid conflating order minima with savings or reading arbitrary numbers.
const PAIR_SCAN = /(\d{1,9}(?:[ \u00a0\u202f]\d{3})*)\s*(%|₽|руб(?:лей|ля|ль)?\.?)\s+от\s+(\d{1,9}(?:[ \u00a0\u202f]\d{3})*)\s*(?:₽|руб(?:лей|ля|ль)?\.?)/giu;
const compact = (value: string) => value.replace(/\s+/g, "").toLowerCase();
const amount = (value: string) => Number(value.replace(/\s+/g, ""));
function pairs(text: string): string[] {
  return [...text.matchAll(PAIR_SCAN)].map(m =>
    amount(m[1]) + (m[2] === "%" ? "%" : "₽") + "от" + amount(m[3]) + "₽");
}

export function auditCatalog(coupons: readonly Coupon[], now = Date.now()): CatalogFinding[] {
  const findings: CatalogFinding[] = [];
  const seen = new Set<string>();
  for (const c of coupons) {
    const add = (kind: CatalogFindingKind, severity: CatalogFinding["severity"]) => {
      if (!findings.some(f => f.store === c.store.slug && f.couponId === c.id && f.kind === kind)) {
        findings.push({ store: c.store.slug, couponId: c.id, kind, severity });
      }
    };
    const p = c.promocode;
    if ([c.affiliate.link, c.affiliate.landingLink, ...c.extraLinks.map(l => l.link)].some(l => perfluencePlacementChannel(l) === "telegram")) {
      add("telegram_placement_on_site", "review");
    }
    const title = p.bonusName || "";
    const terms = p.terms || "";
    const realCode = isRealPromoCode(p.code);
    if (!isCouponActive(p.expires, now)) add("expired_offer", "error");
    if (realCode) {
      const key = c.store.slug + "::" + normalizeCode(p.code);
      if (seen.has(key)) add("duplicate_code", "error");
      seen.add(key);
    }
    try {
      const link = new URL(c.affiliate.link);
      const queryMarkers = link.searchParams.getAll("erid");
      const legalMarker = c.affiliate.ordText.match(/\berid\s*[:=]\s*([a-z0-9]{8,40})\b/i)?.[1];
      if (queryMarkers.length > 1 ||
          (queryMarkers.length === 1 && queryMarkers[0] !== c.affiliate.ordMarker) ||
          (legalMarker && legalMarker !== c.affiliate.ordMarker)) add("erid_conflict", "error");
    } catch { add("render_failure", "error"); }
    try {
      const rendered = refineOffer(title, terms, p.code, c.store.name, p.isFirstOrderOnly);
      // The condition preview can be line-clamped; every recognized tier belongs in the benefit heading.
      const shown = compact(rendered.discount);
      const source = title.trim().match(/^скидка\s/iu) ? title :
        terms.trim().match(/^скидка\s/iu) ? terms : "";
      const expectedPairs = [...new Set(pairs(source))];
      if (expectedPairs.length >= 2 && realCode) {
        const ladder = parseDiscountLadder(source);
        if (!ladder) add("complex_discount_review", "review");
        else if (expectedPairs.some(pair => !shown.includes(pair))) add("lost_discount_tier", "error");
      }
      const mixed = hasMixedOrderAudience(title + " " + terms);
      const conditionFirstOnly = /(?:на|для)\s+первый\s+заказ(?!\s+(?:и|или))/iu.test(rendered.condition);
      if (mixed && (p.isFirstOrderOnly || conditionFirstOnly)) add("mixed_audience_first_only", "error");
      if (p.isFirstOrderOnly && /повторн|постоянн/iu.test(p.customerTypeLabel || "") &&
          !/не\s+(?:для|на)/iu.test(p.customerTypeLabel || "")) add("audience_conflict", "error");
      if (rendered.missingCodeClaim) add("missing_code", "review");
    } catch { add("render_failure", "error"); }
  }
  return findings.sort((a,b) => a.store.localeCompare(b.store) || a.couponId - b.couponId || a.kind.localeCompare(b.kind));
}
