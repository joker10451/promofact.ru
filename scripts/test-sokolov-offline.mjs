import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { SOKOLOV_OFFLINE as s, isReviewedSokolovOfflineBarcode as matches } from "../src/lib/sokolovOfflineOffer.ts";
import { applyReviewedCatalogMetadata } from "../src/lib/reviewedCatalogCorrections.ts";
import { refineOffer } from "../src/lib/offerRefiner.ts";
import { toCatalogCoupon } from "../src/lib/catalogCoupon.ts";
import { parsePayload, getPerfluenceCoupons, getCoupons } from "../src/lib/perfluence.ts";
import { isCouponActive, expiryTimestamp } from "../src/lib/couponExpiry.ts";
import { formatExpires } from "../src/lib/format.ts";

const rawWidget = { data: [{ project:{id:s.projectId,name:"SOKOLOV Offline",site:"https://sokolov.ru/"}, groups:[{
  links_for_subscribers:[{link:s.link.split("?")[0]}], landing:[{link:s.link.split("?")[0],ord_marker:s.marker,ord_custom_text:s.legal}],
  promocodes:[{id:s.id,post_id:17636648,code:s.code,name:s.title,is_barcode:true,image:s.imageSource,date:"31.12.2026",repeat_order:false}]
}]}] };
const [raw] = parsePayload(JSON.stringify(rawWidget));
assert.equal(raw.promocode.isFirstOrderOnly,true);
assert.equal(matches(raw),true);
const out = applyReviewedCatalogMetadata(raw);
assert.equal(out.promocode.isFirstOrderOnly,false);
assert.equal(out.promocode.customerTypeLabel,s.label);
assert.equal(out.promocode.terms,s.terms);
assert.equal(out.promocode.barcodeImage,s.imagePath);
assert.equal(out.promocode.expires,raw.promocode.expires);
assert.equal(out.promocode.expires, "2026-12-31");
// The exact reviewed date-only coupon must display the same calendar date
// during SSR and after browser hydration, regardless of visitor time zone.
const originalTZ = process.env.TZ;
try {
  for (const tz of ["Europe/Moscow", "America/New_York", "Pacific/Honolulu", "Pacific/Kiritimati"]) {
    process.env.TZ = tz;
    assert.equal(Intl.DateTimeFormat().resolvedOptions().timeZone, tz);
    assert.equal(formatExpires(out.promocode.expires), "31 декабря", tz);
    assert.match(formatExpires(out.promocode.expires, { month: "short" }), /^31 дек\.?$/, tz);
    assert.equal(formatExpires(out.promocode.expires, { month: "numeric", year: "numeric" }), "31.12.2026", tz);
    assert.equal(formatExpires("2027-01-01"), "1 января", tz);
    assert.equal(formatExpires("2028-02-29"), "29 февраля", tz);
    // Exact instants, including offsets that cross Moscow's year boundary;
    // a source timestamp without an offset already means Moscow time.
    for (const [source, day, time] of [
      ["2026-12-31T23:59:00+03:00", "31 декабря", "23:59"],
      ["2026-12-31T21:00:00Z", "1 января", "00:00"],
      ["2026-12-31T23:00:00-05:00", "1 января", "07:00"],
      ["2027-01-01T00:00:00+04:00", "31 декабря", "23:00"],
      ["2026-12-31T00:59:00", "31 декабря", "00:59"],
      ["2027-01-31T23:59:00+03:00", "31 января", "23:59"],
    ]) {
      const shown = formatExpires(source);
      assert.ok(shown.startsWith(day) && shown.endsWith(time + " МСК"), `${tz}: ${source} -> ${shown}`);
      for (const options of [{ month: "short" }, { month: "numeric", year: "numeric" }]) {
        assert.ok(formatExpires(source, options).endsWith(time + " МСК"), `${tz}: time precision retained`);
      }
    }
    for (const source of [null, undefined, "", "invalid-date"]) assert.equal(formatExpires(source), null);
    // The formatting change must not alter eligibility by even one millisecond.
    const cutoff = Date.parse("2026-12-31T23:59:59.999+03:00");
    assert.equal(expiryTimestamp(out.promocode.expires), cutoff, tz);
    assert.equal(isCouponActive(out.promocode.expires, cutoff), true, tz);
    assert.equal(isCouponActive(out.promocode.expires, cutoff + 1), false, tz);
  }
} finally {
  if (originalTZ === undefined) delete process.env.TZ; else process.env.TZ = originalTZ;
}
console.log("Coupon dates: exact SOKOLOV, date-only, explicit and naive timestamps, 4 time zones PASS");
assert.equal(out.affiliate,raw.affiliate);
assert.equal(out.id,raw.id);
assert.equal(matches(toCatalogCoupon(out)),true);
assert.equal(raw.promocode.barcodeImage,s.imageSource);

// Public normalized /api/perfluence-snapshot row observed 25 Dec after #293.
// Its ORD field and both exact authorized website URLs already agree; only the
// raw disclosure omits its trailing ERID (the renderer appends it later).
const live = JSON.parse(readFileSync("scripts/fixtures/sokolov-offline-20261225-live-snapshot.json", "utf8"));
const bareLegal = 'Реклама. ООО "СВ Ритейл", ИНН 7716918034.';
assert.equal(live.affiliate.ordText, bareLegal);
assert.equal(live.affiliate.ordMarker, s.marker);
assert.equal(matches(live), false, "raw disclosure is not public complete legal");
const correctedLive = applyReviewedCatalogMetadata(live);
assert.equal(correctedLive.promocode.isFirstOrderOnly, false, "LIVE bare disclosure must not imply first order");
assert.equal(correctedLive.promocode.customerTypeLabel, s.label);
assert.equal(correctedLive.promocode.terms, s.terms);
assert.equal(correctedLive.promocode.barcodeImage, s.imagePath);
assert.equal(correctedLive.promocode.expires, live.promocode.expires);
assert.equal(correctedLive.affiliate.link, live.affiliate.link);
assert.equal(correctedLive.affiliate.landingLink, live.affiliate.landingLink);
assert.equal(correctedLive.affiliate.ordMarker, live.affiliate.ordMarker);
assert.equal(correctedLive.affiliate.ordText, s.legal);
assert.equal(matches(toCatalogCoupon(correctedLive)), true);
assert.equal(live.affiliate.ordText, bareLegal, "source fixture remains untouched");
assert.equal(live.promocode.isFirstOrderOnly, true);
for (const other of [
  {...live, id: 8},
  {...live, store: {...live.store, id: 2}},
  {...live, promocode: {...live.promocode, code: "other"}},
  {...live, promocode: {...live.promocode, bonusName: s.title + " на первый заказ"}},
  {...live, promocode: {...live.promocode, expires: "2027-01-01"}},
  {...live, affiliate: {...live.affiliate, ordMarker: ""}},
  {...live, affiliate: {...live.affiliate, ordMarker: undefined}},
  {...live, affiliate: {...live.affiliate, ordMarker: "OTHER12345"}},
  {...live, affiliate: {...live.affiliate, ordText: bareLegal + " erid: OTHER12345"}},
  {...live, affiliate: {...live.affiliate, ordText: bareLegal + " Уточнить условия."}},
  {...live, affiliate: {...live.affiliate, link: s.link.replace("/sites/", "/smart_zakupka/")}},
  {...live, affiliate: {...live.affiliate, landingLink: s.link.replace("ubbxdy", "other")}},
  {...live, affiliate: {...live.affiliate, link: s.link + "&erid=" + s.marker}},
]) assert.strictEqual(applyReviewedCatalogMetadata(other), other);

const refined = refineOffer(out.promocode.bonusName,out.promocode.terms,s.code,out.store.name,false);
assert.equal(refined.condition,s.condition);
assert.equal(refined.discount,"Бесплатная подвеска");
assert.doesNotMatch([refined.discount,refined.condition,refined.fullTerms].join(" "),/30%|первый заказ|корзин/iu);
assert.equal(refined.fullTerms,s.terms);
for (const other of [
  {...raw,id:8}, {...raw,store:{...raw.store,id:2}},
  {...raw,promocode:{...raw.promocode,code:"other"}},
  {...raw,promocode:{...raw.promocode,barcodeImage:"https://example.invalid"}},
  {...raw,promocode:{...raw.promocode,isBarcode:false}},
  {...raw,promocode:{...raw.promocode,expires:"2027-01-01"}},
  {...raw,affiliate:{...raw.affiliate,link:s.link.replace("/sites/","/smart_zakupka/")}},
  {...raw,affiliate:{...raw.affiliate,ordText:"wrong"}},
  {...raw,affiliate:{...raw.affiliate,ordMarker:"wrong"}},
]) assert.strictEqual(applyReviewedCatalogMetadata(other),other);
// Exact merchant and barcode source do not modify any other barcode.
const otherBarcode = {...raw,id:123,store:{...raw.store,id:444,slug:"podruzhka",name:"Подружка"},promocode:{...raw.promocode,id:123,code:"2921060875255",barcodeImage:"https://barcode.tec-it.com/barcode.ashx?data=2921060875255&code=EAN13"}};
assert.strictEqual(applyReviewedCatalogMetadata(otherBarcode),otherBarcode);
assert.equal(isCouponActive(out.promocode.expires,Date.parse("2027-01-01T00:00:00+03:00")),false);
const image=readFileSync("public"+s.imagePath);
assert.equal(image.subarray(0,6).toString(),"GIF89a");
assert.equal(image.readUInt16LE(6),246); assert.equal(image.readUInt16LE(8),100);
assert.equal(createHash("sha256").update(image).digest("hex"),"2b145f631e539cc5b890404d81287ff8d5e1bfef9a9f669633402977eb87d36f");
// Verify the real public source pipeline (no synthetic offer insertion or affiliate clicks).
const dir=mkdtempSync(path.join(tmpdir(),"pf-sokolov-"));
const savedNow=Date.now, savedEnv=process.env.NODE_ENV, savedPath=process.env.PERFLUENCE_LIVE_SNAPSHOT_PATH;
try {
  const filename=path.join(dir,"widget.json");
  process.env.NODE_ENV="production"; process.env.PERFLUENCE_LIVE_SNAPSHOT_PATH=filename;
  Date.now=()=>Date.parse("2026-12-25T18:00:00+03:00");
  const {GET:catalogApi}=await import("../src/app/api/catalog/route.ts");
  const bareWidget = structuredClone(rawWidget);
  bareWidget.data[0].groups[0].landing[0].ord_custom_text=live.affiliate.ordText;
  bareWidget.data[0].groups[0].promocodes[0].region_promo=live.promocode.region;
  for (const widget of [rawWidget, bareWidget]) {
    const payload=JSON.stringify(widget);
    writeFileSync(filename,JSON.stringify({version:1,payload,digest:createHash("sha256").update(payload).digest("hex"),validatedCount:1,updatedAt:"2026-12-25T18:00:00+03:00"}));
    const {getPerfluenceAuditCoupons,invalidatePerfluenceRuntimeCache}=await import("../src/lib/perfluence.ts");
    invalidatePerfluenceRuntimeCache();
    const audit=(await getPerfluenceAuditCoupons()).filter(c=>c.id===s.id);
    assert.equal(audit.length,1);
    assert.equal(audit[0].affiliate.ordText,widget.data[0].groups[0].landing[0].ord_custom_text);
    assert.equal(audit[0].promocode.isFirstOrderOnly,true);
    for (const list of [await getPerfluenceCoupons(),await getCoupons(),(await (await catalogApi()).json()).coupons]) {
      const active=list.filter(c=>c.id===s.id);
      assert.equal(active.length,1);
      assert.equal(active[0].promocode.barcodeImage,s.imagePath);
      assert.equal(active[0].promocode.isFirstOrderOnly,false);
      assert.equal(active[0].promocode.customerTypeLabel,s.label);
      assert.equal(active[0].promocode.terms,s.terms);
      assert.equal(active[0].affiliate.link,s.link);
      assert.equal(active[0].affiliate.ordText,s.legal);
      assert.equal(active[0].promocode.expires,live.promocode.expires);
    }
  }
  Date.now=()=>Date.parse("2027-01-01T00:00:00+03:00");
  assert.ok(!(await getCoupons()).some(c=>c.id===s.id));
} finally {
  Date.now=savedNow;
  if(savedEnv===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=savedEnv;
  if(savedPath===undefined)delete process.env.PERFLUENCE_LIVE_SNAPSHOT_PATH;else process.env.PERFLUENCE_LIVE_SNAPSHOT_PATH=savedPath;
  rmSync(dir,{recursive:true,force:true});
}
console.log("SOKOLOV exact placement, public catalog/API, false first-order flag, expiry, original asset, and negative controls PASS");
