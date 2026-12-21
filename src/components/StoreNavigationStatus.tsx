export default function StoreNavigationStatus() {
  return (
    <div
      role="status"
      className="pointer-events-none fixed bottom-4 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-line bg-white px-4 py-2 text-sm font-medium text-ink shadow-md"
    >
      <span
        aria-hidden="true"
        className="size-4 shrink-0 rounded-full border-2 border-line border-t-red motion-safe:animate-spin"
      />
      Открываем магазин…
    </div>
  );
}
