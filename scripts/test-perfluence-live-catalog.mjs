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

  // A reviewed website placement can expire independently of the widget.
  // Use one unchanged synthetic widget extending into January to isolate the
  // December 31 00:59 MSK boundary of PRFLS-27NEA from raw widget changes.
  const { getCustomCoupons } = await import("../src/lib/customCoupons.ts");
  const { getReviewedDec24SitePlacements } = await import("../src/lib/perfluenceDec24SitePlacements.ts");
  const platiUntil = Date.parse(getReviewedDec24SitePlacements(Date.parse("2026-12-24T18:00:00+03:00"))
    .find(c => c.promocode.code === "PRFLS-27NEA").promocode.expires);
  assert.equal(platiUntil, Date.parse("2026-12-31T00:59:59+03:00"));
  body = fixture("SYNTHETIC_LIVE_UNCHANGED", "2027-01-10T23:59:59+03:00");
  Date.now = () => platiUntil;
  const before = await (await POST(request())).json();
  assert.equal(before.ok, true);
  assert.equal(before.revalidated, true);
  const beforeDigest = readLiveWidgetSnapshot().digest;
  const customBefore = JSON.stringify(getCustomCoupons(Date.now()).map(c => [c.id, c.promocode.expires]).sort());
  assert.ok((await getCoupons()).some(c => c.promocode.code === "PRFLS-27NEA"));
  assert.equal((await (await POST(request())).json()).revalidated, false);
  Date.now = () => platiUntil + 1;
  const customAfter = JSON.stringify(getCustomCoupons(Date.now()).map(c => [c.id, c.promocode.expires]).sort());
  assert.equal(customAfter, customBefore, "Neither raw payload nor custom offer set changed at this boundary");
  const after = await (await POST(request())).json();
  assert.equal(after.changed, false);
  assert.equal(readLiveWidgetSnapshot().digest, beforeDigest);
  assert.equal(after.revalidated, true, "Reviewed site offer expiry must invalidate once without the widget changing");
  const afterCatalog = await getCoupons();
  assert.ok(!afterCatalog.some(c => c.promocode.code === "PRFLS-27NEA"));
  assert.ok(afterCatalog.some(c => c.promocode.code === "PFPLPCGN"));
  assert.equal((await (await POST(request())).json()).revalidated, false, "No global churn on repeated refresh after cutoff");


  // Dec24 attribution is another catalog source independent of the raw
  // widget: the reviewed Sunlight placement expires while Food Band remains.
  const { getReviewedDec24Attribution } = await import("../src/lib/perfluenceDec24Attribution.ts");
  // An exact website post rotation is also a time-dependent source change;
  // it must invalidate the cache once with an identical unchanged widget.
  const foodSwitch = Date.parse("2026-12-24T21:31:23+03:00");
  Date.now = () => foodSwitch - 1;
  assert.equal((await (await POST(request())).json()).revalidated, true);
  const foodDigest = readLiveWidgetSnapshot().digest;
  const beforeFoodRotation = (await getCoupons()).filter(c => c.store.id === 2417 && c.promocode.code === "DVJ352");
  assert.equal(beforeFoodRotation.length, 1);
  assert.equal(beforeFoodRotation[0].affiliate.ordMarker, "2Ranym4eiB6");
  assert.equal((await (await POST(request())).json()).revalidated, false);
  Date.now = () => foodSwitch;
  const foodAfter = await (await POST(request())).json();
  assert.equal(foodAfter.changed, false);
  assert.equal(foodAfter.revalidated, true);
  assert.equal(readLiveWidgetSnapshot().digest, foodDigest);
  const afterFoodRotation = (await getCoupons()).filter(c => c.store.id === 2417 && c.promocode.code === "DVJ352");
  assert.equal(afterFoodRotation.length, 1);
  assert.equal(afterFoodRotation[0].affiliate.ordMarker, "2RanyoJ292t");
  assert.equal((await (await POST(request())).json()).revalidated, false);
  // Dec25 reviewed offers enter independently of identical widget input.
  const dec25Start = Date.parse("2026-12-25T14:01:00+03:00");
  Date.now = () => dec25Start - 1;
  await POST(request());
  assert.equal((await (await POST(request())).json()).revalidated, false);
  assert.ok(!(await getCoupons()).some(c => c.promocode.code === "PF-SHASHLYK2O-T64QZ"));
  const dec25Digest = readLiveWidgetSnapshot().digest;
  Date.now = () => dec25Start;
  const dec25Added = await (await POST(request())).json();
  assert.equal(dec25Added.changed, false);
  assert.equal(dec25Added.revalidated, true);
  assert.equal(readLiveWidgetSnapshot().digest, dec25Digest);
  assert.ok((await getCoupons()).some(c => c.promocode.code === "PF-SHASHLYK2O-T64QZ" && c.affiliate.ordMarker === "2RanymjP94g"));
  assert.ok((await getCoupons()).some(c => c.promocode.code === "25DFKI3VCN" && c.affiliate.ordMarker === "2RanynStnxL"));
  assert.equal((await (await POST(request())).json()).revalidated, false);
  const sunUntil = Date.parse(getReviewedDec24Attribution(Date.parse("2026-12-24T18:00:00+03:00"))
    .find(c => c.promocode.code === "pfnd82854").promocode.expires);
  assert.equal(sunUntil, Date.parse("2026-12-28T23:59:59.999+03:00"));
  const sunCodes = ["pfnd82854", "pfdc53396", "pfd18869", "pfdn87833"].sort();
  const sunPlacementCodes = (rows) => rows.filter(c => c.store.id === 1100 && c.affiliate.ordMarker === "2Ranyo7WVqE").map(c => c.promocode.code).sort();
  Date.now = () => Date.parse("2026-12-26T00:00:00+03:00");
  const previousCutoff = await (await POST(request())).json();
  assert.equal(previousCutoff.changed, false);
  assert.equal(readLiveWidgetSnapshot().digest, dec25Digest);
  const renewed = await getCoupons();
  assert.deepEqual(sunPlacementCodes(renewed), sunCodes, "No coupon loss at old cutoff");
  assert.ok(!renewed.some(c => ["PF-SHASHLYK2O-T64QZ","25DFKI3VCN"].includes(c.promocode.code)));
  assert.ok(renewed.some(c => c.promocode.code === "mxd162"));
  const dec26Review=Date.parse("2026-12-26T17:33:00+03:00");
  Date.now=()=>dec26Review-1; await POST(request());
  Date.now=()=>dec26Review; const newlyReviewed=await (await POST(request())).json();
  assert.equal(newlyReviewed.changed,false); assert.equal(newlyReviewed.revalidated,true);
  assert.equal((await (await POST(request())).json()).revalidated,false);
  Date.now = () => sunUntil;
  assert.equal((await (await POST(request())).json()).revalidated, true);
  const sunDigest = readLiveWidgetSnapshot().digest;
  const sunCustomBefore = JSON.stringify(getCustomCoupons(Date.now()).map(c => [c.id, c.promocode.expires]).sort());
  const sunBefore = await getCoupons();
  assert.deepEqual(sunPlacementCodes(sunBefore), [...sunCodes,"pfnd92428","pfdc64274","pfd46400","pfdn53615"].sort(), "Eight exact approved codes valid immediately before expiry");
  assert.ok(sunBefore.some(c => c.promocode.code === "DVJ352" && c.affiliate.ordMarker === "2RanyoJ292t"));
  assert.equal((await (await POST(request())).json()).revalidated, false);
  Date.now = () => sunUntil + 1;
  assert.equal(JSON.stringify(getCustomCoupons(Date.now()).map(c => [c.id, c.promocode.expires]).sort()), sunCustomBefore,
    "The custom offer set and widget are unchanged at the attribution cutoff");
  const sunAfter = await (await POST(request())).json();
  assert.equal(sunAfter.changed, false);
  assert.equal(readLiveWidgetSnapshot().digest, sunDigest);
  assert.equal(sunAfter.revalidated, true, "Reviewed attribution expiry invalidates once independently of raw widget");
  const sunAfterCatalog = await getCoupons();
  assert.deepEqual(sunPlacementCodes(sunAfterCatalog), [], "No stale SUNLIGHT code survives the actual new cutoff");
  // The other flash offers retain their independent, earlier deadline.
  assert.ok(!sunAfterCatalog.some(c => ["PF-SHASHLYK2O-T64QZ","25DFKI3VCN","mxd162"].includes(c.promocode.code)));

  assert.ok(sunAfterCatalog.some(c => c.promocode.code === "DVJ352" && c.affiliate.ordMarker === "2RanyoJ292t"));
  assert.equal((await (await POST(request())).json()).revalidated, false);

  // Exact SUNLIGHT renewal and expiry must invalidate live caches even when
  // the upstream widget bytes/digest do not change.
  const renewedReview = Date.parse("2026-12-29T15:38:00+03:00");
  const renewedUntil = Date.parse("2026-12-29T23:59:59.999+03:00");
  Date.now = () => renewedReview - 1;
  await POST(request());
  assert.deepEqual(sunPlacementCodes(await getCoupons()), []);
  Date.now = () => renewedReview;
  const sunRenewed = await (await POST(request())).json();
  assert.equal(sunRenewed.changed, false);
  assert.equal(sunRenewed.revalidated, true);
  assert.equal(readLiveWidgetSnapshot().digest, sunDigest);
  const eightCodes = [...sunCodes,"pfnd92428","pfdc64274","pfd46400","pfdn53615"].sort();
  assert.deepEqual(sunPlacementCodes(await getCoupons()), eightCodes);
  assert.equal((await (await POST(request())).json()).revalidated, false);
  Date.now = () => renewedUntil;
  await POST(request());
  assert.deepEqual(sunPlacementCodes(await getCoupons()), eightCodes);
  assert.equal((await (await POST(request())).json()).revalidated, false);
  Date.now = () => renewedUntil + 1;
  const renewedExpired = await (await POST(request())).json();
  assert.equal(renewedExpired.changed, false);
  assert.equal(renewedExpired.revalidated, true);
  assert.equal(readLiveWidgetSnapshot().digest, sunDigest);
  assert.deepEqual(sunPlacementCodes(await getCoupons()), []);
  assert.equal((await (await POST(request())).json()).revalidated, false);

  // Dec22 site placement expires mid-day (not a raw widget row); the
  // sibling show and the widget remain valid. Verify an independent boundary.
  const { getReviewedDec22SitePlacements } = await import("../src/lib/perfluenceDec22SitePlacements.ts");
  const showUntil = Date.parse(getReviewedDec22SitePlacements(Date.parse("2026-12-24T18:00:00+03:00"))
    .find(c => c.promocode.code === "SHP108").promocode.expires);
  assert.equal(showUntil, Date.parse("2027-01-04T17:59:59.999+03:00"));
  Date.now = () => showUntil;
  assert.equal((await (await POST(request())).json()).revalidated, true);
  assert.ok((await getCoupons()).some(c => c.promocode.code === "SHP108"));
  const showCustomBefore = JSON.stringify(getCustomCoupons(Date.now()).map(c => [c.id, c.promocode.expires]).sort());
  assert.equal((await (await POST(request())).json()).revalidated, false);
  Date.now = () => showUntil + 1;
  assert.equal(JSON.stringify(getCustomCoupons(Date.now()).map(c => [c.id, c.promocode.expires]).sort()), showCustomBefore);
  const showAfter = await (await POST(request())).json();
  assert.equal(showAfter.changed, false);
  assert.equal(showAfter.revalidated, true);
  const afterShow = await getCoupons();
  assert.ok(!afterShow.some(c => c.promocode.code === "SHP108"));
  assert.ok(afterShow.some(c => c.promocode.code === "LPP101"));
  assert.equal((await (await POST(request())).json()).revalidated, false);

  // Dec23 reviewed Avito is code-free; raw widget omits the expiry. The
  // exact project/post/ERID has a shorter verified deadline, not transferable
  // to a different placement. Keep the synthetic evergreen widget row.
  const raw = JSON.parse(fixture("SYNTHETIC_LIVE_UNCHANGED", "2027-01-10T23:59:59+03:00"));
  raw.data.push({ project: { id: 3161, name: "Авито Путешествия" }, groups: [{
    promocodes: [], landing: [{ name: "Бронирование жилья", post_id: 17626795,
      link: "https://avito.prfl.me/sites/sh1ilg?erid=2RanynQ1BRW",
      ord_marker: "2RanynQ1BRW", ord_custom_text: "Реклама. ООО КЕХ еКоммерц. erid: 2RanynQ1BRW" }],
  }] });
  body = JSON.stringify(raw);
  const avitoUntil = Date.parse("2026-12-29T23:59:59.999+03:00");
  Date.now = () => avitoUntil;
  const avitoFirst = await (await POST(request())).json();
  assert.equal(avitoFirst.revalidated, true);
  const avitoBefore = (await getCoupons()).find(c => c.id === 17626795);
  assert.equal(avitoBefore.promocode.expires, "2026-12-29T23:59:59.999+03:00");
  assert.equal((await (await POST(request())).json()).revalidated, false);
  Date.now = () => avitoUntil + 1;
  const avitoAfter = await (await POST(request())).json();
  assert.equal(avitoAfter.changed, false);
  assert.equal(avitoAfter.revalidated, true);
  assert.equal((await getCoupons()).some(c => c.id === 17626795), false);
  assert.equal((await (await POST(request())).json()).revalidated, false);


  // Published recoveries are independent of raw rows. On an unchanged live
  // widget without the Avito landing, activate all four and stop at their
  // verified cutoffs; stale TG copies cannot resurface or replace the site link.
  const recoveryStart = Date.parse("2026-12-25T15:27:00+03:00");
  const recoveryFixture = JSON.parse(fixture("SYNTHETIC_LIVE_UNCHANGED", "2027-01-10T23:59:59+03:00"));
  const staleFish = "2RanykKurGU";
  recoveryFixture.data.push({ project: { id: 1977, name: "Важная Рыба" }, groups: [{
    promocodes: ["SPTB1068","УГОРЬ549","ТЕМПУРА291"].map((code,i)=>({ id: 1977001+i, code,
      name: "Устаревший бонус", date:"2027-01-31T23:59:59+03:00", ord_marker:staleFish,
      ord_custom_text:"Реклама. erid: "+staleFish })),
    landing: [{ link:"https://vipfish1.prfl.me/smart_zakupka/ny6255?erid="+staleFish }],
  }] });
  body = JSON.stringify(recoveryFixture);
  Date.now = () => recoveryStart-1;
  assert.equal((await POST(request())).status,200);
  const recoveryIds=new Set([17626795,17540776001,17540776002,17540776003]);
  assert.ok(!(await getCoupons()).some(c=>recoveryIds.has(c.id)));
  const recoveryDigest=readLiveWidgetSnapshot().digest;
  Date.now = () => recoveryStart;
  const activated=await (await POST(request())).json();
  assert.equal(activated.changed,false);assert.equal(activated.revalidated,true);
  const { getPerfluenceCoupons } = await import("../src/lib/perfluence.ts");
  for(const list of [await getCoupons(),await getPerfluenceCoupons()]) {
    assert.equal(list.filter(c=>recoveryIds.has(c.id)).length,4);
    assert.ok(!list.some(c=>c.store.id===1977 && ["SPTB1068","УГОРЬ549","ТЕМПУРА291"].includes(c.promocode.code) && c.affiliate.link.includes("/smart_zakupka/")));
  }
  assert.equal((await (await POST(request())).json()).revalidated,false);
  Date.now=()=>Date.parse("2026-12-29T23:59:59.999+03:00")+1;
  assert.equal((await (await POST(request())).json()).revalidated,true);
  assert.ok(!(await getCoupons()).some(c=>c.id===17626795));
  Date.now=()=>Date.parse("2026-12-31T23:59:59.999+03:00")+1;
  const recoveredExpired=await (await POST(request())).json();
  assert.equal(recoveredExpired.changed,false);assert.equal(recoveredExpired.revalidated,true);
  for(const list of [await getCoupons(),await getPerfluenceCoupons()]){
    assert.ok(!list.some(c=>recoveryIds.has(c.id)));
    assert.ok(!list.some(c=>c.store.id===1977 && ["SPTB1068","УГОРЬ549","ТЕМПУРА291"].includes(c.promocode.code)));
  }
  assert.equal(readLiveWidgetSnapshot().digest,recoveryDigest);
  assert.equal((await (await POST(request())).json()).revalidated,false);

} finally {
  Date.now = originalNow;
  globalThis.fetch = originalFetch;
  for (const k of keys) {
    if (oldEnv[k] === undefined) delete process.env[k]; else process.env[k] = oldEnv[k];
  }
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log("Live catalog: authorization, atomic refresh, replacement, no render network I/O and failure fallback PASS");
