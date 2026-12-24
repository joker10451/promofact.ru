import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { SOKOLOV_OFFLINE as s, isReviewedSokolovOfflineBarcode as matches } from "../src/lib/sokolovOfflineOffer.ts";
import { applyReviewedCatalogMetadata } from "../src/lib/reviewedCatalogCorrections.ts";
import { refineOffer } from "../src/lib/offerRefiner.ts";
import { toCatalogCoupon } from "../src/lib/catalogCoupon.ts";
import { parsePayload, getPerfluenceCoupons, getCoupons } from "../src/lib/perfluence.ts";
import { isCouponActive } from "../src/lib/couponExpiry.ts";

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
assert.equal(out.affiliate,raw.affiliate);
assert.equal(out.id,raw.id);
assert.equal(matches(toCatalogCoupon(out)),true);
assert.equal(raw.promocode.barcodeImage,s.imageSource);
assert.equal(refineOffer(out.promocode.bonusName,out.promocode.terms,s.code,out.store.name,false).condition,s.condition);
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
assert.equal(isCouponActive(out.promocode.expires,Date.parse("2027-01-01T00:00:00+03:00")),false);
const image=readFileSync("public"+s.imagePath);
assert.equal(image.subarray(0,6).toString(),"GIF89a");
assert.equal(image.readUInt16LE(6),246); assert.equal(image.readUInt16LE(8),100);
assert.equal(createHash("sha256").update(image).digest("hex"),"2b145f631e539cc5b890404d81287ff8d5e1bfef9a9f669633402977eb87d36f");
console.log("SOKOLOV exact placement, public metadata, false first-order flag, expiry, original asset, and negative controls PASS");
