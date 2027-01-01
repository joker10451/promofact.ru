/** Public-repository Actions output boundary. Never serialize a raw review,
 * campaign payload, code, terms, evidence URL, legal marker or pilot permit.
 * Local full preview is explicit and impossible in CI / hosted workflows.
 */
const STATUSES = new Set([
  "active-reviews", "unapproved-information-ideas", "unapproved-offer-facts", "revoke-preview",
  "review-revoked", "review-not-revoked-conflict", "review-preview", "review-stored", "review-not-stored-conflict",
  "disabled", "pilot-not-authorized", "selected-review-not-eligible", "no-reviewed-offers", "no-eligible-offers",
  "preview", "source-changed-after-reserve", "review-revoked-or-replaced-after-reserve", "expired-after-reserve",
  "no-delivery-slot", "review-queue-not-configured", "send-uncertain", "posted", "posted-ledger-unconfirmed",
]);
const INFO_IDS = new Set(["calculator-percent-vs-fixed", "guide-check-before-order"]);
const slug = v => typeof v === "string" && v.length <= 100 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v);
const hex = v => typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
const id = v => Number.isSafeInteger(v) && v > 0 || typeof v === "string" && (/^[1-9]\d{0,15}$/.test(v) && Number.isSafeInteger(Number(v)) || INFO_IDS.has(v));
const selector = v => { if (typeof v !== "string") return false; const [kind,key,digest,...rest] = v.split(":"); return rest.length===0 && hex(digest) && (kind==="offer" && /^[1-9]\d{0,15}$/.test(key) && Number.isSafeInteger(Number(key)) || kind==="information" && INFO_IDS.has(key)); };
const date = v => typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(v) && Number.isFinite(Date.parse(v));
const count = v => Number.isSafeInteger(v) && v >= 0;
export const hostedVkOutput = env => ["GITHUB_ACTIONS","CI","VK_PUBLIC_OUTPUT"].some(k=>env[k]!==undefined);
export function allowPrivateVkPreview(args,env) {
  const requested=args.includes("--private-preview");
  if(requested && hostedVkOutput(env))throw Error("Private preview forbidden in CI or hosted workflow");
  return requested;
}
function safeIdentity(v) {
  const r={}; if(!v||typeof v!=="object")return r;
  if(id(v.id))r.id=v.id;
  if(slug(v.slug))r.slug=v.slug;
  if(slug(v.store))r.store=v.store;
  if(hex(v.fingerprint))r.fingerprint=v.fingerprint;
  if(selector(v.reviewSelector))r.reviewSelector=v.reviewSelector;
  if(typeof v.slotAvailable==="boolean")r.slotAvailable=v.slotAvailable;
  if(["offer","information","own-site-information"].includes(v.kind))r.kind=v.kind;
  if(["editorial","advertisement","own-site-information"].includes(v.classification))r.classification=v.classification;
  if(date(v.reviewedAt))r.reviewedAt=v.reviewedAt;
  if(date(v.validUntil))r.validUntil=v.validUntil;
  return r;
}
export function publicVkResult(value) {
  if(!value||typeof value!=="object")return {status:"redacted",sent:0};
  const r={status:STATUSES.has(value.status)?value.status:"redacted",sent:count(value.sent)?value.sent:0,...safeIdentity(value)};
  for(const key of ["reviewed","matching","postId"])if(count(value[key]))r[key]=value[key];
  for(const key of ["manualReview","historyChecked","sourceCardVerified"])if(typeof value[key]==="boolean")r[key]=value[key];
  // Use only machine identifiers for facts and previews. Never recursively
  // stringify unknown fields or disclose even a reviewed rendered campaign.
  if(value.facts)r.facts=safeIdentity({slug:value.facts.slug});
  for(const k of ["previews","queue","ideas","items","unapprovedIdeas"])if(Array.isArray(value[k]))r[k]=value[k].map(safeIdentity);
  return r;
}