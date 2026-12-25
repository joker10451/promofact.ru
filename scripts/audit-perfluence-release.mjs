/**
 * Offline, reproducible release gate for the bundled Perfluence feed.
 * This does not assert that a code works at checkout or that live Perfluence
 * and Supabase currently contain the same records.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { register } from "node:module";
import { pathToFileURL } from "node:url";

register("./scripts/ts-loader.mjs", pathToFileURL("./"));

const { parsePayload, getPerfluenceCoupons, isPerfluenceConfigured,
  isApprovedPublicCouponPlacement } = await import("../src/lib/perfluence.ts");
const { isPublicPerfluenceWidgetCoupon } =
  await import("../src/lib/perfluenceAffiliateSafety.ts");
const { withoutPausedPublisherOffers, isPausedWebsitePerfluenceOffer } =
  await import("../src/lib/publisherPauses.ts");
const { isApprovedOct16PublisherOffer } =
  await import("../src/lib/perfluenceOct16Offers.ts");
const { isApprovedOct18WebsitePlacement } =
  await import("../src/lib/perfluenceOct18Scheduled.ts");
const { isCouponActive } = await import("../src/lib/couponExpiry.ts");
const { carriesOverduePlacement, isExhaustedCode } = await import("../src/lib/overduePlacements.ts");

// Independently enumerate the only authenticated website-post additions to
// this public fallback snapshot (publisher account 3074542, review 24 Dec).
// Do NOT derive the expected rows from getReviewedDec24Attribution(): an
// unexpected synthetic identity must fail the full parity check below.
// Date-only tracking deadline uses the preceding day's last instant, not
// the end of the unspecified deadline day. SUNLIGHT expiry is exact.
const now = Date.now();
const reviewedGroups = [
  now < Date.parse("2026-12-24T21:31:23+03:00") ?
    [2417, "food-band", 17629172, "https://foodbandru.prfl.me/sites/77rpnv", "2Ranym4eiB6", "7743486432",
      [["DVJ352", "2027-01-21"], ["DVV6", "2027-01-10"], ["DVD351", "2027-01-21"], ["DVF351", "2027-01-21"],
        ["DVG350", "2027-01-21"], ["DVA351", "2027-01-21"], ["DVB351", "2027-01-21"], ["DVS350", "2027-01-21"]]] :
    [2417, "food-band", 17637023, "https://foodbandru.prfl.me/sites/tp4cml", "2RanyoJ292t", "7743486432",
      [["DVJ352", "2027-01-22"], ["DVV6", "2027-01-10"], ["DVD351", "2027-01-22"], ["DVF351", "2027-01-22"],
        ["DVG350", "2027-01-22"], ["DVA351", "2027-01-22"], ["DVB351", "2027-01-22"], ["DVS350", "2027-01-22"]]],
  [1100, "sunlight-ru", 17626751, "https://sunlight.prfl.me/sites/0r45r7", "2Ranyo7WVqE", "7731316845",
    [["pfnd82854", "2026-12-25"], ["pfdc53396", "2026-12-25"], ["pfd18869", "2026-12-25"], ["pfdn87833", "2026-12-25"]]],
  [1341, "vkusvill-dostavka", 17606769, "https://vksvl.prfl.me/sites/v1ru4d", "2Ranyo4Q812", "1217700253671",
    [["VSTCLCZ", "2027-01-16"], ["VSYGG5G", "2027-01-16"], ["VSDJR76", "2027-01-16"]]],
  [1341, "vkusvill-dostavka", 17536324, "https://vksvl.prfl.me/sites/2q5xu9", "2RanyoADg4k", "1217700253671",
    [["30V8RX3X", "2027-01-02"]]],
];
const reviewedExpected = reviewedGroups.flatMap(([project, slug, post, url, marker, organization, codes]) => codes.map(([code, date], idx) => {
  const link = url + "?erid=" + marker;
  return { id: post * 1000 + idx + 1, store: { id: project, slug },
    promocode: { code, expires: date + "T23:59:59.999+03:00" },
    affiliate: { link, landingLink: link, ordMarker: marker, ordText: "Реклама. " + organization + " erid: " + marker },
    organization };
}));
assert.equal(reviewedExpected.length, 16);
const reviewedStart = Date.parse("2026-12-24T00:00:00+03:00");

// Independent release expectation: these two placements are served only
// through their short-lived, page-specific grant. Keep other codes in the parity check.
function isDec19GrantOnly(c) {
  const code = c.promocode.code.trim().toUpperCase();
  return (c.store.id === 2548 && code === "19DFHNWOV2") ||
    (c.store.id === 1135 && code === "PF-PIKNIKI5-TDQ5NT");
}

const feed = JSON.parse(fs.readFileSync("src/data/perfluence-feed.json", "utf8"));
const parsed = parsePayload(JSON.stringify(feed));
const active = parsed.filter((c) => isCouponActive(c.promocode.expires, now));
const verified = active.filter(isPublicPerfluenceWidgetCoupon);
const blocked = verified.filter((c) => !isApprovedPublicCouponPlacement(c));
const selected = withoutPausedPublisherOffers(verified)
  .filter(isApprovedOct16PublisherOffer)
  .filter(isApprovedOct18WebsitePlacement)
  .filter(isApprovedPublicCouponPlacement)
  .filter((c) => !isDec19GrantOnly(c));

const publicSnapshot = await getPerfluenceCoupons();
assert(!publicSnapshot.some(c => c.store.id === 2417 && c.promocode.code.toUpperCase() === "DVL351" &&
  ["https://foodbandru.prfl.me/sites/77rpnv?erid=2Ranym4eiB6", "https://foodbandru.prfl.me/sites/tp4cml?erid=2RanyoJ292t"].includes(c.affiliate.link)),
  "Conflicting DVL351 minimum must stay out of public snapshot for both exact Food Band posts");
assert(!publicSnapshot.some(isDec19GrantOnly),
  "The two Dec 19 flash offers must stay out of the generic public snapshot");
assert(publicSnapshot.every((c) =>
  isCouponActive(c.promocode.expires, now) &&
  isPublicPerfluenceWidgetCoupon(c) &&
  isApprovedPublicCouponPlacement(c) &&
  c.affiliate.sourceLink === undefined),
  "Public fallback snapshot must contain only active approved offers, never audit-only URLs");

if (!isPerfluenceConfigured()) {
  // Without a live widget URL, the server uses this bundled feed. Check
  // the actual output, not only the gate's implementation.
  const identity = (c) => [c.store.slug, c.promocode.code, c.id, c.affiliate.link].join("|");
  const expectedActiveReviewed = withoutPausedPublisherOffers(reviewedExpected)
    .filter(c => now >= reviewedStart && isCouponActive(c.promocode.expires, now))
    .filter(c => !carriesOverduePlacement(c) && !isExhaustedCode(c) && !isPausedWebsitePerfluenceOffer(c));

  // Full equality, not a subset/exclusion of editorial rows. In addition
  // to the existing widget gates, every added identity must match the
  // audited link, marker, advertiser/organisation and exact deadline.
  assert.deepEqual(publicSnapshot.map(identity).sort(), [...selected, ...expectedActiveReviewed].map(identity).sort(),
    "Public fallback must equal approved bundled widget rows plus exact reviewed website posts");
  for (const expected of expectedActiveReviewed) {
    const matches = publicSnapshot.filter(c => identity(c) === identity(expected));
    assert.equal(matches.length, 1, expected.promocode.code);
    const c = matches[0];
    assert.equal(c.store.id, expected.store.id);
    assert.equal(c.promocode.expires, expected.promocode.expires);
    assert.equal(c.affiliate.ordMarker, expected.affiliate.ordMarker);
    assert.equal(c.affiliate.landingLink, expected.affiliate.link);
    assert.ok(c.affiliate.ordText.includes(expected.organization));
    assert.equal(c.affiliate.sourceLink, undefined);
  }
}

const stats = {
  generatedAt: new Date(now).toISOString(),
  feedProjectCount: feed.data?.length ?? 0,
  candidates: parsed.length,
  currentlyActive: active.length,
  passedAffiliateValidation: verified.length,
  excludedByPlacementRules: blocked.length,
  publishedSnapshot: publicSnapshot.length,
  verifiedButBlocked: blocked.map((c) => ({ store: c.store.slug, code: c.promocode.code })),
  note: "Archived bundled feed only. Not an independent live publisher or merchant-cart verification."
};
console.log("PERFLUENCE RELEASE GATE:\n" + JSON.stringify(stats, null, 2));
assert(publicSnapshot.every((c) => c.store.slug !== "winlab"),
  "WinLab must not appear even if a source updates its ORD marker");
console.log("PERFLUENCE RELEASE GATE PASS");
