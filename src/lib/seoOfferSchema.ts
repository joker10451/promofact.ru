import { isRealPromoCode } from "./dedupe";
import { withoutProtectedStoreCode } from "./storeCodeVisibility";

export type OfferSchemaInput = {
  code?: string | null;
  bonusName?: string | null;
  expires?: string | null;
  protectedCode?: boolean;
};

export function getOfferDisplayName(storeName: string, offer: OfferSchemaInput): string {
  if (offer.bonusName?.trim()) return withoutProtectedStoreCode(offer.bonusName.trim(), offer);
  const code = offer.code?.trim() || "";
  return isRealPromoCode(code) ? (offer.protectedCode ? `Промокод ${storeName}` : `Промокод ${code}`) : `Акция ${storeName}`;
}

export function getOfferSchema(storeName: string, href: string, offer: OfferSchemaInput, verifiedLogo?: string | null): Record<string, unknown> {
  const code = offer.code?.trim() || "";
  const valid = isRealPromoCode(code);
  const expires = offer.expires?.trim() || "";
  const base = {
    "@context": "https://schema.org",
    "@type": valid ? "Coupon" : "Offer",
    name: getOfferDisplayName(storeName, offer),
    description: withoutProtectedStoreCode(offer.bonusName?.trim() || storeName, offer),
    url: href,
    seller: { "@type": "Organization", name: storeName, ...(verifiedLogo ? { logo: verifiedLogo } : {}) },
  };
  if (!valid) return {
    ...base,
    category: "Акция",
    availability: "https://schema.org/InStock",
    ...(expires ? { priceValidUntil: expires } : {}),
  };
  return {
    ...base,
    ...(offer.protectedCode ? {} : { discountCode: code }),
    category: "Промокод",
    ...(expires ? { validThrough: expires } : {}),
    offers: {
      "@type": "Offer",
      url: href,
      ...(expires ? { priceValidUntil: expires } : {}),
      availability: "https://schema.org/InStock",
    },
  };
}

export function getStoreAggregateOfferSchema(
  storeName: string,
  pageUrl: string,
  coupons: OfferSchemaInput[],
  verifiedLogo?: string | null,
): Record<string, unknown> | null {
  if (!coupons || coupons.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "AggregateOffer",
    url: pageUrl,
    priceCurrency: "RUB",
    lowPrice: 0,
    offerCount: coupons.length,
    seller: {
      "@type": "Organization",
      name: storeName,
      ...(verifiedLogo ? { logo: verifiedLogo } : {}),
    },
    offers: coupons.slice(0, 20).map((c) => getOfferSchema(storeName, pageUrl, c, verifiedLogo)),
  };
}
