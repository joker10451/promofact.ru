/**
 * Offline audit of the actual merged, publishable bundled catalog.
 * No external services, clicks or writes. Existing findings are reported;
 * --strict returns nonzero for definite errors after the inventory is reviewed.
 */
process.env.NODE_ENV = "production";
process.env.VERCEL = "1";
delete process.env.E2E_FIXTURES;
for (const key of ["PERFLUENCE_WIDGET_URL", "PERFLUENCE_RESULTS_URL",
  "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL"]) process.env[key] = "";
globalThis.fetch = async () => { throw new Error("Offline catalog audit forbids network requests"); };

const { getCoupons } = await import("../src/lib/perfluence.ts");
const { auditCatalog } = await import("../src/lib/catalogQualityAudit.ts");
const now = Date.now();
const coupons = await getCoupons();
if (!coupons.length) throw new Error("Audit cannot validate an empty published catalog");
const findings = auditCatalog(coupons, now);
const byKind = {};
for (const row of findings) byKind[row.kind] = (byKind[row.kind] || 0) + 1;
const errors = findings.filter(f => f.severity === "error").length;
console.log("CATALOG QUALITY AUDIT " + JSON.stringify({
  checkedAt: new Date(now).toISOString(),
  source: "bundled + approved manual offers, offline",
  coupons: coupons.length, stores: new Set(coupons.map(c => c.store.slug)).size,
  errors, review: findings.length - errors, byKind, findings,
}, null, 2));
if (process.argv.includes("--strict") && errors) process.exitCode = 1;
