import type { Coupon } from "@/lib/types";
import { isPerfluencePartnerLink, perfluencePlacementChannel } from "@/lib/perfluenceAffiliateSafety";
import { isExactPerekrestokJan02Offer } from "@/lib/perfluencePerekrestokJan02";
import dynamicPausedProjects from "@/data/dynamic-paused-projects.json";

/**
 * Publisher halt — Perfluence Delimobil announcement, 2026-10-16 14:11 MSK.
 * The network expressly asked to REMOVE ALL PLACEMENTS after commissions
 * for promo-code rides became non-payable from October 16.
 * Treat this as a hard campaign-level stop, NOT as code expiry or a pause
 * that can be overridden by stale Perfluence, Admitad or cached snapshots.
 */
export const DELIMOBIL_PAUSED_FROM = "2026-10-16T14:11:00+03:00";

// WinLab: online third-party alcohol affiliate promotions require legal review;
// an ERID (present or absent) cannot make a prohibited placement publishable.
// Keep historic records in the repository for audit, not on public surfaces.
// Perfluence 24 October 2026, 08:00 MSK: Dodo Pizza South campaign paused.
// Perfluence 30 Nov – 1 Dec 2026: Ulybatl, Gazprombank savings paused (Poizon resumed Dec 2, Netprint resumed Dec 4).
// Perfluence 11-12 Dec 2026: Fix Price (4028) paused + dynamic auto-synced pauses.
const DYNAMIC_PAUSED_SLUGS = Array.isArray(dynamicPausedProjects?.pausedSlugs)
  ? dynamicPausedProjects.pausedSlugs.map((s) => String(s).trim().toLowerCase()).filter(Boolean)
  : [];
const DYNAMIC_PAUSED_IDS = Array.isArray(dynamicPausedProjects?.pausedProjectIds)
  ? dynamicPausedProjects.pausedProjectIds.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0)
  : [];

const PAUSED_STORE_SLUGS: ReadonlySet<string> = new Set([
  "delimobil",
  "winlab",
  "fix-price",
  "admitad-25914-yandex",
  "admitad-23526-start",
  "ulybatl-oplata-ulybkoy",
  "ulybatl",
  "gazprombank-nakopitelnyy-schet",
  ...DYNAMIC_PAUSED_SLUGS,
]);

// Perfluence notices 30 Nov – 12 Dec 2026: Ulybatl (4676), Gazprombank (3791), Fix Price (4028) halted.
const PAUSED_PROJECT_IDS: ReadonlySet<number> = new Set([4676, 3791, 4028, ...DYNAMIC_PAUSED_IDS]);

// Perfluence notice 118488 (17 Dec 2026): project 4328 paused. No restart date.
// Keep this gate in website publishing only: the store URL and Telegram
// workflows are not part of this stop. Retire only after confirmation.
// Perfluence notices #118882 (Samokat), #118847 (SberPrime), #118880
// (Megamarket): temporary publisher pause at 18:00 Moscow on Dec 31.
// The notices promise Jan 1 resumption, not an exact time. Keep closed until
// the signed publisher confirms resumption. Coupon redemption dates stay intact.
export const DEC31_WEBSITE_PAUSE_FROM = Date.parse("2026-12-31T18:00:00+03:00");
const DEC31_WEBSITE_PAUSED_PROJECTS = new Set([305, 2576, 3611]);
export function isPausedWebsitePerfluenceOffer(coupon: Pick<Coupon, "store" | "affiliate"> & Partial<Pick<Coupon, "id" | "promocode" | "extraLinks">>, now = Date.now()): boolean {
  // Notice #119325 and scheduled SITE post #17671019 resume only the four
  // exact reviewed active rows; keep historical and all other links blocked.
  if (coupon.store.id === 4328 && isPerfluencePartnerLink(coupon.affiliate.link)) return !isExactPerekrestokJan02Offer(coupon, now);
  return now >= DEC31_WEBSITE_PAUSE_FROM && DEC31_WEBSITE_PAUSED_PROJECTS.has(coupon.store.id) &&
    perfluencePlacementChannel(coupon.affiliate.link) === "website";
}

export function isPausedPublisherProject(projectId: number): boolean {
  return PAUSED_PROJECT_IDS.has(projectId);
}

export function isPausedPublisherStore(slug: string): boolean {
  return PAUSED_STORE_SLUGS.has(slug.trim().toLowerCase());
}

export function withoutPausedPublisherOffers<T extends Pick<Coupon, "store">>(coupons: T[]): T[] {
  return coupons.filter((coupon) => !isPausedPublisherStore(coupon.store.slug) && !isPausedPublisherProject(coupon.store.id));
}
