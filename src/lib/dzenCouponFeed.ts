import { createHash } from "node:crypto";
import { expiryTimestamp } from "@/lib/couponExpiry";
import { isRealPromoCode } from "@/lib/dedupe";
import { isRegulatedAdvertiser } from "@/lib/regulatedAds";
import type { Coupon } from "@/lib/types";

export const ORIGIN = "https://promofact.ru";
export const DZEN_CHANNEL_ID = "66d486816000f25d542e7180";
export const FEED_PATH = "/dzen-rss.xml";

// Grants are per creative, NOT another catalogue. Prices, codes' descriptions,
// region, expiry and limits come from the same public coupons as /store.
// Review the rendered content, rights to the cover, date and channel with the
// advertiser before pinning the digest. A changed offer needs a fresh review.
export type DzenGrant = {
  status: "pending" | "approved";
  id: string;
  projectId: number;
  dzenPlacementId: number; // Perfluence post for this channel, not the site post.
  slug: string;
  publishAt: string;
  removeAfter: string;
  refs: readonly { id: number; code: string }[];
  intro: string;
  note: string;
  title: string;
  coverPath: string;
  coverBytes: number;
  coverWidth: number;
  coverHeight: number;
  channelId: string;
  dzenLink: string;
  dzenErid: string;
  advertiser: string;
  legalName: string; // legal name established from both placements
  coverSha256: string; // pins the actual approved artwork bytes
  approvedSha256: string;
};
export const GRANTS: readonly DzenGrant[] = []; // Nothing is sent on a site's approval alone.

const isSlug = (s: string) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
const allowedDate = (s: string) =>
  /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?(?:Z|[+-]\d\d:\d\d)$/.test(s) &&
  Number.isFinite(Date.parse(s));
const textOnly = (s: string) =>
  !!s &&
  !/(?:https?:|www\.|prfl\.me|\berid\s*[:=])/iu.test(s) &&
  [...s].every((ch) => {
    const n = ch.codePointAt(0)!;
    return (
      n === 9 ||
      n === 10 ||
      n === 13 ||
      (n >= 32 && n <= 0xd7ff) ||
      (n >= 0xe000 && n <= 0xfffd) ||
      (n >= 0x10000 && n <= 0x10ffff)
    );
  });
// Do not use locale-dependent prose in a pinned creative: ICU revisions can
// change whitespace and punctuation between staging and the production host.
const normalizeWords = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const nameInLabel = (label: string, name: string) =>
  (" " + normalizeWords(label) + " ").includes(
    " " + normalizeWords(name) + " ",
  );
const innsIn = (s: string) =>
  [...s.matchAll(/ИНН\s*[:№]?\s*(\d{10}(?:\d{2})?)(?!\d)/giu)].map((m) => m[1]);

const dateRu = (n: number) => {
  const iso = new Date(n + 3 * 3600_000).toISOString();
  return (
    iso.slice(8, 10) +
    "." +
    iso.slice(5, 7) +
    "." +
    iso.slice(0, 4) +
    ", " +
    iso.slice(11, 16)
  );
};
const xml = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
const cdata = (s: string) =>
  "<![CDATA[" + s.replace(/\]\]>/g, "]]]]><![CDATA[>") + "]]>";

function exactLink(href: string, marker: string, owner: string) {
  try {
    const u = new URL(href);
    return (
      /^[A-Za-z0-9]{6,64}$/.test(marker) &&
      !u.username &&
      !u.password &&
      !u.port &&
      !u.hash &&
      u.protocol === "https:" &&
      /^[a-z0-9-]+\.prfl\.me$/.test(u.hostname) &&
      new RegExp("^/" + owner + "/[A-Za-z0-9_-]+/?$").test(u.pathname) &&
      u.searchParams.getAll("erid").length === 1 &&
      u.searchParams.get("erid") === marker &&
      [...u.searchParams.keys()].every((k) => k === "erid")
    );
  } catch {
    return false;
  }
}

export type DzenItem = NonNullable<ReturnType<typeof prepare>>;
// This function only PREVIEWS. Both the public page and RSS use selectApproved below.
export function prepare(g: DzenGrant, coupons: readonly Coupon[], now: number) {
  if (
    !isSlug(g.id) ||
    !isSlug(g.slug) ||
    !Number.isSafeInteger(g.projectId) ||
    g.projectId <= 0 ||
    !Number.isSafeInteger(g.dzenPlacementId) ||
    g.dzenPlacementId <= 0 ||
    g.channelId !== DZEN_CHANNEL_ID ||
    !allowedDate(g.publishAt) ||
    !allowedDate(g.removeAfter) ||
    Date.parse(g.publishAt) > now ||
    now >= Date.parse(g.removeAfter) ||
    !g.refs.length ||
    g.refs.length > 30 ||
    new Set(g.refs.map((r) => r.code.toUpperCase())).size !== g.refs.length ||
    new Set(g.refs.map((r) => r.id)).size !== g.refs.length ||
    ![g.title, g.intro, g.note, g.advertiser, g.legalName].every(textOnly) ||
    normalizeWords(g.legalName).length < 5 ||
    normalizeWords(g.legalName).split(" ").length < 2 ||
    !nameInLabel(g.advertiser, g.legalName) ||
    !/^[a-f0-9]{64}$/.test(g.coverSha256) ||
    g.title.length > 200 ||
    !/^Реклама[.:\s]/iu.test(g.advertiser) ||
    innsIn(g.advertiser).length !== 1 ||
    !/^\/images\/[a-zA-Z0-9_-]+\.(?:png|jpe?g)$/.test(g.coverPath) ||
    !Number.isSafeInteger(g.coverBytes) ||
    g.coverBytes <= 0 ||
    !Number.isSafeInteger(g.coverWidth) ||
    g.coverWidth < 700 ||
    !Number.isSafeInteger(g.coverHeight) ||
    g.coverHeight < 1 ||
    !exactLink(g.dzenLink, g.dzenErid, DZEN_CHANNEL_ID) ||
    isRegulatedAdvertiser(g.slug)
  )
    return null;

  const offers: { code: string; details: string[] }[] = [];
  let siteLink = "",
    siteLabel = "";
  for (const ref of g.refs) {
    const matches = coupons.filter(
      (c) =>
        c.id === ref.id &&
        c.store.id === g.projectId &&
        c.store.slug === g.slug &&
        c.promocode.code === ref.code,
    );
    if (matches.length !== 1) return null;
    const c = matches[0],
      p = c.promocode,
      a = c.affiliate;
    // First pilot: ordinary restaurant delivery only. No credit, health or alcohol feed.
    if (
      c.store.categorySlug !== "dostavka-iz-restoranov" ||
      p.productType ||
      p.isBarcode ||
      !isRealPromoCode(p.code) ||
      !/^[\p{L}\p{N}_-]{2,50}$/u.test(p.code) ||
      !p.bonusName ||
      !exactLink(a.link, a.ordMarker, "sites") ||
      a.ordMarker === g.dzenErid ||
      !a.ordText.includes(a.ordMarker) ||
      !nameInLabel(a.ordText, g.legalName) ||
      (/ИНН/iu.test(a.ordText) &&
        (innsIn(a.ordText).length !== 1 ||
          innsIn(a.ordText)[0] !== innsIn(g.advertiser)[0])) ||
      [g.title, g.intro, g.note, g.advertiser].some((s) =>
        s.includes(a.ordMarker),
      ) ||
      new URL(a.link).hostname !== new URL(g.dzenLink).hostname
    )
      return null;
    if (siteLink && (siteLink !== a.link || siteLabel !== a.ordText))
      return null;
    siteLink = a.link;
    siteLabel = a.ordText;
    const end = expiryTimestamp(p.expires);
    if (!Number.isFinite(end) || end < now) return null;
    const details = [
      p.bonusName,
      p.terms,
      p.customerTypeLabel,
      p.isFirstOrderOnly ? "Только для первого заказа." : null,
      p.minimumOrder
        ? `Минимальный заказ: ${p.minimumOrder.value} ${p.minimumOrder.currency}.`
        : null,
      p.region ? `Регион: ${p.region}.` : null,
      "Действует до " + dateRu(end) + " МСК.",
    ];
    const clean = [
      ...new Set(
        details.filter((s): s is string => !!s?.trim()).map((s) => s.trim()),
      ),
    ];
    if (!clean.every(textOnly) || clean.some((s) => s.includes(a.ordMarker)))
      return null;
    offers.push({ code: p.code, details: clean });
  }
  // Reject a thin card (or a padded budget value); require actual reviewed prose, plus actual conditions.
  if (
    (g.intro.trim() + " " + g.note.trim()).length < 160 ||
    [g.intro, g.note, ...offers.flatMap((o) => o.details)].join(" ").trim()
      .length < 300
  )
    return null;
  const path = "/akcii/podborka/" + g.id;
  const item = {
    id: g.id,
    projectId: g.projectId,
    placementId: g.dzenPlacementId,
    slug: g.slug,
    path,
    title: g.title,
    intro: g.intro,
    note: g.note,
    coverPath: g.coverPath,
    coverBytes: g.coverBytes,
    coverSha256: g.coverSha256,
    legalName: g.legalName,
    coverWidth: g.coverWidth,
    coverHeight: g.coverHeight,
    publishAt: g.publishAt,
    removeAfter: g.removeAfter,
    offers,
    dzenLink: g.dzenLink,
    dzenLabel: `${g.advertiser}. erid: ${g.dzenErid}`,
    siteLink,
    siteLabel,
  };
  return item;
}

export const digest = (item: DzenItem) =>
  createHash("sha256").update(JSON.stringify(item)).digest("hex");
export function selectApproved(
  grants: readonly DzenGrant[],
  coupons: readonly Coupon[],
  now: number,
) {
  const picked: DzenItem[] = [];
  const seen = new Set<string>();
  for (const g of [...grants].sort(
    (a, b) => Date.parse(b.publishAt) - Date.parse(a.publishAt),
  )) {
    if (
      g.status !== "approved" ||
      !/^[a-f0-9]{64}$/.test(g.approvedSha256) ||
      grants.filter(
        (h) => h.id === g.id || h.dzenPlacementId === g.dzenPlacementId,
      ).length !== 1
    )
      continue;
    const item = prepare(g, coupons, now);
    if (!item || digest(item) !== g.approvedSha256) continue;
    const keys = item.offers.map((o) => g.slug + ":" + o.code.toUpperCase());
    if (keys.some((k) => seen.has(k))) continue;
    keys.forEach((k) => seen.add(k));
    picked.push(item);
  }
  return picked;
}
export async function activeDzenItems() {
  const now = Date.now();
  // No catalogue fetch and no network at all for the default (unconnected) feed.
  if (
    !GRANTS.some(
      (g) =>
        g.status === "approved" &&
        Date.parse(g.publishAt) <= now &&
        now < Date.parse(g.removeAfter),
    )
  )
    return [];
  const { getCoupons } = await import("@/lib/perfluence");
  return selectApproved(GRANTS, await getCoupons(), Date.now());
}
export function renderFeed(items: readonly DzenItem[]) {
  const body = items
    .map((i) => {
      const url = ORIGIN + i.path,
        img = ORIGIN + i.coverPath;
      const paragraphs = [
        `<figure><img src="${xml(img)}" alt="${xml(i.title)}"/></figure>`,
        `<p>${xml(i.dzenLabel)}</p>`,
        `<p>${xml(i.intro)}</p>`,
        ...i.offers.map(
          (o) =>
            `<p><b>${xml(o.code)}</b>: ${o.details.map(xml).join(" ")}</p>`,
        ),
        `<p>${xml(i.note)}</p>`,
        `<p><a href="${xml(i.dzenLink)}">Перейти на сайт рекламодателя</a></p>`,
        `<p><a href="${xml(ORIGIN + "/store/" + i.slug)}">Условия на ПромоФакте</a></p>`,
      ];
      return `<item><title>${xml(i.title)}</title><link>${xml(url)}</link><guid isPermaLink="true">${xml(url)}</guid><pubDate>${new Date(i.publishAt).toUTCString()}</pubDate><category>format-article</category><description>${xml(i.intro)}</description><enclosure url="${xml(img)}" type="image/${i.coverPath.endsWith(".png") ? "png" : "jpeg"}" length="${i.coverBytes}"/><media:content url="${xml(img)}" type="image/${i.coverPath.endsWith(".png") ? "png" : "jpeg"}" medium="image"/><content:encoded>${cdata(paragraphs.join("\n"))}</content:encoded></item>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:media="http://search.yahoo.com/mrss/"><channel><title>ПромоФакт: промокоды</title><link>${ORIGIN}</link><description>Промокоды ПромоФакта и точные условия применения.</description><language>ru</language><atom:link href="${ORIGIN}${FEED_PATH}" rel="self" type="application/rss+xml"/>${body}</channel></rss>`;
}
