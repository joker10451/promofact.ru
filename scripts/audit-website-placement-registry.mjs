/**
 * Phase-1 diagnostic only. Reads an already captured /api/catalog JSON
 * snapshot or a local internal catalogue array; optionally a private
 * verified registry JSON event array. Does not access network, credentials,
 * reports, databases, Telegram, Git or the running site. Does not write.
 */
import fs from "node:fs";
import {
  resolveWebsitePlacementRegistry,
  planWebsitePlacementShadow,
  buildPlacementChannelMatrix,
} from "../src/lib/perfluenceWebsitePlacementRegistry.ts";

const includePublicRows = process.argv.includes("--public-rows");
const args = process.argv.slice(2).filter(arg => arg !== "--public-rows");
if (args.length < 1 || args.length > 4) {
  console.error("Usage: node --loader ./scripts/ts-loader.mjs scripts/audit-website-placement-registry.mjs <captured-catalog.json> [reviewed-private-ledger.json|-] [observation-ISO] [private-channel-evidence.json|-] [--public-rows]");
  process.exitCode = 2;
} else {
  try {
    const input = JSON.parse(fs.readFileSync(args[0], "utf8"));
    const catalog = Array.isArray(input) ? input : input?.coupons;
    const ledger = args[1] && args[1] !== "-"
      ? JSON.parse(fs.readFileSync(args[1], "utf8")) : [];
    const now = args[2] ? Date.parse(args[2]) : Date.now();
    const evidence = args[3] && args[3] !== "-" ? JSON.parse(fs.readFileSync(args[3], "utf8")) : [];
    if (!Array.isArray(catalog) || !Array.isArray(ledger) || !Array.isArray(evidence) || !Number.isFinite(now)) {
      throw new Error("Expected catalogue array, ledger array and finite observation time");
    }
    const resolved = resolveWebsitePlacementRegistry(ledger, now);
    const shadow = planWebsitePlacementShadow(catalog, resolved);
    const matrix = buildPlacementChannelMatrix(catalog, resolved, evidence, now);
    const counts = {}, reasonCounts = {}, byStore = {}, attributionCounts = {};
    for (const row of matrix) {
      attributionCounts[row.attributionStatus] = (attributionCounts[row.attributionStatus] ?? 0) + 1;
    }
    for (const row of shadow.findings) {
      counts[row.action] = (counts[row.action] ?? 0) + 1;
      reasonCounts[row.reason] = (reasonCounts[row.reason] ?? 0) + 1;
      if (row.action === "quarantine" || row.action === "replace-with-verified-site" || row.action === "review-safe-cutoff") {
        const bucket = byStore[row.slug] ??= {};
        bucket[row.reason] = (bucket[row.reason] ?? 0) + 1;
      }
    }
    // Never print private report IDs, links, ERIDs, sources, or codes. The
    // summary can be shared internally. Detailed evidence stays in the ledger.
    console.log(JSON.stringify({
      diagnosticOnly: true, snapshotRows: catalog.length,
      observedAt: new Date(now).toISOString(),
      ledgerEvents: ledger.length,
      verifiedSiteIdentities: resolved.resolutions.filter(r => r.state === "verified").length,
      quarantinedSiteIdentities: resolved.resolutions.filter(r => r.state === "quarantined").length,
      ignoredNonWebsiteEvents: resolved.ignoredNonWebsiteEvents,
      invalidUnkeyedEvents: resolved.invalidUnkeyedEvents,
      missingVerifiedSiteIdentities: shadow.missingVerifiedKeys.length,
      counts, reasonCounts, attributionCounts,
      // Opt-in detail is restricted to public snapshot row IDs and codes,
      // never private report IDs, URLs, ERIDs, or observations.
      ...(includePublicRows ? { publicRowsToReview: matrix.filter(row =>
        row.renderedAffiliate === "telegram" || row.renderedAffiliate === "mixed" ||
        row.attributionStatus === "telegram-only-code-confirmed") } : {}),
      byStore: Object.fromEntries(Object.entries(byStore).sort(([a],[b]) => a.localeCompare(b))),
      note: "No changes made. Legacy site-shaped URLs without reviewed evidence intentionally remain a separate review bucket; this is not a deletion plan.",
    }, null, 2));
  } catch {
    // No raw exception or path that could disclose private ledger contents.
    console.error("Placement audit could not read or validate the local inputs.");
    process.exitCode = 1;
  }
}
