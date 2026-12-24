/**
 * Phase 1: pure, read-only shadow policy. Nothing here changes the catalogue,
 * posts, reports, or raw Perfluence imports. A verified account observation
 * comes from Perfluence's publisher cabinet, not an affiliate URL or widget.
 */
export const WEBSITE_ACCOUNT_ID = "3074542";
export const TELEGRAM_ACCOUNT_ID = "3066585";
export const REVIEW_FRESHNESS_MS = 24 * 60 * 60 * 1000;

type Channel = "website" | "telegram";
type AccountStatus = "approved" | "not-approved" | "denied" | "prohibited" | "unknown";
type PolicyStatus = "allowed" | "prohibited" | "unknown";

export interface AccountObservation {
  projectId: number;
  accountId: string;
  channel: Channel;
  status: AccountStatus;
  policy: PolicyStatus;
  observedAt: string;
}

export type PublicationRoute = "SITE_FIRST" | "TG_ONLY" | "DEFER" | "BLOCKED";
export interface PublicationDecision {
  route: PublicationRoute;
  reason: string;
  /** A report is due only after the actual publication has independently been verified. */
  reportChannelAfterVerifiedPublish: Channel | null;
}

function validProject(id: unknown): id is number {
  return typeof id === "number" && Number.isSafeInteger(id) && id > 0;
}
export function normalizePlacementCode(code: unknown): string {
  return typeof code === "string" ? code.trim().toUpperCase() : "";
}

export function websiteRegistryKey(projectId: unknown, code: unknown): string | null {
  const normalized = normalizePlacementCode(code);
  if (!validProject(projectId) || !normalized) return null;
  return JSON.stringify(["perfluence", projectId, WEBSITE_ACCOUNT_ID, normalized]);
}

/** Strict timezone-explicit timestamp, without JS's silent date rollovers. */
function instant(value: unknown): number {
  if (typeof value !== "string") return NaN;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!m) return NaN;
  const [,y,mo,d,h,mi,s, ,zone] = m;
  const yy = Number(y), mm = Number(mo), dd = Number(d);
  if (yy < 1000 || mm < 1 || mm > 12 || dd < 1 ||
      dd > new Date(Date.UTC(yy, mm, 0)).getUTCDate() ||
      Number(h) > 23 || Number(mi) > 59 || Number(s || 0) > 59 ||
      (zone !== "Z" && (Number(zone.slice(1,3)) > 23 || Number(zone.slice(4,6)) > 59))) return NaN;
  return Date.parse(value);
}

function deadline(value: unknown, dateOnly: "day-end" | "day-start"): number {
  if (typeof value !== "string") return NaN;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return instant(value + (dateOnly === "day-end" ? "T23:59:59.999+03:00" : "T00:00:00+03:00"));
  }
  return instant(value);
}
function fresh(observedAt: unknown, now: number): boolean {
  const observed = instant(observedAt);
  return Number.isFinite(now) && Number.isFinite(observed) && observed <= now &&
    now - observed <= REVIEW_FRESHNESS_MS;
}
function trustedAccount(
  obs: AccountObservation | undefined, projectId: number, channel: Channel, now: number,
): AccountObservation | undefined {
  const accountId = channel === "website" ? WEBSITE_ACCOUNT_ID : TELEGRAM_ACCOUNT_ID;
  if (!obs || obs.projectId !== projectId || obs.accountId !== accountId ||
      obs.channel !== channel || !fresh(obs.observedAt, now)) return undefined;
  return obs;
}

/** One channel, no fallback on missing/stale/unknown site evidence. */
export function resolvePublicationRoute(input: {
  projectId: number;
  website?: AccountObservation;
  telegram?: AccountObservation;
  globalPolicy: PolicyStatus;
}, now = Date.now()): PublicationDecision {
  const result = (route: PublicationRoute, reason: string, channel: Channel | null = null) =>
    ({ route, reason, reportChannelAfterVerifiedPublish: channel });
  if (!validProject(input.projectId) || !Number.isFinite(now)) return result("DEFER", "invalid-evidence");
  if (input.globalPolicy === "prohibited") return result("BLOCKED", "global-publisher-prohibition");
  if (input.globalPolicy !== "allowed") return result("DEFER", "global-policy-unknown");
  const site = trustedAccount(input.website, input.projectId, "website", now);
  const tg = trustedAccount(input.telegram, input.projectId, "telegram", now);
  if (!site || !["approved", "not-approved", "denied", "prohibited"].includes(site.status)) {
    return result("DEFER", "site-account-unknown");
  }
  if (site.status === "approved" && site.policy === "allowed") {
    return result("SITE_FIRST", "verified-site-available", "website");
  }
  // Approval alone does not supersede a restriction. An unknown site policy
  // is not proof of unavailability, so Telegram cannot be selected.
  if (site.status === "approved" && site.policy !== "prohibited") {
    return result("DEFER", "site-policy-unknown");
  }
  const prohibited = site.status === "prohibited" || site.policy === "prohibited";
  const reason = prohibited ? "explicit-site-prohibition" : "site-account-unavailable";
  if (!tg || tg.status === "unknown" || tg.policy === "unknown") {
    return result("DEFER", reason + ":telegram-unknown");
  }
  if (tg.status === "approved" && tg.policy === "allowed") {
    return result("TG_ONLY", reason, "telegram");
  }
  return result("BLOCKED", reason + ":telegram-unavailable");
}

export interface PublicGenericCodeEvidence {
  projectId: number;
  code: string;
  merchantDomain: string;
  officialSourceUrl: string;
  destinationUrl: string;
  observedAt: string;
  expiresAt: string;
  rights: "explicit-independent-publication-allowed" | "unknown" | "prohibited";
  genericNonAffiliate: boolean;
  personalOrAffiliate: boolean;
}
function safeHttps(raw: unknown): URL | null {
  try {
    if (typeof raw !== "string" || raw !== raw.trim()) return null;
    const url = new URL(raw);
    return url.protocol === "https:" && !url.username && !url.password && !url.port ? url : null;
  } catch { return null; }
}
function officialHost(url: URL, merchant: string): boolean {
  return /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(merchant) && url.hostname === merchant;
}
/**
 * Separate non-affiliate editorial review, never a fallback for an expressly
 * prohibited site or a personal/ad placement. No ERID, no partner link.
 * This only returns a shadow eligibility decision, not a coupon.
 */
export function evaluateIndependentPublicCode(input: {
  projectId: number;
  website?: AccountObservation;
  globalPolicy: PolicyStatus;
  evidence?: PublicGenericCodeEvidence;
}, now = Date.now()): { eligible: boolean; reason: string } {
  const deny = (reason: string) => ({ eligible: false, reason });
  if (input.globalPolicy !== "allowed") return deny("publisher-policy-not-allowed");
  const site = trustedAccount(input.website, input.projectId, "website", now);
  if (!site || !["approved", "not-approved", "denied", "prohibited"].includes(site.status) ||
      !["allowed", "prohibited"].includes(site.policy)) return deny("site-policy-unknown");
  if (site.status === "prohibited" || site.policy === "prohibited") return deny("explicit-site-prohibition");
  const ev = input.evidence;
  if (!ev || ev.projectId !== input.projectId || !normalizePlacementCode(ev.code) ||
      !fresh(ev.observedAt, now) || ev.rights !== "explicit-independent-publication-allowed" ||
      ev.genericNonAffiliate !== true || ev.personalOrAffiliate !== false ||
      !(deadline(ev.expiresAt, "day-end") >= now)) return deny("independent-public-code-not-proven");
  const source = safeHttps(ev.officialSourceUrl), destination = safeHttps(ev.destinationUrl);
  const domain = typeof ev.merchantDomain === "string" ? ev.merchantDomain.toLowerCase() : "";
  if (!source || !destination || !officialHost(source, domain) || !officialHost(destination, domain) ||
      source.search || source.hash || destination.search || destination.hash || destination.pathname !== "/" ||
      /(^|\.)prfl\.me$/.test(source.hostname) || /(^|\.)prfl\.me$/.test(destination.hostname)) {
    return deny("not-untracked-official-merchant-source");
  }
  return { eligible: true, reason: "independent-public-generic-code-review" };
}

export interface VerifiedWebsiteOffer {
  affiliateUrl: string;
  erid: string;
  ordText: string;
  bonusName: string;
  terms: string;
  audience: "first" | "repeat" | "universal" | "specific";
  minimumOrderRub: number | null;
  maximumDiscountRub: number | null;
  region: string;
  couponExpiresAt: string;
  trackingUntil: string;
  trackingMode: "link-and-code" | "code" | "link";
  ordRemoveAt: string;
}
export interface WebsitePlacementEvent {
  network: "perfluence";
  projectId: number;
  accountId: string;
  channel: Channel;
  code: string; // exact display spelling; only the identity is normalized
  storeSlug: string;
  postId: string;
  sourceReportUrl: string;
  reviewState: "confirmed" | "ambiguous";
  publishedAt: string; // original report publication time even for later revocation
  observedAt: string; // timestamp of verified cabinet read
  status: "published" | "revoked" | "removed" | "pending" | "rejected" | "expired";
  account: AccountObservation;
  offer?: VerifiedWebsiteOffer;
}
export interface RegistryResolution {
  key: string;
  projectId: number;
  normalizedCode: string;
  state: "verified" | "quarantined";
  reason: string;
  latest?: WebsitePlacementEvent;
  /** Exclusive safe validity cutoff. The authoritative record retains actual coupon expiry. */
  safeUntilExclusive?: number;
}
export interface RegistryResult {
  resolutions: RegistryResolution[];
  ignoredNonWebsiteEvents: number;
  invalidUnkeyedEvents: number;
}
function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(stableStringify).join(",") + "]";
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return "{" + Object.keys(obj).sort().map(k => JSON.stringify(k) + ":" + stableStringify(obj[k])).join(",") + "}";
  }
  return JSON.stringify(value) ?? "undefined";
}

type PlacementChannel = "website" | "telegram" | "unknown" | "external";
export function classifyPlacementUrl(value: unknown): PlacementChannel {
  const url = safeHttps(value);
  if (!url) return "unknown";
  if (!(url.hostname === "prfl.me" || url.hostname.endsWith(".prfl.me"))) return "external";
  try {
    // Reject malformed/ambiguous path, e.g. encoded slash inside a segment.
    if (url.hash || typeof value !== "string" ||
        !/^https:\/\/[^/?#]+\/(?:sites|smart_zakupka)\/[a-z0-9_-]+(?:\?[^#]*)?$/i.test(value)) return "unknown";
    const parts = url.pathname.split("/");
    if (parts.length !== 3 || parts[0] !== "" || !/^[a-z0-9_-]+$/i.test(parts[2])) return "unknown";
    if (parts[1] === "sites") return "website";
    if (parts[1] === "smart_zakupka") return "telegram";
    return "unknown";
  } catch { return "unknown"; }
}
function exactUrlMarker(link: unknown, marker: unknown): boolean {
  const url = safeHttps(link);
  return !!(url && typeof marker === "string" && /^[a-z0-9]{8,40}$/i.test(marker) &&
    url.searchParams.getAll("erid").length === 1 && url.searchParams.get("erid") === marker);
}
function exactMarker(link: unknown, marker: unknown, disclosure: unknown): boolean {
  if (!exactUrlMarker(link, marker) || typeof disclosure !== "string" || !/реклама/iu.test(disclosure)) return false;
  const declared = [...disclosure.matchAll(/\berid\s*[:=]\s*([a-z0-9]{8,40})\b/gi)];
  return (disclosure.match(/\berid\b/gi) || []).length === 1 &&
    declared.length === 1 && declared[0][1] === marker;
}
function validReportReference(value: unknown, postId: string, projectId: number): boolean {
  const source = safeHttps(value);
  return !!(source && /^\d+$/.test(postId) && source.hostname === "dash.perfluence.net" &&
    source.pathname === "/posts/update/" + postId && !source.hash &&
    [...source.searchParams.keys()].every(k => k === "project_id") &&
    (!source.searchParams.has("project_id") ||
      (source.searchParams.getAll("project_id").length === 1 && source.searchParams.get("project_id") === String(projectId))));
}
function finiteNonnegativeOrNull(value: unknown): boolean {
  return value === null || (typeof value === "number" && Number.isFinite(value) && value >= 0);
}
function validEventTimes(event: WebsitePlacementEvent, now: number): boolean {
  const pub = instant(event.publishedAt), obs = instant(event.observedAt);
  return Number.isFinite(pub) && Number.isFinite(obs) && pub <= obs && obs <= now &&
    typeof event.postId === "string" && /^\d+$/.test(event.postId);
}
function exactOfferWindow(event: WebsitePlacementEvent, now: number): { reason?: string; safeUntilExclusive?: number } {
  if (!fresh(event.observedAt, now)) return { reason: "stale-site-report-observation" };
  if (event.status !== "published") return { reason: "latest-site-report-not-published" };
  const account = trustedAccount(event.account, event.projectId, "website", now);
  if (!account || account.status !== "approved" || account.policy !== "allowed") return { reason: "site-account-not-currently-approved" };
  if (typeof event.storeSlug !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(event.storeSlug) || typeof event.code !== "string" || !event.code.trim()) return { reason: "invalid-identity" };
  if (!validReportReference(event.sourceReportUrl, event.postId, event.projectId)) {
    return { reason: "unverified-site-report-reference" };
  }
  if (event.reviewState !== "confirmed") return { reason: "ambiguous-site-report-terms" };
  const offer = event.offer;
  if (!offer || classifyPlacementUrl(offer.affiliateUrl) !== "website" ||
      !exactMarker(offer.affiliateUrl, offer.erid, offer.ordText)) return { reason: "site-url-erid-mismatch" };
  if (typeof offer.bonusName !== "string" || !offer.bonusName.trim() ||
      typeof offer.terms !== "string" || !offer.terms.trim() ||
      !["first", "repeat", "universal", "specific"].includes(offer.audience) ||
      typeof offer.region !== "string" || !offer.region.trim() ||
      !["link-and-code", "code", "link"].includes(offer.trackingMode) ||
      !finiteNonnegativeOrNull(offer.minimumOrderRub) ||
      !finiteNonnegativeOrNull(offer.maximumDiscountRub)) return { reason: "unverified-offer-terms" };
  const expires = deadline(offer.couponExpiresAt, "day-end");
  // Unknown time of day for tracking/removal dates is treated as start of
  // Moscow day. An explicit offset timestamp is needed to claim extra hours.
  const tracking = deadline(offer.trackingUntil, "day-start");
  const removal = deadline(offer.ordRemoveAt, "day-start");
  if (![expires, tracking, removal].every(Number.isFinite)) return { reason: "invalid-or-unverified-deadline" };
  if (now > expires) return { reason: "coupon-expired" };
  if (now >= tracking) return { reason: "tracking-ended" };
  if (now >= removal) return { reason: "ord-removal-due" };
  if (Math.min(expires, tracking, removal) < instant(event.publishedAt)) return { reason: "deadline-before-publication" };
  return { safeUntilExclusive: Math.min(expires + 1, tracking, removal,
    instant(event.observedAt) + REVIEW_FRESHNESS_MS + 1,
    instant(account.observedAt) + REVIEW_FRESHNESS_MS + 1) };
}

/**
 * Each post has immutable original publishedAt and append-only observations.
 * Select newest SITE report by publication time, then latest observation of
 * that exact post. A revoked, stale, expired or contradictory newest report is
 * a tombstone: never resurrect a prior site or Telegram row. Same-time
 * contradictions quarantine instead of choosing input-order or lexical wins.
 */
export function resolveWebsitePlacementRegistry(
  events: readonly unknown[], now = Date.now(),
): RegistryResult {
  const byKey = new Map<string, WebsitePlacementEvent[]>();
  let ignoredNonWebsiteEvents = 0, invalidUnkeyedEvents = 0;
  for (const raw of events) {
    if (!raw || typeof raw !== "object") { invalidUnkeyedEvents++; continue; }
    const e = raw as WebsitePlacementEvent;
    if (e.network !== "perfluence" || e.channel !== "website" || e.accountId !== WEBSITE_ACCOUNT_ID) {
      ignoredNonWebsiteEvents++; continue;
    }
    const key = websiteRegistryKey(e.projectId, e.code);
    if (!key) { invalidUnkeyedEvents++; continue; }
    const group = byKey.get(key) || [];
    group.push(e);
    byKey.set(key, group);
  }
  const resolutions: RegistryResolution[] = [];
  for (const [key, group] of [...byKey.entries()].sort(([a],[b]) => a.localeCompare(b))) {
    const base = { key, projectId: group[0].projectId, normalizedCode: normalizePlacementCode(group[0].code) };
    const quarantine = (reason: string, latest?: WebsitePlacementEvent) =>
      resolutions.push({ ...base, state: "quarantined", reason, latest });
    if (!Number.isFinite(now) || group.some(e => !validEventTimes(e, now))) {
      quarantine("invalid-site-report-event"); continue;
    }
    const byPost = new Map<string, WebsitePlacementEvent[]>();
    for (const event of group) {
      const rows = byPost.get(event.postId) || [];
      rows.push(event); byPost.set(event.postId, rows);
    }
    if ([...byPost.values()].some(rows => new Set(rows.map(r => instant(r.publishedAt))).size > 1)) {
      quarantine("post-publication-time-conflict"); continue;
    }
    const latestPublication = Math.max(...group.map(e => instant(e.publishedAt)));
    const newest = group.filter(e => instant(e.publishedAt) === latestPublication);
    if (new Set(newest.map(e => e.postId)).size !== 1) {
      quarantine("ambiguous-latest-site-post"); continue;
    }
    const latestObservation = Math.max(...newest.map(e => instant(e.observedAt)));
    const latestRows = newest.filter(e => instant(e.observedAt) === latestObservation);
    if (new Set(latestRows.map(stableStringify)).size !== 1) {
      quarantine("conflicting-latest-site-observation"); continue;
    }
    const latest = latestRows[0];
    const window = exactOfferWindow(latest, now);
    if (window.reason) { quarantine(window.reason, latest); continue; }
    resolutions.push({ ...base, state: "verified", reason: "verified-site-report", latest,
      safeUntilExclusive: window.safeUntilExclusive });
  }
  return { resolutions, ignoredNonWebsiteEvents, invalidUnkeyedEvents };
}

interface CatalogRow {
  id?: number;
  store?: { id?: number; slug?: string };
  promocode?: { code?: string; group?: string | null; bonusName?: string; terms?: string | null; expires?: string | null;
    isFirstOrderOnly?: boolean; isUniversal?: boolean; minimumOrder?: {value?: number; currency?: string} | null; region?: string | null };
  affiliate?: { link?: string; landingLink?: string; ordMarker?: string; ordText?: string };
  extraLinks?: Array<{ link?: string }>;
}
export interface CodeChannelEvidence {
  projectId: number;
  code: string;
  observedAt: string;
  websiteAccount?: AccountObservation;
  telegramAccount?: AccountObservation;
  globalPolicy: PolicyStatus;
  /** A bare claimant flag is not accepted: require scoped, current cabinet search provenance. */
  websiteReportSearch?: {
    projectId: number;
    accountId: string;
    channel: "website";
    code: string;
    status: "no-current-site-report";
    scope: "all-current-reports";
    checkedAt: string;
    sourceProjectReportsUrl: string;
  };
  /** Partial evidence: report exists, but do not grant full eligibility until all offer/account fields are reviewed. */
  publishedSiteReport?: {
    accountId: string;
    channel: "website";
    status: "published";
    code: string;
    postId: string;
    sourceReportUrl: string;
    observedAt: string;
    reviewState: "terms-or-link-review-pending";
  };
  telegramReport?: {
    accountId: string;
    channel: "telegram";
    status: "published";
    postId: string;
    sourceReportUrl: string;
    observedAt: string;
    affiliateUrl: string;
    erid: string;
    ordText?: string; // if independently observed; not required for report-status classification
  };
  genericPublicCode?: PublicGenericCodeEvidence;
}
export interface ChannelMatrixRow {
  rowId?: number;
  slug: string;
  code: string;
  renderedAffiliate: "none" | "website" | "telegram" | "mixed" | "unknown" | "external";
  websiteReport: "verified" | "quarantined" | "published-site-record-confirmed" | "confirmed-absent" | "unknown";
  telegramReport: "verified" | "unknown";
  projectRoute: PublicationRoute;
  genericNonAffiliateInfo: "verified-independent-review" | "not-proven";
  requiresSafeCutoff: boolean;
  attributionStatus: "verified-site" | "telegram-only-code-confirmed" | "telegram-link-status-unknown" |
    "site-report-unknown" | "quarantined-site" | "review-verified-site-replacement" |
    "published-site-record-terms-or-link-review-pending" | "external-or-unclassified";
}
export interface ShadowFinding {
  rowId?: number;
  slug: string;
  action: "unchanged-external" | "review-legacy-site" | "quarantine" | "verified-site" | "replace-with-verified-site" | "review-safe-cutoff";
  reason: string;
  key?: string;
  safeUntilExclusive?: number;
}
function inferPublicMarker(row: CatalogRow): string | undefined {
  // Public /api/catalog intentionally omits ordMarker. This is diagnostic only;
  // reconstruct its *visible* disclosure token for comparison, never approve
  // a registry event from such a public response.
  if (typeof row.affiliate?.ordMarker === "string") return row.affiliate.ordMarker;
  const matches = [...(row.affiliate?.ordText || "").matchAll(/\berid\s*[:=]\s*([a-z0-9]{8,40})\b/gi)];
  return matches.length === 1 ? matches[0][1] : undefined;
}
function isPerfluenceLike(row: CatalogRow, links: string[]): boolean {
  return row.promocode?.group === "perfluence" || links.some(link => {
    try { return /(^|\.)prfl\.me$/.test(new URL(link).hostname); }
    catch { return false; }
  });
}
function sameVerifiedPublicOffer(row: CatalogRow, event: WebsitePlacementEvent): boolean {
  const offer = event.offer!;
  const promo = row.promocode;
  const marker = inferPublicMarker(row);
  return row.store?.slug === event.storeSlug &&
    promo?.code === event.code &&
    row.affiliate?.link === offer.affiliateUrl &&
    (!row.affiliate?.landingLink || row.affiliate.landingLink === offer.affiliateUrl) &&
    marker === offer.erid && row.affiliate?.ordText === offer.ordText &&
    (row.extraLinks?.length || 0) === 0 &&
    promo?.bonusName === offer.bonusName && promo?.terms === offer.terms &&
    deadline(promo?.expires, "day-end") === deadline(offer.couponExpiresAt, "day-end") &&
    promo?.region === offer.region &&
    !!promo?.isFirstOrderOnly === (offer.audience === "first") &&
    !!promo?.isUniversal === (offer.audience === "universal") &&
    (offer.minimumOrderRub === null ? promo.minimumOrder == null :
      promo.minimumOrder?.value === offer.minimumOrderRub && promo.minimumOrder.currency === "RUB");
}

function rowRequiresSafeCutoff(row: CatalogRow, resolution: RegistryResolution): boolean {
  const publicExpiry = deadline(row.promocode?.expires, "day-end");
  return resolution.state === "verified" && Number.isFinite(resolution.safeUntilExclusive) &&
    (!Number.isFinite(publicExpiry) || publicExpiry + 1 > resolution.safeUntilExclusive!);
}

/** Compare a read-only public snapshot with the reviewed registry. NO writes. */
export function planWebsitePlacementShadow(
  catalog: readonly unknown[], registry: RegistryResult,
): { findings: ShadowFinding[]; missingVerifiedKeys: string[] } {
  const resolutions = new Map(registry.resolutions.map(r => [r.key, r]));
  const seen = new Set<string>();
  const verifiedSeen = new Set<string>();
  const findings: ShadowFinding[] = [];
  for (const raw of catalog) {
    const row = (raw && typeof raw === "object" ? raw : {}) as CatalogRow;
    const slug = typeof row.store?.slug === "string" ? row.store.slug : "(unknown)";
    const base = { rowId: row.id, slug };
    const links = [row.affiliate?.link, row.affiliate?.landingLink, ...(Array.isArray(row.extraLinks) ? row.extraLinks : []).map(x => x?.link)]
      .filter((x): x is string => typeof x === "string" && x.length > 0);
    if (!isPerfluenceLike(row, links)) {
      findings.push({ ...base, action: "unchanged-external", reason: "other-network-or-unclassified" }); continue;
    }
    const key = websiteRegistryKey(row.store?.id, row.promocode?.code);
    const resolution = key ? resolutions.get(key) : undefined;
    if (key) seen.add(key);
    const diagnostic = { ...base, key: key || undefined };
    if (resolution?.state === "quarantined") {
      findings.push({ ...diagnostic, action: "quarantine", reason: resolution.reason }); continue;
    }
    const channels = links.map(classifyPlacementUrl);
    const channelReason = channels.includes("telegram") ? "telegram-link-on-website" :
      channels.some(x => x !== "website") || !channels.length ? "unknown-or-mixed-placement-channel" : null;
    const marker = inferPublicMarker(row);
    const markerOkay = exactMarker(row.affiliate?.link, marker, row.affiliate?.ordText) &&
      (!row.affiliate?.landingLink || exactMarker(row.affiliate.landingLink, marker, row.affiliate.ordText));
    if (resolution?.state === "verified" && resolution.latest) {
      if (!channelReason && markerOkay && sameVerifiedPublicOffer(row, resolution.latest) &&
          !verifiedSeen.has(resolution.key)) {
        verifiedSeen.add(resolution.key);
        const needsCutoff = rowRequiresSafeCutoff(row, resolution);
        findings.push({ ...diagnostic, action: needsCutoff ? "review-safe-cutoff" : "verified-site",
          reason: needsCutoff ? "public-expiry-exceeds-verified-window" : "exact-site-identity-and-terms",
          safeUntilExclusive: resolution.safeUntilExclusive });
      } else {
        findings.push({ ...diagnostic, action: "replace-with-verified-site",
          reason: verifiedSeen.has(resolution.key) ? "duplicate-site-identity" :
            channelReason || (!markerOkay ? "url-erid-mismatch" : "site-record-differs") });
      }
      continue;
    }
    if (channelReason || !markerOkay || !key) {
      findings.push({ ...diagnostic, action: "quarantine",
        reason: channelReason || (!markerOkay ? "url-erid-mismatch" : "missing-registry-identity") });
    } else {
      findings.push({ ...diagnostic, action: "review-legacy-site", reason: "no-verified-site-report-in-registry" });
    }
  }
  return { findings, missingVerifiedKeys: registry.resolutions.filter(r => r.state === "verified" && !seen.has(r.key)).map(r => r.key) };
}

/** Private, read-only matrix of code evidence; public URL shape is never approval. */
export function buildPlacementChannelMatrix(
  catalog: readonly unknown[], registry: RegistryResult, channelEvidence: readonly unknown[] = [],
  now = Date.now(),
): ChannelMatrixRow[] {
  const resolved = new Map(registry.resolutions.map(r => [r.key, r]));
  const evidence = new Map<string, CodeChannelEvidence[]>();
  for (const raw of channelEvidence) {
    if (!raw || typeof raw !== "object") continue;
    const event = raw as CodeChannelEvidence;
    const key = websiteRegistryKey(event.projectId, event.code);
    if (!key || !fresh(event.observedAt, now)) continue;
    const rows = evidence.get(key) || [];
    rows.push(event); evidence.set(key, rows);
  }
  return catalog.map(raw => {
    const row = (raw && typeof raw === "object" ? raw : {}) as CatalogRow;
    const slug = typeof row.store?.slug === "string" ? row.store.slug : "(unknown)";
    const code = typeof row.promocode?.code === "string" ? row.promocode.code : "";
    const key = websiteRegistryKey(row.store?.id, code);
    const links = [row.affiliate?.link, row.affiliate?.landingLink,
      ...(Array.isArray(row.extraLinks) ? row.extraLinks : []).map(x => x?.link)]
      .filter((x): x is string => typeof x === "string" && x.length > 0);
    const channels = new Set(links.map(classifyPlacementUrl));
    const renderedAffiliate: ChannelMatrixRow["renderedAffiliate"] =
      channels.size === 0 ? "none" : channels.size > 1 ? "mixed" : [...channels][0];
    const site = key ? resolved.get(key) : undefined;
    const candidates = key ? evidence.get(key) || [] : [];
    const latestTime = candidates.length ? Math.max(...candidates.map(e => instant(e.observedAt))) : NaN;
    const latest = candidates.filter(e => instant(e.observedAt) === latestTime);
    // Equal-time conflict is unknown, never a proof of absence.
    const ev = latest.length && new Set(latest.map(stableStringify)).size === 1 ? latest[0] : undefined;
    const telegram = ev?.telegramReport;
    const telegramVerified = !!(telegram && telegram.accountId === TELEGRAM_ACCOUNT_ID &&
      telegram.channel === "telegram" && telegram.status === "published" &&
      typeof telegram.postId === "string" && validReportReference(telegram.sourceReportUrl, telegram.postId, ev!.projectId) &&
      fresh(telegram.observedAt, now) && classifyPlacementUrl(telegram.affiliateUrl) === "telegram" &&
      exactUrlMarker(telegram.affiliateUrl, telegram.erid) &&
      (telegram.ordText === undefined || exactMarker(telegram.affiliateUrl, telegram.erid, telegram.ordText)));
    const partial = ev?.publishedSiteReport;
    const partialVerified = !!(partial && partial.accountId === WEBSITE_ACCOUNT_ID && partial.channel === "website" &&
      partial.status === "published" && normalizePlacementCode(partial.code) === normalizePlacementCode(code) &&
      partial.reviewState === "terms-or-link-review-pending" && fresh(partial.observedAt, now) &&
      typeof partial.postId === "string" && validReportReference(partial.sourceReportUrl, partial.postId, ev!.projectId));
    const search = ev?.websiteReportSearch;
    const searchSource = safeHttps(search?.sourceProjectReportsUrl);
    const confirmedAbsent = !!(search && search.projectId === ev?.projectId &&
      search.accountId === WEBSITE_ACCOUNT_ID && search.channel === "website" &&
      normalizePlacementCode(search.code) === normalizePlacementCode(code) &&
      search.status === "no-current-site-report" && search.scope === "all-current-reports" &&
      fresh(search.checkedAt, now) && searchSource?.hostname === "dash.perfluence.net" &&
      searchSource.pathname === "/project/" + search.projectId + "/posts" && !searchSource.search && !searchSource.hash);
    const websiteReport: ChannelMatrixRow["websiteReport"] = site?.state ??
      (partialVerified && !confirmedAbsent ? "published-site-record-confirmed" :
        confirmedAbsent && !partialVerified ? "confirmed-absent" : "unknown");
    const projectRoute = ev && validProject(ev.projectId)
      ? resolvePublicationRoute({ projectId: ev.projectId, website: ev.websiteAccount,
        telegram: ev.telegramAccount, globalPolicy: ev.globalPolicy }, now).route : "DEFER";
    const genericNonAffiliateInfo =
      ev && normalizePlacementCode(ev.genericPublicCode?.code) === normalizePlacementCode(code) &&
      evaluateIndependentPublicCode({ projectId: ev.projectId, website: ev.websiteAccount,
        globalPolicy: ev.globalPolicy, evidence: ev.genericPublicCode }, now).eligible
        ? "verified-independent-review" : "not-proven";
    const requiresSafeCutoff = !!site && rowRequiresSafeCutoff(row, site);
    let attributionStatus: ChannelMatrixRow["attributionStatus"];
    if (!isPerfluenceLike(row, links)) attributionStatus = "external-or-unclassified";
    else if (site?.state === "quarantined") attributionStatus = "quarantined-site";
    else if (site?.state === "verified") attributionStatus =
      site.latest && !requiresSafeCutoff && sameVerifiedPublicOffer(row, site.latest) ? "verified-site" : "review-verified-site-replacement";
    else if (websiteReport === "published-site-record-confirmed") attributionStatus = "published-site-record-terms-or-link-review-pending";
    else if (websiteReport === "confirmed-absent" && telegramVerified) attributionStatus = "telegram-only-code-confirmed";
    else if (channels.has("telegram")) attributionStatus = "telegram-link-status-unknown";
    else attributionStatus = "site-report-unknown";
    return { rowId: row.id, slug, code, renderedAffiliate, websiteReport,
      telegramReport: telegramVerified ? "verified" : "unknown", projectRoute, genericNonAffiliateInfo, requiresSafeCutoff, attributionStatus };
  });
}
