/** Separate VK workflow. No Telegram payload, no borrowed affiliate link or banner. */
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { allowPrivateVkPreview, publicVkResult } from "./vk-public-output.mjs";
import { expiryTimestamp } from "../src/lib/couponExpiry.ts";
import { buildVkCandidate, selectVkCandidates, vkFingerprint } from "../src/lib/vkEditorial.ts";
import { selectVkInformation, vkInfoIdeas } from "../src/lib/vkInformation.ts";
import { loadVkReviewQueue, queueConfigured, sameReview, reviewSelector, validReviewSelector } from "./vk-reviewed-queue.mjs";

const SITE = "https://promofact.ru";
const API = "https://api.vk.com/method/wall.post";
const TIMEOUT = 15_000;

function request(fetchImpl, url, init = {}) {
  return fetchImpl(url, {
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(TIMEOUT), ...init,
  });
}

function freshUrl(path, now) {
  const url = new URL(path, SITE);
  url.searchParams.set("_vk_verify", String(now));
  return url.href;
}

function decodeHtml(html) {
  return html.replace(/&(amp|quot|apos|lt|gt|nbsp|#x[0-9a-f]+|#\d+);/gi, (whole, entity) => {
    const known = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };
    if (known[entity.toLowerCase()]) return known[entity.toLowerCase()];
    const n = entity.startsWith("#x") || entity.startsWith("#X")
      ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
    return Number.isInteger(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : whole;
  });
}

const clean = str => str.replace(/\s+/gu, " ").trim();

export function exactCardVisible(html, coupon) {
  // Do not match Next's serialized hydration data or an unrelated offer.
  // Limit evidence to a real server-rendered article and its actual href.
  const surface = html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>|<!--[\s\S]*?-->/gi, "");
  const cards = surface.match(/<article\b[^>]*>[\s\S]*?<\/article\s*>/gi) || [];
  const matching = cards.filter(card => {
    const begin = card.slice(0, card.indexOf(">") + 1);
    return new RegExp('(?:^|\\s)id=["\']coupon-' + coupon.id + '["\'](?:\\s|>)', "i").test(begin);
  });
  if (matching.length !== 1) return false;
  const card = matching[0];
  const target = coupon.affiliate.link || coupon.affiliate.landingLink || coupon.store.site;
  const hrefs = Array.from(card.matchAll(/<a\b[^>]*\shref=(["'])(.*?)\1/gi), m => decodeHtml(m[2]));
  const text = clean(decodeHtml(card.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "").replace(/<[^>]+>/g, " ")));
  // The actual site deliberately masks non-Perfluence tracking hrefs in SSR
  // to avoid crawler-generated partner clicks. Do not hover or reveal them.
  // Prove the exact internal coupon anchor + expected masked code + visible
  // legal/deadline instead; public API fingerprint proves the full source.
  const protectedAnchor = target && !target.includes("prfl.me") && hrefs.includes("#coupon-" + coupon.id);
  const code = coupon.promocode.code;
  const mask = code.length > 5 ? code.slice(0, 2) + "••••" + code.slice(-2) : "••••••••";
  const expiry = expiryTimestamp(coupon.promocode.expires);
  if (!target || !Number.isFinite(expiry) || /Уточните (?:условия|код)/iu.test(text)) return false;
  const date = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: "Europe/Moscow" }).format(new Date(expiry));
  return Boolean((hrefs.includes(target) || protectedAnchor) &&
    (text.includes(mask) || text.includes(code)) && text.toLocaleLowerCase("ru-RU").includes(date.toLocaleLowerCase("ru-RU")) &&
    (!coupon.affiliate.ordText || text.includes(clean(coupon.affiliate.ordText))));
}

export async function currentCatalog(fetchImpl, now) {
  const res = await request(fetchImpl, freshUrl("/api/catalog", now), {
    headers: { "Cache-Control": "no-cache", Accept: "application/json" },
  });
  if (!res.ok) throw new Error("Catalogue unavailable");
  const payload = await res.json();
  if (!Array.isArray(payload.coupons)) throw new Error("Invalid catalogue format");
  return payload.coupons;
}

export async function siteCardOk(fetchImpl, c, now) {
  const res = await request(fetchImpl, freshUrl("/store/" + c.store.slug, now), {
    headers: { "Cache-Control": "no-cache", Accept: "text/html" },
  });
  return res.ok && exactCardVisible(await res.text(), c);
}

function publicationConfig(env, needsToken = true) {
  const ownerId = env.VK_OWNER_ID?.trim() || "";
  const token = needsToken ? env.VK_USER_TOKEN?.trim() || "" : "";
  const sbUrl = env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const sbKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
  let url;
  try { url = new URL(sbUrl); } catch { /* fail closed */ }
  if (!/^-[1-9]\d{0,14}$/.test(ownerId) || (needsToken && !token) || !url ||
      url.protocol !== "https:" || url.username || url.password || !sbKey) {
    throw new Error("VK explicit owner or durable ledger configuration missing (live send also requires user token)");
  }
  return { ownerId, token, sbOrigin: url.origin, sbKey };
}

// Read-only authoritative ledger check. This is informational only: the
// actual send still acquires the serializing reservation, and pending entries
// count. No token, writes or reserve calls are needed for a preview.
async function previewSlot(fetchImpl, config, candidate) {
  const url = new URL("/rest/v1/rpc/preview_vk_editorial_delivery", config.sbOrigin);
  url.searchParams.set("p_key", candidate.deliveryKey);
  url.searchParams.set("p_store", candidate.storeSlug || candidate.coupon.store.slug);
  const res = await request(fetchImpl, url.href, {
    headers: { apikey: config.sbKey, Authorization: "Bearer " + config.sbKey, Accept: "application/json" },
  });
  if (!res.ok) throw Error("Durable VK preview ledger unavailable");
  const result = await res.json();
  if (typeof result !== "boolean") throw Error("Invalid preview ledger response");
  return result;
}

function pilotFor(kind, candidate) {
  const selector = reviewSelector(kind, candidate.review);
  const payload = createHash("sha256").update(JSON.stringify([
    candidate.deliveryKey, candidate.text, candidate.url,
  ])).digest("hex");
  return { selector, permit: selector + ":" + payload };
}

function pilotSelector(permit) {
  if (typeof permit !== "string") throw Error("Exact pilot permit required");
  const split = permit.lastIndexOf(":");
  const selector = permit.slice(0, split);
  if (split < 0 || !validReviewSelector(selector) || !/^[0-9a-f]{64}$/.test(permit.slice(split + 1))) {
    throw Error("Invalid exact pilot permit");
  }
  return selector;
}

// The manual route is mutually exclusive with scheduled publication. Even an
// enabled scheduler does not permit a manually chosen live send; the exact
// reviewed identity AND rendered payload must match a separately configured
// manual permit. Fail before any network on missing/malformed consent.
function runGate({ dryRun, store, exactReview, manualReview, env }) {
  if (store && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(store)) throw new Error("Invalid store filter");
  if (exactReview !== undefined && (!dryRun || !validReviewSelector(exactReview))) throw Error("Exact review is preview-only");
  if (manualReview !== undefined) {
    if (dryRun || exactReview !== undefined || store) throw Error("Manual pilot requires one exclusive exact permit");
    if (!validReviewSelector(manualReview)) throw Error("Invalid exact pilot review selector");
    try {
      if (pilotSelector(env.VK_MANUAL_PILOT_PERMIT) !== manualReview) return "pilot-not-authorized";
    } catch { return "pilot-not-authorized"; }
  } else if (!dryRun && env.VK_AUTOPUBLISH_ENABLED !== "true") {
    return "disabled";
  }
  return null;
}

async function reserve(fetchImpl, config, candidate) {
  const res = await request(fetchImpl, config.sbOrigin + "/rest/v1/rpc/reserve_vk_editorial_delivery", {
    method: "POST",
    headers: {
      apikey: config.sbKey, Authorization: "Bearer " + config.sbKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ p_key: candidate.deliveryKey, p_store: candidate.storeSlug || candidate.coupon.store.slug }),
  });
  if (!res.ok) throw new Error("Durable VK reservation unavailable; no post attempted");
  const result = await res.json();
  if (typeof result !== "boolean") throw new Error("Invalid reservation response; no post attempted");
  return result;
}

async function finish(fetchImpl, config, candidate, postId, now) {
  const url = new URL("/rest/v1/posting_deliveries", config.sbOrigin);
  url.searchParams.set("delivery_key", "eq." + candidate.deliveryKey);
  url.searchParams.set("channel", "eq.vk");
  url.searchParams.set("status", "eq.pending");
  url.searchParams.set("select", "delivery_key");
  const res = await request(fetchImpl, url.href, {
    method: "PATCH",
    headers: {
      apikey: config.sbKey, Authorization: "Bearer " + config.sbKey,
      "Content-Type": "application/json", Prefer: "return=representation",
    },
    body: JSON.stringify({ status: "sent", sent_at: new Date(now).toISOString(), message_id: postId }),
  });
  if (!res.ok) return false;
  const result = await res.json();
  return Array.isArray(result) && result.length === 1 && result[0].delivery_key === candidate.deliveryKey;
}

export async function infoPageOk(fetchImpl, item, now) {
  const response = await request(fetchImpl, freshUrl(item.path, now), {
    headers: { "Cache-Control": "no-cache", Accept: "text/html" },
  });
  if (!response.ok) return false;
  const html = (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>|<!--[\s\S]*?-->/gi, "");
  const headings = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map(m => clean(decodeHtml(m[1].replace(/<[^>]+>/g, " "))));
  return headings.length === 1 && headings[0] === item.heading;
}

async function sendReserved(fetchImpl, config, final, now) {
  const ownerId = config.ownerId;
  let postId;
  try {
    // The official 5.199 schema defines wall.post user-token access and negative
    // owner_id/from_group. Use URL encoded body, not secrets in URL/log output.
    const res = await request(fetchImpl, API, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        v: "5.199", access_token: config.token, owner_id: ownerId, from_group: "1",
        message: final.text, attachments: final.url, guid: final.deliveryKey,
      }).toString(),
    });
    const result = await res.json();
    if (res.ok && !result.error && Number.isSafeInteger(result.response?.post_id) && result.response.post_id > 0) {
      postId = result.response.post_id;
    }
  } catch { /* never retry ambiguous provider timeout/network response */ }
  if (!postId) return { status: "send-uncertain", sent: 0, manualReview: true };

  let completed = false;
  try { completed = await finish(fetchImpl, config, final, postId, now()); } catch { /* manual reconciliation */ }
  return {
    status: completed ? "posted" : "posted-ledger-unconfirmed",
    sent: 1, postId, postUrl: "https://vk.com/wall" + ownerId + "_" + postId,
    manualReview: !completed,
  };
}

export async function runVkEditorial({
  dryRun = true, store, reviews, informationReviews = [], env = process.env, fetchImpl = globalThis.fetch,
  now = () => Date.now(), refreshReviews, exactReview, manualReview,
} = {}) {
  const stopped = runGate({ dryRun, store, exactReview, manualReview, env });
  if (stopped) return { status: stopped, sent: 0 };
  const selectedReview = manualReview === undefined ? exactReview : manualReview;
  const manualPermit = manualReview === undefined ? undefined : env.VK_MANUAL_PILOT_PERMIT;
  const ownerId = env.VK_OWNER_ID?.trim() || "";
  if (!Array.isArray(reviews) || !Array.isArray(informationReviews)) throw new Error("Invalid VK review registry");
  if (reviews.length === 0 && (informationReviews.length === 0 || store)) return {
    status: selectedReview ? "selected-review-not-eligible" : "no-reviewed-offers", sent: 0,
    ...(dryRun && !store && !selectedReview ? { unapprovedIdeas: vkInfoIdeas().map(({ id, text, url }) => ({ id, text, url })) } : {}),
  };
  if (!/^-[1-9]\d{0,14}$/.test(ownerId)) throw new Error("Explicit VK community owner ID required");
  if (!dryRun && typeof refreshReviews !== "function") throw Error("Durable review source required before publication");
  const config = publicationConfig(env, !dryRun);
  const stillActive = async (item, kind) => {
    const current = await refreshReviews();
    const rows = kind === "offer" ? current?.reviews : current?.informationReviews;
    if (!Array.isArray(rows)) throw Error("Review queue recheck unavailable");
    return rows.some(r => sameReview(r, item.review));
  };
  const catalogue = reviews.length ? await currentCatalog(fetchImpl, now()) : [];
  const matches = (item, kind) => {
    if (!selectedReview) return true;
    const { selector, permit } = pilotFor(kind, item);
    return selector === selectedReview && (manualPermit === undefined || manualPermit === permit);
  };
  // Filter AFTER normal selection, preserving duplicate/ambiguity checks.
  const candidates = selectVkCandidates(catalogue, reviews, ownerId, now(), store).filter(c => matches(c, "offer"));
  const info = store ? [] : selectVkInformation(informationReviews, ownerId, now()).filter(c => matches(c, "information"));
  const reasons = { reviewed: reviews.length + informationReviews.length, matching: candidates.length + info.length };
  if (!candidates.length && !info.length) return { status: selectedReview ? "selected-review-not-eligible" : "no-eligible-offers", sent: 0, ...reasons };

  // Preview reads the website AND actual ledger, never reserves or posts.
  if (dryRun) {
    const previews = [];
    for (const candidate of candidates.slice(0, 3)) {
      if (!await siteCardOk(fetchImpl, candidate.coupon, now())) continue;
      if (!buildVkCandidate(candidate.coupon, candidate.review, ownerId, now())) continue;
      const slotAvailable = await previewSlot(fetchImpl, config, candidate);
      if (typeof refreshReviews === "function" && !await stillActive(candidate, "offer")) continue;
      if (!buildVkCandidate(candidate.coupon, candidate.review, ownerId, now())) continue;
      const pilot = pilotFor("offer", candidate);
      previews.push({ id: candidate.coupon.id, store: candidate.coupon.store.slug, text: candidate.text, url: candidate.url,
        reviewSelector: pilot.selector, pilotPermit: pilot.permit, slotAvailable });
    }
    for (const item of info) {
      if (previews.length >= 3) break;
      if (await infoPageOk(fetchImpl, item, now()) && selectVkInformation(informationReviews, ownerId, now()).some(c => c.id === item.id)) {
        const slotAvailable = await previewSlot(fetchImpl, config, item);
        if (typeof refreshReviews === "function" && !await stillActive(item, "information")) continue;
        if (!selectVkInformation(informationReviews, ownerId, now()).some(c => c.id === item.id)) continue;
        const pilot = pilotFor("information", item);
        previews.push({ id: item.id, kind: "own-site-information", text: item.text, url: item.url,
          reviewSelector: pilot.selector, pilotPermit: pilot.permit, slotAvailable });
      }
    }
    return { status: "preview", sent: 0, ...reasons, previews, historyChecked: previews.length > 0 };
  }

  for (const candidate of candidates) {
    if (!await siteCardOk(fetchImpl, candidate.coupon, now())) continue;
    if (!buildVkCandidate(candidate.coupon, candidate.review, ownerId, now())) continue;
    if (!await stillActive(candidate, "offer")) continue;
    if (!await reserve(fetchImpl, config, candidate)) continue;

    // After committing our reservation, re-fetch the current source, not a queued
    // Telegram post, and check its exact visible card and wall-clock deadline.
    // On ANY uncertainty the reservation remains pending and is never retried automatically.
    const latest = (await currentCatalog(fetchImpl, now())).filter(c => c.id === candidate.coupon.id);
    if (latest.length !== 1 || vkFingerprint(latest[0]) !== candidate.review.fingerprint ||
        !await siteCardOk(fetchImpl, latest[0], now())) {
      return { status: "source-changed-after-reserve", sent: 0, manualReview: true };
    }
    if (!await stillActive(candidate, "offer")) return { status: "review-revoked-or-replaced-after-reserve", sent: 0, manualReview: true };
    const final = buildVkCandidate(latest[0], candidate.review, ownerId, now());
    if (!final || final.text !== candidate.text || !matches(final, "offer")) return { status: "expired-after-reserve", sent: 0, manualReview: true };

    return sendReserved(fetchImpl, config, final, now);

  }
  // Independently reviewed informational fallback only, never a generic code,
  // Telegram payload, or branded deal. The same durable caps apply.
  for (const item of info) {
    if (!await infoPageOk(fetchImpl, item, now())) continue;
    if (!selectVkInformation(informationReviews, ownerId, now()).some(c => c.id === item.id)) continue;
    if (!await stillActive(item, "information")) continue;
    if (!await reserve(fetchImpl, config, item)) continue;
    if (!await infoPageOk(fetchImpl, item, now())) return { status: "source-changed-after-reserve", sent: 0, manualReview: true };
    if (!await stillActive(item, "information")) return { status: "review-revoked-or-replaced-after-reserve", sent: 0, manualReview: true };
    const final = selectVkInformation(informationReviews, ownerId, now()).find(c => c.id === item.id);
    if (!final || final.text !== item.text || !matches(final, "information")) return { status: "expired-after-reserve", sent: 0, manualReview: true };
    return sendReserved(fetchImpl, config, final, now);
  }
  return { status: "no-delivery-slot", sent: 0, ...reasons };
}

/** Production entry point. The checked-in arrays are not a live input. */
export async function runVkScheduled({
  dryRun = true, store, exactReview, manualReview, env = process.env, fetchImpl = globalThis.fetch, now = () => Date.now(),
} = {}) {
  const stopped = runGate({ dryRun, store, exactReview, manualReview, env });
  if (stopped) return { status: stopped, sent: 0 };
  if (!queueConfigured(env)) {
    if (!dryRun) throw Error("Durable review queue not configured");
    return { status: "review-queue-not-configured", sent: 0,
      ...(!exactReview ? { unapprovedIdeas: vkInfoIdeas().map(({ id, text, url }) => ({ id, text, url })) } : {}) };
  }
  const ownerId = env.VK_OWNER_ID?.trim() || "";
  const refreshReviews = () => loadVkReviewQueue({ ownerId, env, fetchImpl, now: now() });
  const initial = await refreshReviews();
  return runVkEditorial({ dryRun, store, exactReview, manualReview, env, fetchImpl, now, ...initial, refreshReviews });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Scheduled --publish needs its flag; --pilot needs the exact separately
  // configured permit and can never fall through to the scheduled route.
  // Never use checked-in examples, or fallback to them if a durable read fails.
  try {
    const rawArgs = process.argv.slice(2);
    const privatePreview = allowPrivateVkPreview(rawArgs,process.env);
    const args = rawArgs.filter(a=>a!=="--private-preview");
    if (args.length === 1 && args[0] === "--ideas") {
      const ideas = { status: "unapproved-information-ideas", sent: 0, ideas: vkInfoIdeas().map(({ id, text, url }) => ({ id, text, url })) }; console.log(JSON.stringify(privatePreview ? ideas : publicVkResult(ideas), null, 2));
    } else {
      const modes = args.filter(a => a === "--publish" || a === "--dry-run" || a.startsWith("--pilot="));
      if (args.some(arg => arg !== "--publish" && arg !== "--dry-run" && !["--store=", "--review=", "--pilot="].some(p => arg.startsWith(p))) ||
          modes.length > 1 || ["--store=", "--review="].some(p => args.filter(a => a.startsWith(p)).length > 1)) throw new Error("Invalid options");
      const manualReview = modes[0]?.startsWith("--pilot=") ? modes[0].slice(8) : undefined;
      const result = await runVkScheduled({
        dryRun: !args.includes("--publish") && manualReview === undefined,
        store: args.find(a => a.startsWith("--store="))?.slice(8),
        exactReview: args.find(a => a.startsWith("--review="))?.slice(9), manualReview,
      });
      console.log(JSON.stringify(privatePreview ? result : publicVkResult(result), null, 2));
      if (result.manualReview || (manualReview !== undefined && result.status !== "posted")) process.exitCode = 1;
    }
  } catch {
    // The transport can include credentials in a thrown error; log no raw response.
    console.error("VK editorial run stopped: configuration, registry, source or ledger unavailable. No automatic retry.");
    process.exitCode = 1;
  }
}
