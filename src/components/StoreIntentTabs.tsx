import Icon from "@/components/Icon";

export type IntentFilter =
  | "all"
  | "with-code"
  | "deals-only"
  | "first-order"
  | "repeat-order"
  | "delivery"
  | "universal"
  | "unknown";

interface StoreIntentTabsProps {
  activeTab: IntentFilter;
  allCount: number;
  withCodeCount: number;
  dealsOnlyCount: number;
  firstCount: number;
  repeatCount: number;
  deliveryCount: number;
  universalCount: number;
  unknownCount: number;
  onTabChange: (tab: IntentFilter) => void;
}

export default function StoreIntentTabs({
  activeTab,
  allCount,
  withCodeCount,
  dealsOnlyCount,
  firstCount,
  repeatCount,
  deliveryCount,
  universalCount,
  unknownCount,
  onTabChange,
}: StoreIntentTabsProps) {
  // Filters that cannot narrow the list only push the first coupon below the fold.
  const canNarrow = [withCodeCount, dealsOnlyCount, firstCount, repeatCount, deliveryCount, universalCount, unknownCount]
    .some((n) => n > 0 && n < allCount);
  if (!canNarrow && activeTab === "all") return null;

  return (
    <nav
      aria-label="Фильтр купонов по типу заказа"
      className="mb-5 flex items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0 [&>button]:shrink-0 [&>button]:whitespace-nowrap"
    >
      {/* 1. Все предложения */}
      <button
        type="button"
        aria-pressed={activeTab === "all"}
        onClick={() => onTabChange("all")}
        className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all shadow-2xs cursor-pointer ${
          activeTab === "all"
            ? "bg-ink text-white font-extrabold shadow-xs"
            : "border border-line bg-white text-ink/70 hover:border-ink hover:text-ink"
        }`}
      >
        <Icon name="flame" size={14} />
        <span>Все акции</span>
        <span
          className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono ${
            activeTab === "all" ? "bg-white/20 text-white" : "bg-paper text-ink/60"
          }`}
        >
          {allCount}
        </span>
      </button>

      {/* 1b. С промокодом */}
      {withCodeCount > 0 && withCodeCount < allCount && (
        <button
          type="button"
          aria-pressed={activeTab === "with-code"}
          onClick={() => onTabChange("with-code")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all shadow-2xs cursor-pointer ${
            activeTab === "with-code"
              ? "bg-red text-white font-extrabold shadow-xs"
              : "border border-line bg-white text-ink/70 hover:border-red hover:text-red"
          }`}
        >
          <Icon name="tag" size={14} />
          <span>С промокодом</span>
          <span
            className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono ${
              activeTab === "with-code" ? "bg-white/20 text-white" : "bg-paper text-ink/60"
            }`}
          >
            {withCodeCount}
          </span>
        </button>
      )}

      {/* 1c. Акции без кода */}
      {dealsOnlyCount > 0 && dealsOnlyCount < allCount && (
        <button
          type="button"
          aria-pressed={activeTab === "deals-only"}
          onClick={() => onTabChange("deals-only")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all shadow-2xs cursor-pointer ${
            activeTab === "deals-only"
              ? "bg-ink text-white font-extrabold shadow-xs"
              : "border border-line bg-white text-ink/70 hover:border-ink hover:text-ink"
          }`}
        >
          <Icon name="percent" size={14} />
          <span>Акции без кода</span>
          <span
            className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono ${
              activeTab === "deals-only" ? "bg-white/20 text-white" : "bg-paper text-ink/60"
            }`}
          >
            {dealsOnlyCount}
          </span>
        </button>
      )}

      {/* 2. Повторные заказы */}
      {repeatCount > 0 && (
        <button
          type="button"
          aria-pressed={activeTab === "repeat-order"}
          onClick={() => onTabChange("repeat-order")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all shadow-2xs cursor-pointer ${
            activeTab === "repeat-order"
              ? "bg-mint-dark text-white font-extrabold shadow-xs"
              : "border border-line bg-white text-ink/70 hover:border-mint-dark hover:text-mint-dark"
          }`}
        >
          <Icon name="repeat" size={14} />
          <span>Повторные заказы</span>
          <span
            className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono ${
              activeTab === "repeat-order" ? "bg-white/20 text-white" : "bg-paper text-ink/60"
            }`}
          >
            {repeatCount}
          </span>
        </button>
      )}

      {/* 3. На первый заказ */}
      {firstCount > 0 && (
        <button
          type="button"
          aria-pressed={activeTab === "first-order"}
          onClick={() => onTabChange("first-order")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all shadow-2xs cursor-pointer ${
            activeTab === "first-order"
              ? "bg-red text-white font-extrabold shadow-xs"
              : "border border-line bg-white text-ink/70 hover:border-red hover:text-red"
          }`}
        >
          <Icon name="gift" size={14} />
          <span>Только первый заказ</span>
          <span
            className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono ${
              activeTab === "first-order" ? "bg-white/20 text-white" : "bg-paper text-ink/60"
            }`}
          >
            {firstCount}
          </span>
        </button>
      )}

      {/* Доставка */}
      {deliveryCount > 0 && deliveryCount < allCount && (
        <button
          type="button"
          aria-pressed={activeTab === "delivery"}
          onClick={() => onTabChange("delivery")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all shadow-2xs cursor-pointer ${
            activeTab === "delivery"
              ? "bg-mint-dark text-white font-extrabold shadow-xs"
              : "border border-line bg-white text-ink/70 hover:border-mint-dark hover:text-mint-dark"
          }`}
        >
          <Icon name="truck" size={14} />
          <span>Доставка</span>
          <span
            className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono ${
              activeTab === "delivery" ? "bg-white/20 text-white" : "bg-paper text-ink/60"
            }`}
          >
            {deliveryCount}
          </span>
        </button>
      )}

      {/* Для всех: предложения без ограничений на тип заказа */}
      {universalCount > 0 && (
        <button
          type="button"
          aria-pressed={activeTab === "universal"}
          onClick={() => onTabChange("universal")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all shadow-2xs cursor-pointer ${
            activeTab === "universal"
              ? "bg-ink text-white font-extrabold shadow-xs"
              : "border border-line bg-white text-ink/70 hover:border-ink hover:text-ink"
          }`}
        >
          <Icon name="check" size={14} />
          <span>Для всех</span>
          <span className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono ${activeTab === "universal" ? "bg-white/20 text-white" : "bg-paper text-ink/60"}`}>{universalCount}</span>
        </button>
      )}

      {/* Неизвестные ограничения не превращаем в "для всех". */}
      {unknownCount > 0 && (
        <button
          type="button"
          aria-pressed={activeTab === "unknown"}
          onClick={() => onTabChange("unknown")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all shadow-2xs cursor-pointer ${
            activeTab === "unknown"
              ? "bg-ink text-white font-extrabold shadow-xs"
              : "border border-line bg-white text-ink/70 hover:border-ink hover:text-ink"
          }`}
        >
          <Icon name="bulb" size={14} />
          <span>Условия уточняются</span>
          <span className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono ${activeTab === "unknown" ? "bg-white/20 text-white" : "bg-paper text-ink/60"}`}>{unknownCount}</span>
        </button>
      )}
    </nav>
  );
}
