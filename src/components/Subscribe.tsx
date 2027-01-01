"use client";

import { CHANNELS } from "@/lib/site";

export default function Subscribe() {
  return (
    <section id="subscribe" className="scroll-mt-24 relative overflow-hidden bg-red py-12 sm:py-16">
      <span className="watermark" aria-hidden="true">
        %
      </span>
      <div className="halftone pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="relative mx-auto max-w-3xl px-4 text-center sm:px-6">
        <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-white">
          Не пропускай скидки
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-white/80">
          Новые промокоды и подборки — в наших каналах Дзен и ВКонтакте.
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <a
            href={CHANNELS.dzen}
            target="_blank"
            rel="noopener nofollow"
            className="inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3.5 text-sm font-bold text-white shadow-offset-red hover:translate-y-[2px] hover:shadow-none transition-all"
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
              <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm3.6 11.2-4.2 2.2c-.5.3-1.1-.1-.9-.6l.9-3-2.6-2c-.5-.4-.2-1.1.4-1.1h4.9c.5 0 .8.5.6 1l-1.2 2.8 2.7 1.9c.5.4.2 1.1-.6 1Z" />
            </svg>
            Дзен
          </a>
          <a
            href={CHANNELS.vk}
            target="_blank"
            rel="noopener nofollow"
            className="inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3.5 text-sm font-bold text-white shadow-offset-red hover:translate-y-[2px] hover:shadow-none transition-all"
          >
            ВКонтакте
          </a>
        </div>
      </div>
    </section>
  );
}
