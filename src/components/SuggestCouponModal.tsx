"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import Icon from "@/components/Icon";

interface SuggestCouponModalProps {
  storeName: string;
  storeSlug: string;
}

export default function SuggestCouponModal({ storeName, storeSlug }: SuggestCouponModalProps) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [expires, setExpires] = useState("");
  const [website, setWebsite] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<"idle" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setStatus("idle");
    setErrorMsg("");

    try {
      const res = await fetch("/api/suggest-coupon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeSlug,
          storeName,
          code,
          description,
          expires,
          website,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus("error");
        setErrorMsg(data.error || "Не удалось отправить промокод.");
      } else {
        setStatus("success");
        setCode("");
        setDescription("");
        setExpires("");
      }
    } catch {
      setStatus("error");
      setErrorMsg("Ошибка сети. Попробуйте позже.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setStatus("idle");
          setErrorMsg("");
          setOpen(true);
        }}
        className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3.5 py-2 text-xs font-bold text-ink/75 transition-colors hover:border-ink hover:text-ink cursor-pointer"
      >
        <Icon name="plus" size={14} />
        <span>Предложить промокод</span>
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="suggest-coupon-title"
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-ink/50 p-4 backdrop-blur-xs"
            onClick={() => setOpen(false)}
          >
            <div
              className="relative w-full max-w-md rounded-2xl border border-line bg-white p-5 sm:p-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Закрыть"
                className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-paper text-ink/60 hover:text-ink cursor-pointer"
              >
                <Icon name="close" size={13} />
              </button>

              <h3 id="suggest-coupon-title" className="font-display text-lg font-extrabold text-ink pr-8">
                Добавить промокод {storeName}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-ink/65">
                Знаете рабочий промокод или акцию? Отправьте нам — после быстрой проверки мы опубликуем его на странице.
              </p>

              {status === "success" ? (
                <div className="mt-5 rounded-xl border border-mint/40 bg-mint/10 p-4 text-center">
                  <p className="text-sm font-bold text-mint-dark">Спасибо! Промокод отправлен на проверку.</p>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="mt-3 rounded-lg bg-ink px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    Закрыть
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="mt-4 space-y-3">
                  {/* Honeypot anti-spam */}
                  <input
                    type="text"
                    name="website"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    tabIndex={-1}
                    autoComplete="off"
                    className="hidden"
                    aria-hidden="true"
                  />

                  <div>
                    <label className="block text-xs font-bold text-ink/80 mb-1">Промокод</label>
                    <input
                      type="text"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="Например: SALE500"
                      maxLength={64}
                      className="w-full rounded-xl border border-line bg-paper/40 px-3 py-2.5 font-mono text-sm text-ink focus:border-ink focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-ink/80 mb-1">
                      Условия и размер скидки <span className="text-red">*</span>
                    </label>
                    <textarea
                      required
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Например: Скидка 500 ₽ на первый заказ от 2 000 ₽"
                      maxLength={400}
                      className="w-full rounded-xl border border-line bg-paper/40 px-3 py-2 text-sm text-ink focus:border-ink focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-ink/80 mb-1">Срок действия (необязательно)</label>
                    <input
                      type="text"
                      value={expires}
                      onChange={(e) => setExpires(e.target.value)}
                      placeholder="Например: до 31 декабря"
                      maxLength={60}
                      className="w-full rounded-xl border border-line bg-paper/40 px-3 py-2 text-sm text-ink focus:border-ink focus:outline-none"
                    />
                  </div>

                  {status === "error" && (
                    <p className="text-xs font-semibold text-red">{errorMsg}</p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-xl bg-red hover:bg-red-dark disabled:opacity-60 py-3 text-sm font-bold text-white transition-colors cursor-pointer"
                  >
                    {submitting ? "Отправка..." : "Отправить на проверку"}
                  </button>
                </form>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
