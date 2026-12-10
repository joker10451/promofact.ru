import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";

// Entirely synthetic data in a private temporary directory. Never use live credentials.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "promofact-live-catalog-test-"));
const keys = ["NODE_ENV", "VERCEL", "E2E_FIXTURES", "PERFLUENCE_WIDGET_URL",
  "PERFLUENCE_LIVE_SNAPSHOT_PATH", "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL",
  "TELEGRAM_POSTING_SECRET", "TELEGRAM_POSTING_SECRET_DEPLOYED", "CRON_SECRET"];
const oldEnv = Object.fromEntries(keys.map(k => [k, process.env[k]]));
const originalFetch = globalThis.fetch;
const originalNow = Date.now;
let calls = 0;
const token = "local-regression-only";
const marker = "2RanyFixture123";
function fixture(code, expires = "2026-12-31T23:59:59+03:00", erid = marker) {
  return JSON.stringify({ data: [{
    project: { id: 501234, name: "Synthetic fixture", category: "Другое" },
    groups: [{ promocodes: [{ id: 50123401, code, name: "Fixture discount",
      date: expires, ord_marker: erid, ord_custom_text: "Реклама. erid: " + erid }],
      landing: [{ link: "https://fixture.prfl.me/sites/local-test?erid=" + marker }] }],
  }] });
}
try {
  process.env.NODE_ENV = "production";
  delete process.env.VERCEL;
  delete process.env.E2E_FIXTURES;
  process.env.PERFLUENCE_WIDGET_URL = "https://widget.invalid/test";
  process.env.PERFLUENCE_LIVE_SNAPSHOT_PATH = path.join(dir, "snapshot.json");
  process.env.NEXT_PUBLIC_SUPABASE_URL = "";
  process.env.SUPABASE_URL = "";
  process.env.TELEGRAM_POSTING_SECRET = token;
  delete process.env.TELEGRAM_POSTING_SECRET_DEPLOYED;
  delete process.env.CRON_SECRET;
  Date.now = () => Date.parse("2026-11-30T15:00:00+03:00");
  const { normalizeWidgetPayload, saveLiveWidgetSnapshot, readLiveWidgetSnapshot } =
    await import("../src/lib/perfluenceLiveSnapshot.ts");
  const { POST } = await import("../src/app/api/perfluence-live/refresh/route.ts");
  const { getCoupons } = await import("../src/lib/perfluence.ts");
  let body = fixture("SYNTHETIC_LIVE_A");
  let responseStatus = 200;
  globalThis.fetch = async (url) => {
    assert.equal(String(url), "https://widget.invalid/test", "Rendering must not contact external services");
    calls++;
    return new Response(body, { status: responseStatus });
  };
  const request = (authorized = true) => new NextRequest("https://promofact.invalid/api/perfluence-live/refresh", {
    method: "POST", headers: authorized ? { Authorization: "Bearer " + token } : {},
  });
  assert.equal((await POST(request(false))).status, 401);
  assert.equal(calls, 0);
  assert.throws(() => normalizeWidgetPayload('{"data":[]}'));
  assert.throws(() => normalizeWidgetPayload("bad JSON"));
  const first = await POST(request());
  assert.equal(first.status, 200);
  assert.equal((await first.json()).changed, true);
  assert.ok(readLiveWidgetSnapshot());
  assert.ok((await getCoupons()).some(c => c.promocode.code === "SYNTHETIC_LIVE_A"));
  assert.equal(calls, 1, "The public catalog reads the durable snapshot, never the network");
  const unchanged = await POST(request());
  assert.equal(unchanged.status, 200);
  const same = await unchanged.json();
  assert.equal(same.changed, false);
  assert.equal(same.revalidated, false);
  body = fixture("SYNTHETIC_LIVE_B");
  const updated = await POST(request());
  assert.equal(updated.status, 200);
  assert.equal((await updated.json()).changed, true);
  const current = await getCoupons();
  assert.ok(current.some(c => c.promocode.code === "SYNTHETIC_LIVE_B"));
  assert.ok(!current.some(c => c.promocode.code === "SYNTHETIC_LIVE_A"));
  assert.ok(current.some(c => c.store.slug === "davines" && c.promocode.code === "ДАВИНЕС130"),
    "VPS live widget snapshot must preserve verified external catalog brands like Davines");
  assert.ok(current.some(c => c.store.slug === "hollyshop" && c.store.id >= 7_000_000),
    "VPS live widget snapshot must preserve verified external catalog brands like hollyshop");
  const digest = readLiveWidgetSnapshot().digest;
  for (const invalid of ['{"data":[]}', fixture("SYNTHETIC_BAD", undefined, "wrong-marker"), fixture("SYNTHETIC_EXPIRED", "2026-11-01")]) {
    body = invalid;
    assert.equal((await POST(request())).status, 503);
    assert.equal(readLiveWidgetSnapshot().digest, digest, "Bad refresh must preserve last good snapshot");
  }
  responseStatus = 503;
  assert.equal((await POST(request())).status, 503);
  assert.equal(readLiveWidgetSnapshot().digest, digest);
  const other = path.join(dir, "shrink.json");
  saveLiveWidgetSnapshot(fixture("SYNTHETIC_A"), 20, other);
  assert.throws(() => saveLiveWidgetSnapshot(fixture("SYNTHETIC_B"), 3, other), /SUSPICIOUS_WIDGET_SHRINK/);
  assert.equal(readLiveWidgetSnapshot(other).validatedCount, 20);
  assert.equal(fs.readdirSync(dir).some(f => f.endsWith(".tmp")), false);

  // Live website widget codes must automatically supersede stale manual Perfluence entries
  // sharing the same (store, prfl.me host), e.g. letu.prfl.me.
  const prevCalls = calls;
  const letualErid = "2RanyLiveLetu1";
  body = JSON.stringify({ data: [{
    project: { id: 266, name: "ЛЭТУАЛЬ", category: "Косметика и парфюмерия" },
    groups: [{
      promocodes: [{ id: 266999, code: "LIVE_LETUAL_ROTATED", name: "Скидка до 40%",
        date: "2026-12-31T23:59:59+03:00", ord_marker: letualErid,
        ord_custom_text: "Реклама. ООО «Алькор и Ко». erid: " + letualErid }],
      landing: [{ link: "https://letu.prfl.me/sites/live-rotated?erid=" + letualErid }],
    }],
  }] });
  responseStatus = 200;
  const letualRes = await POST(request());
  assert.equal(letualRes.status, 200);
  assert.equal(calls, prevCalls + 1);
  const letualCatalog = await getCoupons();
  assert.ok(letualCatalog.some(c => c.store.slug === "letual" && c.promocode.code === "LIVE_LETUAL_ROTATED"),
    "Live widget code for letual must publish immediately");
  assert.ok(!letualCatalog.some(c => c.store.slug === "letual" && c.promocode.code === "ZF121A16WYM"),
    "Stale manual Perfluence code ZF121A16WYM on letu.prfl.me must be superseded by live widget");
} finally {
  Date.now = originalNow;
  globalThis.fetch = originalFetch;
  for (const k of keys) {
    if (oldEnv[k] === undefined) delete process.env[k]; else process.env[k] = oldEnv[k];
  }
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log("Live catalog: authorization, atomic refresh, replacement, no render network I/O and failure fallback PASS");
