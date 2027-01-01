"use client";

import { useEffect } from "react";

/**
 * Lightweight IntersectionObserver that batches real coupon impressions
 * (`[data-coupon-id]`) and sends a single non-blocking beacon to
 * `POST /api/offer-telemetry` once per coupon per session.
 */
export default function OfferImpressionTracker() {
  useEffect(() => {
    if (typeof window === "undefined" || typeof IntersectionObserver === "undefined") return;

    const sent = new Set<string>();
    const pending = new Set<string>();
    let timer: ReturnType<typeof setTimeout> | null = null;

    const flush = () => {
      timer = null;
      if (pending.size === 0) return;
      const couponIds = Array.from(pending).slice(0, 30);
      couponIds.forEach((id) => {
        pending.delete(id);
        sent.add(id);
      });
      const payload = JSON.stringify({ couponIds, event: "seen" });
      try {
        if (navigator.sendBeacon) {
          const blob = new Blob([payload], { type: "application/json" });
          navigator.sendBeacon("/api/offer-telemetry", blob);
        } else {
          void fetch("/api/offer-telemetry", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: payload,
            keepalive: true,
          });
        }
      } catch {
        // Non-critical telemetry
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const id = (entry.target as HTMLElement).dataset.couponId;
          if (!id || sent.has(id) || pending.has(id)) continue;
          pending.add(id);
          observer.unobserve(entry.target);
        }
        if (pending.size > 0 && !timer) {
          timer = setTimeout(flush, 1200);
        }
      },
      { threshold: 0.4 },
    );

    const nodes = document.querySelectorAll<HTMLElement>("[data-coupon-id]");
    nodes.forEach((el) => observer.observe(el));

    return () => {
      if (timer) clearTimeout(timer);
      flush();
      observer.disconnect();
    };
  }, []);

  return null;
}
