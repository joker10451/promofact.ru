"use client";

import { useEffect, useState } from "react";
import CouponTicket from "@/components/CouponTicket";
import type { CatalogCoupon } from "@/lib/catalogCoupon";
import { sunlightGuideOffers, sunlightGuideNextExpiry } from "@/lib/sunlightGuideOffers";
import { useCouponClock } from "@/lib/useCouponClock";

type State =
  | { status: "loading" | "failed" }
  | { status: "ready"; coupons: CatalogCoupon[]; receivedAt: number };

export default function SunlightGuideOffers() {
  const [state, setState] = useState<State>({ status: "loading" });
  const [expiryCheck, setExpiryCheck] = useState(0);
  const clock = useCouponClock();

  useEffect(() => {
    const controller = new AbortController();
    let disposed = false;
    const timeout = setTimeout(() => controller.abort(), 12_000);
    fetch("/api/catalog/search?q=SUNLIGHT", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Catalog request failed");
        const data = await response.json() as { coupons?: CatalogCoupon[] };
        if (controller.signal.aborted || !Array.isArray(data.coupons)) throw new Error("Invalid catalog response");
        if (!disposed) setState({ status: "ready", coupons: data.coupons, receivedAt: Date.now() });
      })
      .catch(() => { if (!disposed) setState({ status: "failed" }); })
      .finally(() => clearTimeout(timeout));
    return () => {
      disposed = true;
      clearTimeout(timeout);
      controller.abort();
    };
  }, []);

  const now = Math.max(clock ?? 0, expiryCheck, state.status === "ready" ? state.receivedAt : 0);
  const active = state.status === "ready" ? sunlightGuideOffers(state.coupons, now) : [];
  const next = sunlightGuideNextExpiry(active, now);
  useEffect(() => {
    if (next === null) return;
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      const current = Date.now();
      if (current >= next) setExpiryCheck(current);
      else timer = setTimeout(check, Math.min(next - current, 2_147_483_647));
    };
    timer = setTimeout(check, Math.max(0, Math.min(next - Date.now(), 2_147_483_647)));
    return () => clearTimeout(timer);
  }, [next]);

  return (
    <section className="mt-8 border-t border-line pt-6" aria-label="Предложения SUNLIGHT из каталога">
      <h2 className="font-display text-xl font-extrabold text-ink">
        Предложения SUNLIGHT из каталога
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-ink/75" role="status">
        {state.status === "loading"
          ? "Карточки загружаются из каталога. Условия и сроки указаны у каждого предложения."
          : state.status === "failed"
            ? "Не удалось обновить список. Проверьте страницу магазина перед покупкой."
            : active.length
              ? "Проверьте срок и условия выбранной карточки перед оформлением заказа."
              : "Сейчас в каталоге нет подходящих действующих предложений SUNLIGHT."}
      </p>
      {active.length > 0 && (
        <div className="mt-4 grid grid-cols-1 gap-4">
          {active.map((coupon) => <CouponTicket key={coupon.id} coupon={coupon} placement="article_coupon" />)}
        </div>
      )}
    </section>
  );
}
