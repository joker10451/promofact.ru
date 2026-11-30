type StoreCoupon = { store: { slug: string } };

export interface CatalogStoreGroup<T extends StoreCoupon> {
  store: T["store"];
  primaryCoupon: T;
  otherCoupons: T[];
}

/** Group an already ranked/filtered offer list without replacing its order. */
export function groupCatalogCoupons<T extends StoreCoupon>(coupons: readonly T[]): CatalogStoreGroup<T>[] {
  const groups = new Map<string, CatalogStoreGroup<T>>();
  for (const coupon of coupons) {
    const group = groups.get(coupon.store.slug);
    if (group) group.otherCoupons.push(coupon);
    else groups.set(coupon.store.slug, {
      store: coupon.store,
      primaryCoupon: coupon,
      otherCoupons: [],
    });
  }
  return [...groups.values()];
}
