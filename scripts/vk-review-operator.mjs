/** Operator tool: inspect / validate / upsert / revoke exact reviews only.
 * Never imports a wall-post transport or invokes publication.
 * The runner's imports below are read-only catalogue proof helpers.
 */
import { pathToFileURL } from "node:url";
import { readFile } from "node:fs/promises";
import { buildVkCandidate, vkFingerprint } from "../src/lib/vkEditorial.ts";
import { VK_INFORMATION, selectVkInformation, vkInfoFingerprint } from "../src/lib/vkInformation.ts";
import { currentCatalog, siteCardOk, infoPageOk } from "./vk-editorial-runner.mjs";
import { hostedVkOutput, allowPrivateVkPreview, publicVkResult } from "./vk-public-output.mjs";
import { validOwner, validReviewId, reviewIdentity, reviewSelector, upsertVkReview, revokeVkReview, loadVkReviewQueue } from "./vk-reviewed-queue.mjs";

export async function runVkReviewOperator({
  operation, kind, input, apply = false, env = process.env,
  fetchImpl = globalThis.fetch, now = () => Date.now(),
} = {}) {
  if(hostedVkOutput(env) && (apply || !["inspect","list"].includes(operation)))throw Error("Hosted review workflow is read-only");
  const ownerId = env.VK_OWNER_ID?.trim() || "";
  if (!validOwner(ownerId)) throw Error("Explicit VK owner required");
  if (operation === "list") {
    if (apply) throw Error("List is read-only");
    const queue = await loadVkReviewQueue({ ownerId, env, fetchImpl, now: now() });
    // Output evidence identities, not the raw approval payload or config keys.
    const summarize = (r, k) => ({
      kind: k, id: k === "offer" ? r.couponId : r.id, fingerprint: r.fingerprint,
      reviewSelector: reviewSelector(k, r),
      reviewedAt: r.reviewedAt, validUntil: r.validUntil, classification: r.classification,
    });
    return { status: "active-reviews", sent: 0, queue: [
      ...queue.reviews.map(r => summarize(r,"offer")), ...queue.informationReviews.map(r => summarize(r,"information")),
    ] };
  }
  if (!["offer", "information"].includes(kind)) throw Error("Explicit review kind required");
  if (operation === "inspect") {
    if (apply) throw Error("Inspect is read-only");
    if (kind === "information") {
      return { status: "unapproved-information-ideas", sent: 0, ownerId,
        items: VK_INFORMATION.map(x => ({ id: x.id, fingerprint: vkInfoFingerprint(x), path: x.path, text: x.copy })) };
    }
    const id = String(input?.couponId || "");
    if (!validReviewId(id, kind)) throw Error("Exact couponId required");
    const rows = (await currentCatalog(fetchImpl, now())).filter(c => String(c?.id) === id);
    if (rows.length !== 1) throw Error("Exact coupon missing or ambiguous");
    const c = rows[0], p = c.promocode;
    return {
      status: "unapproved-offer-facts", sent: 0, ownerId, id: c.id, fingerprint: vkFingerprint(c),
      sourceCardVerified: await siteCardOk(fetchImpl, c, now()),
      facts: { store: c.store.name, slug: c.store.slug, code: p.code, bonus: p.bonusName,
        terms: p.terms, expires: p.expires, region: p.region, firstOrderOnly: p.isFirstOrderOnly },
    };
  }
  if (operation === "revoke") {
    const id = String(input?.id || "");
    const expectedReviewedAt = input?.expectedReviewedAt;
    if (!validReviewId(id, kind) || typeof expectedReviewedAt !== "string" ||
        !/T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(expectedReviewedAt) ||
        !Number.isFinite(Date.parse(expectedReviewedAt))) throw Error("Exact identity and revision required");
    if (!apply) return { status: "revoke-preview", sent: 0, ownerId, kind, id, expectedReviewedAt };
    const accepted = await revokeVkReview({ kind, id, ownerId, expectedReviewedAt, env, fetchImpl });
    return { status: accepted ? "review-revoked" : "review-not-revoked-conflict", sent: 0, kind, id };
  }
  if (operation !== "upsert") throw Error("Invalid operator operation");
  const review = input;
  const identity = reviewIdentity(kind, review);
  if (!identity || identity.ownerId !== ownerId || identity.start > now() || identity.end <= now()) {
    throw Error("Invalid, stale or wrong-destination evidence");
  }
  let candidate, current;
  if (kind === "offer") {
    const rows = (await currentCatalog(fetchImpl, now())).filter(c => c?.id === review.couponId);
    if (rows.length !== 1) throw Error("Exact offer no longer present");
    current = rows[0];
    candidate = buildVkCandidate(current, review, ownerId, now());
    if (!candidate || !await siteCardOk(fetchImpl, current, now()) || !buildVkCandidate(current, review, ownerId, now())) {
      throw Error("Exact reviewed offer or site card invalid");
    }
  } else {
    candidate = selectVkInformation([review], ownerId, now())[0];
    if (!candidate || !await infoPageOk(fetchImpl, candidate, now()) || !selectVkInformation([review], ownerId, now()).length) {
      throw Error("Exact reviewed information invalid");
    }
  }
  if (!apply) return { status: "review-preview", sent: 0, kind, id: identity.id, fingerprint: review.fingerprint,
    text: candidate.text, validUntil: review.validUntil };
  // Explicit apply only persists reviewed evidence. This does not reserve a
  // delivery, turn on the scheduler or invoke VK, even with VK tokens present.
  const accepted = await upsertVkReview({ kind, review, env, fetchImpl, now: now() });
  return { status: accepted ? "review-stored" : "review-not-stored-conflict", sent: 0, kind, id: identity.id };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const rawArgs = process.argv.slice(2);
    const privatePreview = allowPrivateVkPreview(rawArgs,process.env);
    const args = rawArgs.filter(a=>a!=="--private-preview");
    const operation = args.find(a => a.startsWith("--operation="))?.slice(12);
    const kind = args.find(a => a.startsWith("--kind="))?.slice(7);
    const path = args.find(a => a.startsWith("--input="))?.slice(8);
    if (args.some(a => a !== "--apply" && !a.startsWith("--operation=") && !a.startsWith("--kind=") && !a.startsWith("--input=")) ||
        (path && process.env.VK_REVIEW_JSON)) throw Error("Invalid options");
    if(hostedVkOutput(process.env) && (path || args.includes("--apply") || !["inspect","list"].includes(operation)))throw Error("Hosted review workflow is read-only");
    const raw = path ? await readFile(path, "utf8") : process.env.VK_REVIEW_JSON || "{}";
    if (raw.length > 7000) throw Error("Operator input too large");
    const result = await runVkReviewOperator({ operation, kind, input: JSON.parse(raw), apply: args.includes("--apply") });
    console.log(JSON.stringify(privatePreview ? result : publicVkResult(result), null, 2));
    if (result.status.endsWith("-conflict")) process.exitCode = 1;
  } catch {
    // Do not echo raw inputs or transport errors. The evidence URL and legal
    // wording are manually reviewed; never put tokens, passwords or cookies in input.
    console.error("VK review operator stopped: configuration, evidence, current source or private queue invalid. No post attempted.");
    process.exitCode = 1;
  }
}
