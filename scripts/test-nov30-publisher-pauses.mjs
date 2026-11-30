import assert from "node:assert/strict";
import fs from "node:fs";
import { isPausedPublisherProject, isPausedPublisherStore, withoutPausedPublisherOffers } from "../src/lib/publisherPauses.ts";
import { isProjectAllowed, WEBSITE_ACCOUNT_ID, TELEGRAM_ACCOUNT_ID } from "../src/lib/perfluenceAutopilot.ts";
import { getActivePromoBanners, PAUSED_PROMO_BANNER_IDS } from "../src/lib/promoBanners.ts";

for (const projectId of [4676, 3791]) {
  assert.equal(isPausedPublisherProject(projectId), true);
  assert.equal(isProjectAllowed(projectId, "", WEBSITE_ACCOUNT_ID), false);
  assert.equal(isProjectAllowed(projectId, "", TELEGRAM_ACCOUNT_ID), false);
  assert.equal(withoutPausedPublisherOffers([{ store: { id: projectId, slug: "renamed-project" } }]).length, 0,
    "A renamed or renewed placement must not override the project pause");
}
assert.equal(isPausedPublisherProject(3077), false, "Renewed Netprint remains enabled");
assert.equal(isPausedPublisherStore("ulybatl-oplata-ulybkoy"), true);
assert.equal(isPausedPublisherStore("gazprombank-nakopitelnyy-schet"), true);
assert.equal(isPausedPublisherStore("debetovaya-sberkarta"), false, "Do not pause unrelated Sber campaigns");
assert.equal(PAUSED_PROMO_BANNER_IDS.has("sber-ulybatl-185-2026"), true);
assert.equal(getActivePromoBanners({ now: Date.parse("2026-11-20T12:00:00+03:00") }).some((banner) => banner.id === "sber-ulybatl-185-2026"), false,
  "The pause overrides old banner dates, not merely expiry");
const page = fs.readFileSync("src/app/akcii/ulybatl-sber-185/page.tsx", "utf8");
assert.match(page, /PAUSED_PROMO_BANNER_IDS\.has\(campaign\.id\)/);
assert.match(page, /30 ноября 2026 года/);
console.log("Nov30 publisher pauses: IDs, renamed placements, autopilot accounts, teaser and campaign CTA gate PASS");
