import type { Coupon } from "@/lib/types";

function isPerfluenceUrl(url: URL): boolean {
  return url.protocol === "https:" &&
    !url.username && !url.password && !url.port &&
    (url.hostname === "prfl.me" || url.hostname.endsWith(".prfl.me"));
}

export function isPerfluencePartnerLink(link: string): boolean {
  try {
    return isPerfluenceUrl(new URL(link));
  } catch {
    return false;
  }
}

function isPampaduUrl(url: URL): boolean {
  return url.protocol === "https:" &&
    !url.username && !url.password && !url.port &&
    (url.hostname === "trk.ppdu.ru" || url.hostname === "ppdu.ru" || url.hostname.endsWith(".ppdu.ru"));
}

export function isPampaduPartnerLink(link: string): boolean {
  try {
    return isPampaduUrl(new URL(link));
  } catch {
    return false;
  }
}

export function isGetBloggerPartnerLink(link: string): boolean {
  try {
    const url = new URL(link);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      (url.hostname === "gtblg.ru" || url.hostname.endsWith(".gtblg.ru"))
    );
  } catch {
    return false;
  }
}

export function isGdeSlonPartnerLink(link: string): boolean {
  try {
    const url = new URL(link);
    const h = url.hostname.toLowerCase();
    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      !url.username &&
      !url.password &&
      !url.port &&
      (h === "gdeslon.ru" || h.endsWith(".gdeslon.ru") || h === "trckcp.com" || h.endsWith(".trckcp.com"))
    );
  } catch {
    return false;
  }
}

/**
 * Валидация купонов из внешних XML/CPA-фидов (Admitad XML 9M+, Adv.Cake 8M+, GetBlogger 7M+):
 * строго требует HTTPS-ссылку и совпадающий ERID-токен в URL и поле ordMarker.
 */
export function isVerifiedExternalFeedCoupon(
  coupon: Pick<Coupon, "store" | "affiliate">,
): boolean {
  if (typeof coupon.store?.id !== "number" || coupon.store.id < 7_000_000) return false;
  const marker = coupon.affiliate.ordMarker?.trim();
  const link = coupon.affiliate.link?.trim();
  if (!marker || !link || !/^[a-z0-9]{8,40}$/i.test(marker)) return false;
  try {
    const url = new URL(link);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      url.searchParams.get("erid") === marker
    );
  } catch {
    return false;
  }
}

/**
 * Fail-closed validation ONLY for the automatically imported Perfluence widget.
 * Editorial placements have their own approved-link gates. A merchant's
 * ordinary site is not a substitute for a credited partner link.
 */
export function isPublicPerfluenceWidgetCoupon(
  coupon: Pick<Coupon, "affiliate"> & Partial<Pick<Coupon, "store">>,
): boolean {
  if (coupon.store && isVerifiedExternalFeedCoupon({ store: coupon.store, affiliate: coupon.affiliate })) {
    return true;
  }
  const marker = coupon.affiliate.ordMarker?.trim();
  const disclosure = coupon.affiliate.ordText?.trim();
  const link = coupon.affiliate.link?.trim();
  if (!marker || !disclosure || !link ||
      !/реклама/iu.test(disclosure) ||
      !/^[a-z0-9]{8,40}$/i.test(marker)) return false;

  const declaredInText = disclosure.match(/\berid\s*[:=]\s*([a-z0-9]{8,40})\b/i)?.[1];
  // A conflicting, malformed or placeholder disclosure is not verified.
  // A disclosure without an embedded ERID may be completed by withErid()
  // *only* when the ORD field and original link agree.
  if (/\berid\b/i.test(disclosure) && declaredInText !== marker) return false;
  try {
    const url = new URL(link);
    return isPerfluenceUrl(url) &&
      url.searchParams.getAll("erid").length === 1 &&
      url.searchParams.get("erid") === marker;
  } catch {
    return false;
  }
}


/** Explicit channel classification; unknown paths are not proof of website ownership. */
export function perfluencePlacementChannel(link: string): "website" | "telegram" | "unknown" {
  try {
    const url = new URL(link);
    if (!isPerfluenceUrl(url)) return "unknown";
    const channel = decodeURIComponent(url.pathname).split("/").filter(Boolean)[0]?.toLowerCase();
    if (channel === "sites") return "website";
    if (channel === "smart_zakupka") return "telegram";
    return "unknown";
  } catch {
    return "unknown";
  }
}

/** Enforce the reviewed site-only boundary for managed stores without changing other providers. */
export function isWebsiteChannelAllowed(coupon: Pick<Coupon, "store" | "affiliate">): boolean {
  if (coupon.store.slug !== "m-kosmetik") return true;
  return perfluencePlacementChannel(coupon.affiliate.link) === "website" &&
    perfluencePlacementChannel(coupon.affiliate.landingLink || coupon.affiliate.link) === "website" &&
    isPublicPerfluenceWidgetCoupon(coupon);
}
