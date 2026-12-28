"use client";

import { useLinkStatus } from "next/link";

/** Acknowledge a slow RSC navigation without replacing the current page. */
export default function HeaderNavigationStatus() {
  const { pending } = useLinkStatus();
  if (!pending) return null;

  return (
    <span
      role="status"
      aria-live="polite"
      className="pointer-events-none absolute left-1/2 top-full z-50 mt-1 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-md border border-line bg-white px-2 py-1 text-[11px] font-semibold text-ink shadow-sm"
    >
      <span aria-hidden="true" className="size-3 rounded-full border-2 border-line border-t-red motion-safe:animate-spin" />
      Открываем раздел…
    </span>
  );
}
