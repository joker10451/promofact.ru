"use client";

import { useEffect, useRef, useState } from "react";
import type { Dec19FlashOffer } from "@/lib/perfluenceDec19SitePlacements";

type LiveOffer = Dec19FlashOffer & { cutoff: number; wallCutoff: number };
const expired = (offer: LiveOffer) => performance.now() >= offer.cutoff || Date.now() >= offer.wallCutoff;
type Gate = { offer: LiveOffer | null; retryIn: number | null };

function isHidden(): boolean {
  return document.visibilityState === "hidden";
}

async function checkOffer(slug: string, signal?: AbortSignal): Promise<Gate> {
  // A positive clock offset, server processing time or stale CDN HTML must not
  // make an offer live longer. Measuring from before the trip is conservative.
  const started = performance.now();
  const wallStarted = Date.now();
  const nonce = crypto.randomUUID();
  const response = await fetch("/api/store-flash", {
    method: "POST", cache: "no-store", signal,
    headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, nonce }),
  });
  if (!response.ok) return { offer: null, retryIn: null };
  const result = await response.json() as { nonce: string; now: number; offer: Dec19FlashOffer | null; retryAt: number | null };
  if (result.nonce !== nonce || !Number.isFinite(result.now)) return { offer: null, retryIn: null };
  const remaining = result.offer ? result.offer.expiresAt - result.now : 0;
  const candidate = result.offer ? { ...result.offer, cutoff: started + remaining, wallCutoff: wallStarted + remaining } : null;
  const offer = candidate && Number.isFinite(remaining) && !expired(candidate) ? candidate : null;
  const retryIn = typeof result.retryAt === "number" && Number.isFinite(result.retryAt)
    ? Math.max(50, Math.min(2_000_000_000, result.retryAt - result.now)) : null;
  return { offer, retryIn };
}

export default function Dec19FlashOfferCard({ slug }: { slug: string }) {
  // No code, link or active text in HTML, Flight props or the first hydration render.
  const [offer, setOffer] = useState<LiveOffer | null>(null);
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const current = useRef<LiveOffer | null>(null);
  const action = useRef<AbortController | null>(null);
  const update = useRef<(value: LiveOffer | null) => void>(() => {});

  useEffect(() => {
    let mounted = true;
    let pending: AbortController | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let expiry: ReturnType<typeof setTimeout> | null = null;
    function apply(value: LiveOffer | null) {
      if (!mounted) return;
      if (expiry !== null) clearTimeout(expiry);
      current.current = value;
      setOffer(value);
      if (value) expiry = setTimeout(() => apply(null), Math.max(0, Math.min(value.cutoff - performance.now(), value.wallCutoff - Date.now())));
      else setFeedback("");
    }
    update.current = apply;
    async function refresh() {
      if (isHidden()) return;
      if (current.current && expired(current.current)) apply(null);
      if (retry !== null) clearTimeout(retry);
      pending?.abort();
      const controller = new AbortController();
      pending = controller;
      try {
        const gate = await checkOffer(slug, controller.signal);
        if (!mounted || controller.signal.aborted || isHidden()) return;
        apply(gate.offer);
        if (gate.retryIn !== null) retry = setTimeout(refresh, gate.retryIn);
      } catch {
        if (!controller.signal.aborted) apply(null);
      }
    }
    function refocus() {
      apply(null); // Drop a BFCache/background image until a fresh grant arrives.
      pending?.abort();
      if (isHidden()) {
        action.current?.abort();
        setBusy(false);
      }
      void refresh();
    }
    void refresh();
    window.addEventListener("focus", refocus);
    window.addEventListener("pageshow", refocus);
    document.addEventListener("visibilitychange", refocus);
    return () => {
      mounted = false;
      current.current = null;
      pending?.abort();
      action.current?.abort();
      if (retry !== null) clearTimeout(retry);
      if (expiry !== null) clearTimeout(expiry);
      window.removeEventListener("focus", refocus);
      window.removeEventListener("pageshow", refocus);
      document.removeEventListener("visibilitychange", refocus);
    };
  }, [slug]);

  async function act(kind: "copy" | "visit") {
    if (!current.current || expired(current.current)) { update.current(null); return; }
    if (action.current) return;
    const controller = new AbortController();
    action.current = controller;
    setBusy(true);
    try {
      const fresh = (await checkOffer(slug, controller.signal)).offer;
      if (controller.signal.aborted) return;
      if (!fresh || expired(fresh)) { update.current(null); return; }
      update.current(fresh);
      if (kind === "visit") window.location.assign(fresh.href);
      else {
        try {
          await navigator.clipboard.writeText(fresh.code);
          if (!controller.signal.aborted && !expired(fresh)) setFeedback("Промокод скопирован");
        } catch { setFeedback("Выделите код и скопируйте вручную"); }
      }
    } catch { if (!controller.signal.aborted) update.current(null); }
    finally {
      action.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  if (!offer || expired(offer)) return null;
  return (
    <section aria-label="Краткосрочная акция" data-dec19-flash className="mb-4 rounded-2xl border border-red/30 bg-white px-4 py-4 sm:px-5">
      <p className="text-xs font-bold text-red">Краткосрочная акция</p>
      <h2 className="mt-1 font-display text-base font-extrabold text-ink sm:text-lg">{offer.title}</h2>
      <p className="mt-2 text-sm leading-relaxed text-ink/75">{offer.terms}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <code className="select-all rounded-lg border border-line bg-paper px-3 py-2 text-sm font-bold text-ink">{offer.code}</code>
        <button type="button" disabled={busy} onClick={() => void act("copy")} className="min-h-11 rounded-lg border border-line px-3 text-sm font-bold text-ink hover:border-ink disabled:opacity-50">Скопировать</button>
        <button type="button" disabled={busy} onClick={() => void act("visit")} className="min-h-11 rounded-lg bg-red px-3 text-sm font-bold text-white hover:bg-red-dark disabled:opacity-50">Перейти в магазин</button>
      </div>
      {!!feedback && <p role="status" className="mt-1 text-xs text-ink/70">{feedback}</p>}
      <p className="mt-3 text-xs leading-relaxed text-ink/60">{offer.disclosure}</p>
    </section>
  );
}
