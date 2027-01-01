"use client";

import { useState } from "react";
import { ymReachGoal } from "@/components/YandexMetrika";

interface NewsletterBoxProps {
  source?: string;
}

export default function NewsletterBox({ source = "home" }: NewsletterBoxProps) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !email.includes("@")) {
      setStatus("error");
      setErrorMessage("Укажите корректный email");
      return;
    }

    setStatus("loading");
    setErrorMessage("");

    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, source }),
      });

      const data = await res.json();
      if (data.ok) {
        setStatus("success");
        ymReachGoal("email_subscribe_success", { source });
      } else {
        setStatus("error");
        setErrorMessage(data.error || "Не удалось оформить подписку");
      }
    } catch {
      setStatus("error");
      setErrorMessage("Сетевая ошибка. Попробуйте позже");
    }
  };

  return (
    <section
      aria-label="Подписка на дайджест промокодов"
      className="border-t border-line pt-8 sm:pt-10"
    >
      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-8 items-center">
        <div>
          <h2 className="font-display text-xl sm:text-2xl lg:text-3xl font-extrabold text-ink tracking-tight">
            Подборки промокодов на почту
          </h2>
          <p className="mt-2 text-xs sm:text-sm text-ink/70 leading-relaxed max-w-xl">
            Оставьте почту — пришлём подборку новых промокодов и акций.
          </p>
        </div>

        <div className="flex flex-col gap-3">
          {status === "success" ? (
            <div className="rounded-lg border border-mint/40 p-5 text-center">
              <p className="mt-1 font-display text-sm sm:text-base font-extrabold text-ink">
                Вы успешно подписались!
              </p>
              <p className="mt-1 text-xs text-ink/70">
                Пришлём подборку, когда она будет готова.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Ваш адрес эл. почты"
                aria-label="Email для подписки"
                className="h-12 flex-1 rounded-lg border border-line bg-white px-4 text-xs sm:text-sm text-ink outline-none transition-all placeholder:text-ink/40 focus:border-red focus:ring-2 focus:ring-red/20 shadow-xs"
              />
              <button
                type="submit"
                disabled={status === "loading"}
                className="h-12 px-6 rounded-lg bg-red text-xs sm:text-sm font-extrabold text-white hover:bg-red-dark active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
              >
                {status === "loading" ? "Подписка..." : "Подписаться →"}
              </button>
            </form>
          )}

          {status === "error" && (
            <p className="text-xs font-semibold text-red">{errorMessage}</p>
          )}
        </div>
      </div>
    </section>
  );
}
