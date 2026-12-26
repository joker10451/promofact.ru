import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Coupon } from "@/lib/types";
import dynamicOverdueFeed from "@/data/dynamic-overdue-erids.json";

/**
 * ERIDs of publications that Perfluence lists under "Необходимо удалить" (offer clause 6.16):
 * ORD reporting stops 30 days after the post, so an ad that still carries one of these markers
 * is shown without reporting. Taken from the dashboard on 10 Nov 2026 (91 posts: site 61,
 * Telegram 23, Dzen 7).
 *
 * A coupon carrying any of them is dropped BEFORE de-duplication, so a fresh placement of the
 * same project from the widget takes its place; when the widget has none yet, the offer is
 * simply not shown. Add new ones from the dashboard list (Публикации → Необходимо удалить).
 */
export const OVERDUE_PLACEMENT_ERIDS: ReadonlySet<string> = new Set([
  // site (61)
  "2Ranymq94ZR",
  "2RanymzKnrw",
  "2RanymjD7S3",
  "2RanynXHSiw",
  "2Ranynn1Gx3",
  "2RanymqXEoM",
  "2Ranymp3FX1",
  "2Ranyo1nN4T",
  "2Ranyo4fyN3",
  "2RanynJ4HWB",
  "2Ranyn6Ahqm",
  "2RanynhqnEX",
  "2Ranyo4VZb1",
  "2Ranyo31aJf",
  "2RanymwK8XD",
  "2Ranymuq9Es",
  "2RanymtM9xX",
  "2RanymbzGXM",
  "2RanymKkRSb",
  "2RanynC1c4T",
  "2RanykDV59d",
  "2RanyoF7adh",
  "2RanynnP7i3",
  "2Ranynku8Rh",
  "2RanynunP9u",
  "2RanykzbK23",
  "2Ranyo7PWDh",
  "2RanynobeqZ",
  "2RanykNqXoq",
  "2RanykMXHVV",
  "2RanynXXtxs",
  "2Ranynq5e7u",
  "2RanynLoVAB",
  "2RanynobJpj",
  "2RanykEC3Sj",
  "2RanymLou2T",
  "2RanykKnWVH",
  "2RanymYcmsR",
  "2RanynHqWbV",
  "2RanymtDkgK",
  "2RanykUgmfH",
  "2RanykwNDFZ",
  "2Ranyn4bfej",
  "2RanynaFRHd",
  "2Ranynj9Lyh",
  "2RanykNkpXu",
  "2Ranyn65ew5",
  "2Ranymess9D",
  "2RanykFLt8B",
  "2RanymXTvjV",
  "2Ranyk7vwiT",
  "2RanynYfPQw",
  "2RanynSjSHZ",
  "2RanynhZK71",
  "2RanymxNatT",
  "2RanyoDYWqy",
  "2Ranyk7g9Y7",
  "2RanynFCKB1",
  "2RanymUAmpP",
  "2RanymGhNJ7",
  "2RanymXWEfm",
  // telegram (23)
  "2Ranyo7Lmrb",
  "2Ranynyn94F",
  "2RanynaQ9oq",
  "2RanykGT3LF",
  "2RanykdUem1",
  "2RanyninBsH",
  "2RanykAX6Cs",
  "2RanynSzDQ7",
  "2Ranyo1G8Lb",
  "2RanykWRCj5",
  "2RanynYtV7q",
  "2Ranyn3G5LF",
  "2RanynSb36T",
  "2RanykDb6uR",
  "2RanymroRFy",
  "2RanykMFSjm",
  "2RanymFMnjm",
  "2RanykkbktB",
  "2RanykjB8eP",
  "2RanynRNo63",
  "2RanyoEumRu",
  "2RanykNj6PM",
  "2RanyktWEYK",
  // dzen (7)
  "2RanykFca3u",
  "2Ranyk9ERHV",
  "2Ranyo8oMQX",
  "2RanymnD12T",
  "2RanynNJP2T",
  "2Ranyo18doq",
  "2Ranymrx6MZ",
]);

const DYNAMIC_OVERDUE_ERIDS = new Set<string>(
  Array.isArray((dynamicOverdueFeed as { erids?: unknown }).erids)
    ? (dynamicOverdueFeed as { erids: unknown[] }).erids.filter((e): e is string => typeof e === "string" && e.length >= 6)
    : [],
);
const RUNTIME_OVERDUE_CACHE_PATH = path.join(os.tmpdir(), "promofact-runtime-overdue-erids.json");
const globalForOverdue = globalThis as typeof globalThis & {
  __promofactRuntimeOverdueErids?: Set<string>;
};

function loadRuntimeOverdueErids(): Set<string> {
  if (globalForOverdue.__promofactRuntimeOverdueErids) {
    return globalForOverdue.__promofactRuntimeOverdueErids;
  }
  const set = new Set<string>();
  try {
    if (fs.existsSync(RUNTIME_OVERDUE_CACHE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(RUNTIME_OVERDUE_CACHE_PATH, "utf8"));
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (typeof item === "string" && item.trim().length >= 6 && !item.includes("AUTOTEST")) {
            set.add(item.trim());
          }
        }
      }
    }
  } catch {
    // Ignore cache read failures; live autopilot will repopulate in memory.
  }
  globalForOverdue.__promofactRuntimeOverdueErids = set;
  return set;
}

const RUNTIME_OVERDUE_ERIDS = loadRuntimeOverdueErids();

/** Register 30-day overdue ERIDs discovered live on VPS without waiting for git rebuild. */
export function addRuntimeOverdueErids(erids: Iterable<string>): number {
  let added = 0;
  for (const raw of erids) {
    const clean = String(raw || "").trim();
    if (clean.length >= 6 && !OVERDUE_PLACEMENT_ERIDS.has(clean) && !DYNAMIC_OVERDUE_ERIDS.has(clean) && !RUNTIME_OVERDUE_ERIDS.has(clean)) {
      RUNTIME_OVERDUE_ERIDS.add(clean);
      added++;
    }
  }
  if (added > 0) {
    try {
      const persistable = [...RUNTIME_OVERDUE_ERIDS].filter((e) => !e.includes("AUTOTEST"));
      fs.writeFileSync(RUNTIME_OVERDUE_CACHE_PATH, JSON.stringify(persistable), "utf8");
    } catch {
      // Ignore read-only tmpfs errors.
    }
  }
  return added;
}

export function isOverdueErid(erid: string | undefined | null): boolean {
  const clean = String(erid || "").trim();
  if (!clean) return false;
  return OVERDUE_PLACEMENT_ERIDS.has(clean) || DYNAMIC_OVERDUE_ERIDS.has(clean) || RUNTIME_OVERDUE_ERIDS.has(clean);
}

function eridsIn(text: string | undefined | null): string[] {
  return [...(text ?? "").matchAll(/erid[=: ]+([A-Za-z0-9]{8,})/gi)].map((m) => m[1]);
}

/** True when any marker, link or legal text of the coupon carries an overdue ERID. */
export function carriesOverduePlacement(c: Pick<Coupon, "affiliate"> & { extraLinks?: Coupon["extraLinks"] }): boolean {
  const a = c.affiliate;
  const found = [
    a.ordMarker,
    ...eridsIn(a.link), ...eridsIn(a.landingLink), ...eridsIn(a.ordText),
    ...(c.extraLinks ?? []).flatMap((l) => eridsIn(l.link)),
  ];
  return found.some((e) => isOverdueErid(e));
}

/** Codes the partner reports as used up ("закончились промокоды"); they must not be shown even while the widget still lists them. */
export const EXHAUSTED_PROMO_CODES: ReadonlySet<string> = new Set([
  "PERPREGA309361", // СберЗдоровье: старое размещение 11 Nov 2026; обновлённая ссылка 28 Nov (sites/4fkgs6?erid=2RanynAWCDA) разрешена явно
]);

// Published website post #17624276: nominal code validity is 31 January, but
// code tracking ends on 21 January (date-only, fail closed at Moscow midnight).
export const SBER_PREGNANCY_TRACKING_END = "2027-01-20T23:59:59.999+03:00";

export function isPastReviewedSberPregnancyTracking(c: Pick<Coupon, "promocode"> & Partial<Pick<Coupon, "affiliate">>, now = Date.now()): boolean {
  return c.promocode.code.trim().toUpperCase() === "PERPREGA309361" &&
    c.affiliate?.ordMarker === "2Ranym67gwE" &&
    c.affiliate?.link === "https://sberanalizy.prfl.me/sites/n15pye?erid=2Ranym67gwE" &&
    (!Number.isFinite(now) || now > Date.parse(SBER_PREGNANCY_TRACKING_END));
}

export function isExhaustedCode(c: Pick<Coupon, "promocode"> & Partial<Pick<Coupon, "affiliate">>, now = Date.now()): boolean {
  if (isPastReviewedSberPregnancyTracking(c, now)) return true;
  const code = c.promocode.code.trim().toUpperCase();
  if (
    code === "PERPREGA309361" &&
    ((c.affiliate?.ordMarker === "2RanynAWCDA" &&
      c.affiliate?.link === "https://sberanalizy.prfl.me/sites/4fkgs6?erid=2RanynAWCDA") ||
    (c.affiliate?.ordMarker === "2Ranym67gwE" &&
      c.affiliate?.link === "https://sberanalizy.prfl.me/sites/n15pye?erid=2Ranym67gwE"))
  ) {
    return false;
  }
  return EXHAUSTED_PROMO_CODES.has(code);
}
