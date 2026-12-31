"use client";

import Icon from "@/components/Icon";
import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import type { StoreSuggestion } from "@/lib/searchIndex";

type StoreLink = { name: string; slug: string; category: string };

type Msg = {
  from: "bot" | "user";
  text: string;
  link?: string;
  cta?: string;
  stores?: StoreLink[];
};

type Item = { keys: string[]; answer: string; link?: string; cta?: string };

const KB: Item[] = [
  {
    keys: ["не работает", "не сработал", "не применяется", "ошибка", "почему нет"],
    answer:
      "Чаще всего код не применяется из-за условий: истёк срок, действует только на первый заказ, нужна минимальная сумма или код не суммируется с распродажей. Все ограничения указаны в карточке купона.",
    link: "/guide",
    cta: "Как применять промокоды",
  },
  {
    keys: ["как применить", "как использовать", "куда вставлять", "вставить код", "где вводить", "скопировать", "копирование"],
    answer:
      "Нажмите «Копировать» рядом с кодом на странице магазина, перейдите в магазин по ссылке и вставьте код в поле «Промокод» при оформлении. Скидка обычно видна до оплаты.",
    link: "/guide",
    cta: "Пошаговая инструкция",
  },
  {
    keys: ["где искать", "где взять", "откуда", "где найти", "магазин", "список"],
    answer:
      "Все действующие магазины и акции собраны в каталоге. Можно открыть полный список или написать название магазина прямо здесь — найду живую страницу.",
    link: "/promokody",
    cta: "Открыть все магазины",
  },
  {
    keys: ["сколько стоит", "платно", "цена", "бесплатн", "деньги"],
    answer:
      "Все промокоды на ПромоФакте бесплатны. Сервис получает комиссию от партнёрских сетей за заказы по ссылкам, на размер вашей скидки это не влияет.",
  },
  {
    keys: ["подписка", "уведомлени", "рассылка", "телеграм", "канал"],
    answer:
      "Актуальные промокоды и условия — на сайте. В Telegram — новости проекта и общение. Сайт обновляется автоматически, истёкшие предложения убираются.",
  },
  {
    keys: ["категор", "раздел", "тем"],
    answer:
      "Акции разбиты по категориям: доставка еды, косметика, дом, путешествия, маркетплейсы, кино и другие.",
    link: "/category",
    cta: "Открыть категории",
  },
  {
    keys: ["совет", "стать", "читать", "эконом"],
    answer:
      "В разделе «Советы» публикуем разборы, как платить меньше за продукты, доставки, поездки и подписки.",
    link: "/sovety",
    cta: "Читать советы",
  },
  {
    keys: ["первый заказ", "новичк", "первая покупк"],
    answer:
      "Собрали отдельные акции, которые дают повышенную скидку на первый заказ.",
    link: "/collections/first-order",
    cta: "Скидки на первый заказ",
  },
  {
    keys: ["доставк", "еда", "продукт", "ресторан", "курьер"],
    answer:
      "Актуальные промокоды на доставку готовой еды и продуктов собраны в отдельной подборке.",
    link: "/collections/food-delivery",
    cta: "Доставка еды и продуктов",
  },
  {
    keys: ["аптек", "лекарств", "таблет", "витамин", "здоров"],
    answer:
      "Скидки в аптеках и сервисах здоровья собраны в подборке «Аптеки и здоровье».",
    link: "/collections/apteki-i-zdorove",
    cta: "Аптеки и здоровье",
  },
  {
    keys: ["одежд", "обув", "шмот"],
    answer: "Промокоды на одежду и обувь смотрите в профильной категории каталога.",
    link: "/category/odezhda-i-obuv",
    cta: "Одежда и обувь",
  },
  {
    keys: ["дет", "ребенок", "школ", "детск"],
    answer: "Актуальные предложения на детские товары и школы собраны в разделе каталога.",
    link: "/category/detskie-tovary",
    cta: "Детские товары",
  },
  {
    keys: ["книг", "учеб", "курс", "образован"],
    answer: "Скидки на курсы, книги и обучение смотрите в категории «Онлайн-образование».",
    link: "/category/onlayn-obrazovanie",
    cta: "Онлайн-образование",
  },
  {
    keys: ["путешеств", "билет", "отпуск", "тур", "поездк", "отел"],
    answer: "Советы по экономии на билетах и жилье собраны в разборе про путешествия.",
    link: "/sovety/ekonomim-na-puteshestviyah-i-biletah",
    cta: "Читать разбор",
  },
  {
    keys: ["связ", "тариф", "сим"],
    answer: "Скидки и акции операторов связи смотрите в разделе «Связь и интернет».",
    link: "/category/svyaz-i-internet",
    cta: "Связь и интернет",
  },
  {
    keys: ["мебель", "дом", "ремонт", "интерьер"],
    answer: "Акции на мебель и товары для дома собраны в разделе «Всё для дома».",
    link: "/category/vse-dlya-doma",
    cta: "Всё для дома",
  },
  {
    keys: ["техник", "электроник", "телефон", "ноутбук"],
    answer: "Промокоды на технику и гаджеты ищите в категории «Электроника и техника».",
    link: "/category/elektronika-i-tehnika",
    cta: "Электроника и техника",
  },
  {
    keys: ["черн", "распродаж", "black friday"],
    answer: "Подробности про крупные распродажи и проверку реальных скидок собраны в материале.",
    link: "/sovety/chernaya-pyatnica-2026",
    cta: "Читать разбор",
  },
  {
    keys: ["возврат", "вернуть", "обмен"],
    answer:
      "При возврате товара сумма обычно пересчитывается по фактически оплаченной цене со скидкой. Точные правила зависят от конкретного магазина и указаны в его оферте.",
  },
  {
    keys: ["жкх", "коммуналк"],
    answer:
      "Промокодов на коммунальные платежи обычно не бывает: там лучше работают счётчики, ночной тариф, кэшбэк банка и официальные льготы.",
    link: "/sovety",
    cta: "Все советы",
  },
];

const FALLBACK: Item = {
  keys: [],
  answer:
    "Не нашёл точного совпадения. Напишите название магазина (например, «Яндекс Еда», «Отелло», «Netprint») или откройте полный каталог.",
  link: "/promokody",
  cta: "Открыть все магазины",
};

function normalize(text: string): string {
  return text.toLowerCase().replace(/ё/g, "е").trim();
}

function findMatchingStores(query: string, stores: StoreSuggestion[]): StoreLink[] {
  const q = normalize(query);
  if (q.length < 2 || stores.length === 0) return [];
  const words = q.split(/\s+/).filter((w) => w.length >= 2);
  const scored: Array<{ store: StoreLink; score: number }> = [];

  for (const s of stores) {
    const name = normalize(s.name);
    const slug = normalize(s.slug);
    const cat = normalize(s.category || "");
    let score = 0;

    if (name === q || slug === q) score += 100;
    else if (name.includes(q) || slug.includes(q)) score += 60;
    else if (cat.includes(q)) score += 20;
    else if (words.length > 0) {
      const nameHits = words.filter((w) => name.includes(w) || slug.includes(w)).length;
      if (nameHits > 0) score += nameHits * 25;
      else if (words.every((w) => cat.includes(w))) score += 15;
    }

    if (score > 0) scored.push({ store: { name: s.name, slug: s.slug, category: s.category }, score });
  }

  scored.sort((a, b) => b.score - a.score || a.store.name.localeCompare(b.store.name, "ru"));
  return scored.slice(0, 4).map((x) => x.store);
}

function pickFaq(text: string): Item | null {
  const lower = normalize(text);
  let best: { item: Item; score: number } | null = null;
  for (const item of KB) {
    const hits = item.keys.filter((k) => lower.includes(normalize(k))).length;
    if (hits === 0) continue;
    if (!best || hits > best.score) best = { item, score: hits };
  }
  return best ? best.item : null;
}

export default function ChatHelper() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([
    {
      from: "bot",
      text: "Привет! Напишите название магазина (например, Яндекс Еда, Отелло, Тануки) или вопрос про промокоды — найду актуальную страницу.",
    },
  ]);
  const [input, setInput] = useState("");
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const [isScrollingDown, setIsScrollingDown] = useState(false);
  const storesRef = useRef<StoreSuggestion[] | null>(null);
  const loadingPromiseRef = useRef<Promise<StoreSuggestion[]> | null>(null);

  async function ensureStoresLoaded(): Promise<StoreSuggestion[]> {
    if (storesRef.current) return storesRef.current;
    if (!loadingPromiseRef.current) {
      loadingPromiseRef.current = fetch("/api/search/stores")
        .then((r) => (r.ok ? r.json() : { stores: [] }))
        .then((d: { stores?: StoreSuggestion[] }) => {
          const list = Array.isArray(d.stores) ? d.stores : [];
          storesRef.current = list;
          return list;
        })
        .catch(() => [])
        .finally(() => {
          loadingPromiseRef.current = null;
        });
    }
    return loadingPromiseRef.current;
  }

  useEffect(() => {
    if (open) void ensureStoresLoaded();
  }, [open]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleResize = () => {
      if (window.visualViewport) {
        const isShrunk = window.visualViewport.height < window.innerHeight * 0.75;
        setIsKeyboardOpen(isShrunk);
      }
    };

    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        if (!target.closest("[data-chat-helper]")) {
          setIsKeyboardOpen(true);
        }
      }
    };

    const handleFocusOut = () => {
      setTimeout(() => {
        const active = document.activeElement as HTMLElement | null;
        if (!active || (active.tagName !== "INPUT" && active.tagName !== "TEXTAREA")) {
          setIsKeyboardOpen(false);
        }
      }, 100);
    };

    let lastScrollY = window.scrollY;
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      if (currentScrollY > lastScrollY + 10 && currentScrollY > 50) {
        setIsScrollingDown(true);
      } else if (currentScrollY < lastScrollY - 10 || currentScrollY <= 50) {
        setIsScrollingDown(false);
      }
      lastScrollY = currentScrollY;
    };

    window.visualViewport?.addEventListener("resize", handleResize);
    window.addEventListener("focusin", handleFocusIn);
    window.addEventListener("focusout", handleFocusOut);
    window.addEventListener("scroll", handleScroll, { passive: true });

    const focused = document.activeElement as HTMLElement | null;
    let initialFocusFrame: number | undefined;
    if (
      focused &&
      (focused.tagName === "INPUT" || focused.tagName === "TEXTAREA") &&
      !focused.closest("[data-chat-helper]")
    ) {
      initialFocusFrame = requestAnimationFrame(() => {
        const active = document.activeElement as HTMLElement | null;
        if (
          active &&
          (active.tagName === "INPUT" || active.tagName === "TEXTAREA") &&
          !active.closest("[data-chat-helper]")
        ) {
          setIsKeyboardOpen(true);
        }
      });
    }

    return () => {
      if (initialFocusFrame !== undefined) cancelAnimationFrame(initialFocusFrame);
      window.visualViewport?.removeEventListener("resize", handleResize);
      window.removeEventListener("focusin", handleFocusIn);
      window.removeEventListener("focusout", handleFocusOut);
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  async function send(text?: string) {
    const value = (text ?? input).trim();
    if (!value) return;
    setInput("");
    setMsgs((m) => [...m, { from: "user", text: value }]);

    const faq = pickFaq(value);
    const stores = await ensureStoresLoaded();
    const matchedStores = findMatchingStores(value, stores);

    if (matchedStores.length > 0 && (!faq || normalize(value).split(/\s+/).length <= 3)) {
      const botMsg: Msg = {
        from: "bot",
        text:
          matchedStores.length === 1
            ? `Нашёл страницу «${matchedStores[0].name}». Актуальные промокоды, сроки и условия — по кнопке ниже.`
            : `Нашёл ${matchedStores.length} подходящих магазина. Актуальные коды и условия — на их страницах:`,
        stores: matchedStores,
      };
      setMsgs((m) => [...m, botMsg]);
      return;
    }

    const chosen = faq ?? FALLBACK;
    const botMsg: Msg = {
      from: "bot",
      text: chosen.answer,
      ...(chosen.link ? { link: chosen.link } : {}),
      ...(chosen.cta ? { cta: chosen.cta } : {}),
      ...(matchedStores.length > 0 ? { stores: matchedStores } : {}),
    };
    setMsgs((m) => [...m, botMsg]);
  }

  const shouldHideTrigger = isKeyboardOpen && !open;

  return (
    <>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Открыть помощника"
        className={`fixed z-40 flex items-center justify-center bg-red text-white shadow-lg transition-all duration-200 cursor-pointer ${
          shouldHideTrigger ? "hidden" : ""
        } ${
          isScrollingDown && !open
            ? "translate-x-full opacity-0 pointer-events-none md:translate-x-0 md:opacity-100 md:pointer-events-auto"
            : "translate-x-0 opacity-100"
        } right-0 bottom-[68px] rounded-l-2xl py-2 px-2.5 md:bottom-4 md:right-4 md:h-11 md:gap-2 md:rounded-full md:px-4 md:py-0 hover:scale-105 active:scale-95`}
      >
        {open ? <Icon name="close" size={18} /> : <Icon name="bulb" size={18} />}
        {!open && <span className="hidden text-sm font-bold md:inline">Помощь</span>}
      </button>

      {open && (
        <div
          data-chat-helper="true"
          className="fixed bottom-[68px] left-3 right-3 z-50 flex max-h-[min(65vh,480px)] sm:left-auto sm:right-4 sm:w-[360px] md:bottom-20 md:max-h-[70vh] flex-col rounded-3xl border border-line bg-white shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-150"
        >
          <div className="flex items-center justify-between bg-ink px-4 py-3 text-sm font-bold text-white">
            <span>Помощник ПромоФакт</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 text-white/60 hover:text-white transition-colors cursor-pointer"
              aria-label="Закрыть помощника"
            >
              <Icon name="close" size={16} />
            </button>
          </div>
          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {msgs.map((m, i) => (
              <div key={i} className="space-y-1.5">
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
                    m.from === "bot" ? "bg-paper text-ink" : "ml-auto bg-red/10 text-ink"
                  }`}
                >
                  {m.text}
                </div>
                {m.stores && m.stores.length > 0 && (
                  <div className="space-y-1">
                    {m.stores.map((s) => (
                      <Link
                        key={s.slug}
                        href={`/store/${s.slug}`}
                        prefetch={false}
                        onClick={() => setOpen(false)}
                        className="block max-w-[85%] rounded-xl border border-mint/40 bg-mint/10 px-3 py-2 text-xs font-bold text-ink hover:bg-mint/20"
                      >
                        {s.name}
                        {s.category ? (
                          <span className="ml-1 font-normal text-ink/60">· {s.category}</span>
                        ) : null}{" "}
                        →
                      </Link>
                    ))}
                  </div>
                )}
                {m.link && (
                  <Link
                    href={m.link}
                    prefetch={false}
                    onClick={() => setOpen(false)}
                    className="block max-w-[85%] rounded-xl border border-mint/40 bg-mint/10 px-3 py-2 text-center text-xs font-bold text-ink hover:bg-mint/20"
                  >
                    {m.cta ?? "Перейти"} →
                  </Link>
                )}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5 border-t border-line px-2 pt-2">
            {[
              "Как применить промокод",
              "Где магазины",
              "Доставка еды",
              "Яндекс Еда",
              "Отелло",
            ].map((q) => (
              <button
                key={q}
                onClick={() => {
                  void send(q);
                }}
                className="rounded-full border border-line bg-paper px-2.5 py-1 text-xs text-ink/70 transition-colors hover:border-red hover:text-red cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>
          <div className="flex gap-2 border-t border-line p-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void send()}
              placeholder="Магазин или вопрос…"
              className="flex-1 rounded-full border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-red"
            />
            <button
              onClick={() => {
                void send();
              }}
              aria-label="Отправить вопрос"
              className="rounded-full bg-red px-4 py-2 text-sm font-bold text-white cursor-pointer"
            >
              <Icon name="send" size={15} />
            </button>
          </div>
          <a
            href="https://t.me/smart_zakupka"
            target="_blank"
            rel="noopener nofollow"
            className="block bg-mint/10 px-4 py-2 text-center text-xs font-semibold text-ink/70 hover:text-ink"
          >
            Канал ПромоФакт в ТГ (@smart_zakupka)
          </a>
        </div>
      )}
    </>
  );
}
