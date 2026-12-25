/** Service-role-only queue adapter. No VK API calls, no secret-bearing logs. */
import { createHash } from "node:crypto";
const MAX_ROWS = 100;
const OFFER_KEYS = new Set([
  "couponId", "ownerId", "fingerprint", "permissionSource", "permissionKind", "reviewedAt", "validUntil",
  "summary", "classification", "vkErid", "vkLegalText", "vkTextMarkingApproved", "format",
]);
const INFO_KEYS = new Set([
  "id", "ownerId", "fingerprint", "classification", "permissionSource", "reviewedAt", "validUntil",
]);

export function validOwner(ownerId) { return typeof ownerId === "string" && /^-[1-9]\d{0,14}$/.test(ownerId); }
export function validReviewId(value, kind) {
  return typeof value === "string" && value.length <= 100 &&
    (kind === "offer" ? /^[1-9]\d{0,15}$/.test(value) && Number.isSafeInteger(Number(value)) :
      kind === "information" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value));
}

function safeReference(value) {
  if (typeof value !== "string" || value.length > 512) return false;
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password &&
      ![...u.searchParams.keys()].some(k => /token|secret|pass|session|auth|key|cookie|signature/i.test(k)) &&
      !/access_token|refresh_token|password|sessionid|authorization|signature=/i.test(u.hash);
  } catch { return false; }
}

export function reviewIdentity(kind, review) {
  if (!review || typeof review !== "object" || Array.isArray(review)) return null;
  const keys = kind === "offer" ? OFFER_KEYS : kind === "information" ? INFO_KEYS : null;
  if (!keys || !Object.keys(review).every(k => keys.has(k)) || !validOwner(review.ownerId) ||
      typeof review.fingerprint !== "string" || !/^[0-9a-f]{64}$/.test(review.fingerprint) ||
      !safeReference(review.permissionSource)) return null;
  const id = kind === "offer" && Number.isSafeInteger(review.couponId) ? String(review.couponId) :
    kind === "information" ? review.id : null;
  if (!validReviewId(id, kind)) return null;
  const time = value => typeof value === "string" && /T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? Date.parse(value) : NaN;
  const start = time(review.reviewedAt);
  const end = time(review.validUntil);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start ||
      end > start + (kind === "offer" ? 1 : 7) * 86400000 ||
      JSON.stringify(review).length > 5000) return null;
  return { kind, id, ownerId: review.ownerId, start, end };
}

function queueConfig(env) {
  const raw = env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const key = env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
  if (!raw || !key) throw Error("Durable review queue not configured");
  let u;
  try { u = new URL(raw); } catch { throw Error("Invalid review queue configuration"); }
  if (u.protocol !== "https:" || u.username || u.password || u.search || u.hash || !["","/"].includes(u.pathname)) {
    throw Error("Invalid review queue configuration");
  }
  return { origin: u.origin, key };
}
export function queueConfigured(env) {
  return Boolean(env.NEXT_PUBLIC_SUPABASE_URL?.trim() && env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}
function request(fetchImpl, config, url, init = {}) {
  return fetchImpl(url, {
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15000), ...init,
    headers: {
      apikey: config.key, Authorization: "Bearer " + config.key,
      "Content-Type": "application/json", ...init.headers,
    },
  });
}

export async function loadVkReviewQueue({ ownerId, env = process.env, fetchImpl = globalThis.fetch, now = Date.now() }) {
  if (!validOwner(ownerId)) throw Error("Explicit VK owner required for queue");
  const config = queueConfig(env);
  const date = new Date(now).toISOString();
  const url = new URL("/rest/v1/vk_reviewed_queue", config.origin);
  url.search = new URLSearchParams({
    select: "owner_id,kind,review_id,review,reviewed_at,valid_until,revoked_at",
    owner_id: "eq." + ownerId, revoked_at: "is.null",
    reviewed_at: "lte." + date, valid_until: "gt." + date, order: "kind.asc,review_id.asc", limit: String(MAX_ROWS + 1),
  }).toString();
  const res = await request(fetchImpl, config, url.href);
  if (!res.ok) throw Error("Durable review queue unavailable");
  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length > MAX_ROWS) throw Error("Invalid or oversized review queue");
  const reviews = [], informationReviews = [], seen = new Set();
  for (const row of rows) {
    const identity = reviewIdentity(row?.kind, row?.review);
    // Expired rows are skipped even if an old DB response was served.
    if (!identity || row.owner_id !== ownerId || identity.ownerId !== ownerId ||
        row.review_id !== identity.id || row.revoked_at !== null ||
        Date.parse(row.reviewed_at) !== identity.start || Date.parse(row.valid_until) !== identity.end) {
      throw Error("Invalid review queue row");
    }
    const key = identity.kind + ":" + identity.id;
    if (seen.has(key)) throw Error("Duplicate review queue identity");
    seen.add(key);
    if (identity.start > now || identity.end <= now) continue;
    (identity.kind === "offer" ? reviews : informationReviews).push(row.review);
  }
  return { reviews, informationReviews };
}

const canonicalReview = x => JSON.stringify(Object.fromEntries(Object.entries(x).sort(([a],[b]) => a.localeCompare(b))));
export function sameReview(a, b) {
  return Boolean(a && b && canonicalReview(a) === canonicalReview(b));
}

export function reviewSelector(kind, review) {
  const identity = reviewIdentity(kind, review);
  if (!identity) throw Error("Invalid exact review selector");
  const revision = createHash("sha256").update(canonicalReview(review)).digest("hex");
  return kind + ":" + identity.id + ":" + revision;
}

export function validReviewSelector(value) {
  if (typeof value !== "string") return false;
  const [kind, id, revision, ...extra] = value.split(":");
  return extra.length === 0 && validReviewId(id, kind) && /^[0-9a-f]{64}$/.test(revision || "");
}

export async function upsertVkReview({ kind, review, env, fetchImpl, now }) {
  const identity = reviewIdentity(kind, review);
  if (!identity || identity.start > now || identity.end <= now) throw Error("Invalid or stale review");
  const config = queueConfig(env);
  const res = await request(fetchImpl, config, config.origin + "/rest/v1/rpc/upsert_vk_review", {
    method: "POST", body: JSON.stringify({
      p_owner_id: identity.ownerId, p_kind: kind, p_review_id: identity.id, p_review: review,
      p_reviewed_at: new Date(identity.start).toISOString(), p_valid_until: new Date(identity.end).toISOString(),
    }),
  });
  if (!res.ok) throw Error("Review upsert failed; queue unavailable");
  const result = await res.json();
  if (typeof result !== "boolean") throw Error("Review upsert response invalid");
  return result;
}

export async function revokeVkReview({ kind, id, ownerId, expectedReviewedAt, env, fetchImpl }) {
  if (!validOwner(ownerId) || !validReviewId(id, kind) ||
      typeof expectedReviewedAt !== "string" || !/T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(expectedReviewedAt) ||
      !Number.isFinite(Date.parse(expectedReviewedAt))) throw Error("Invalid exact revoke request");
  const config = queueConfig(env);
  const res = await request(fetchImpl, config, config.origin + "/rest/v1/rpc/revoke_vk_review", {
    method: "POST", body: JSON.stringify({
      p_owner_id: ownerId, p_kind: kind, p_review_id: id, p_expected_reviewed_at: new Date(expectedReviewedAt).toISOString(),
    }),
  });
  if (!res.ok) throw Error("Review revocation failed; queue unavailable");
  const result = await res.json();
  if (typeof result !== "boolean") throw Error("Review revocation response invalid");
  return result;
}
