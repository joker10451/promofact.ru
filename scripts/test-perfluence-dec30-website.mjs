import assert from "node:assert/strict";
import { DEC30_REVIEW_START, reviewedDec30WebsiteOffers, exactDec30WebsiteOffer, supersededByDec30WebsiteOffer, applyDec30WebsiteMetadata } from "../src/lib/perfluenceDec30Website.ts";
import { isPublicPerfluenceWidgetCoupon } from "../src/lib/perfluenceAffiliateSafety.ts";
import { isCouponActive, expiryTimestamp } from "../src/lib/couponExpiry.ts";
import { dedupeCoupons } from "../src/lib/dedupe.ts";
const start = DEC30_REVIEW_START;
const rows = reviewedDec30WebsiteOffers(start);
const expected = new Map([
  ["20HR1179", ["tanukifamily", "kq8ctc", "2RanymuWxGU", "2027-01-11"]], ["15HR1179", ["tanukifamily", "kq8ctc", "2RanymuWxGU", "2027-01-31"]], ["HR1179", ["tanukifamily", "kq8ctc", "2RanymuWxGU", "2027-01-17"]],
  ["KH1371", ["tanukifamily", "kq8ctc", "2RanymuWxGU", "2026-12-31"]],
  ["FLldlhm", ["flowwow", "tvfl9z", "2Ranyn1SuPr", "2026-12-31"]], ["A08BD5E96F49", ["carely", "s8gye9", "2Ranyn4QsxY", "2026-12-31"]],
  ...["BOOST13", "TURBO13", "ROAD13", "AGAIN18"].map(code => [code,["citydrive", "mp6yqf", "2RanynPe2ma", "2027-01-31"]]),
  ...["VSTCLCZ", "30V8RX3X", "VSYGG5G", "VSDJR76"].map(code => [code,["vkusvill-dostavka","t1yw24","2RanymyyFbS","2027-01-31"]]),
  ...["WOW-L6DH", "WOW-YVVL"].map(code => [code,["geltek", "g0pa97", "2RanymehkQt", "2027-01-31"]]),
  ["PFSNOW99", ["ostrovok", "yeexhe", "2RanynEo8Qt", "2027-02-28"]], ["PFL7ALL1", ["ostrovok", "yeexhe", "2RanynEo8Qt", "2026-12-31"]],
  ["2921156763794", ["podruzhka", "vg4vw4", "2RanykM63ZN", "2027-01-12"]], ["A1743DE22433", ["librederm", "7dyonu", "2RanymuXdEL", "2027-01-31"]],
]);
assert.equal(rows.length, expected.size); assert.equal(new Set(rows.map(c=>c.id)).size, rows.length);
const expectedProjects = new Map([["tanukifamily",602],["flowwow",3690],["carely",4575],["citydrive",1483],["vkusvill-dostavka",1341],["geltek",4338],["ostrovok",2271],["podruzhka",2657],["librederm",3807]]);
assert.equal(reviewedDec30WebsiteOffers(start - 1).length, 0);
for (const c of rows) {
  const [slug, placement, marker, day] = expected.get(c.promocode.code);
  assert.equal(c.store.slug, slug); assert.equal(c.store.id,expectedProjects.get(slug)); assert.equal(c.id, c.promocode.id);
  assert.ok(c.affiliate.link.endsWith(`/sites/${placement}?erid=${marker}`));
  assert.equal(c.affiliate.link, c.affiliate.landingLink); assert.equal(c.affiliate.ordMarker, marker);
  assert.ok(c.affiliate.ordText.includes(`erid: ${marker}`)); assert.ok(isPublicPerfluenceWidgetCoupon(c));
  assert.equal(c.promocode.expires.slice(0, 10), day);
  assert.ok(exactDec30WebsiteOffer(c, start));
  assert.ok(exactDec30WebsiteOffer(c, expiryTimestamp(c.promocode.expires)));
  assert.ok(!exactDec30WebsiteOffer(c, expiryTimestamp(c.promocode.expires)+1));
  assert.ok(supersededByDec30WebsiteOffer(c, expiryTimestamp(c.promocode.expires)+1));
  assert.ok(!exactDec30WebsiteOffer({...c, affiliate:{...c.affiliate, ordMarker:"2Ranybad12"}}, start));
  assert.ok(!exactDec30WebsiteOffer({...c, promocode:{...c.promocode, expires:"2027-12-31"}}, start));
  assert.ok(!supersededByDec30WebsiteOffer({...c,store:{...c.store,id:7000000}},start));
  assert.ok(!supersededByDec30WebsiteOffer({...c,affiliate:{...c.affiliate,link:"https://example.com/offer"}},start));
}
const select = code=>rows.find(c=>c.promocode.code===code);
assert.deepEqual(select("20HR1179").promocode.minimumOrder,{value:1090,currency:"RUB"});
assert.deepEqual(select("15HR1179").promocode.minimumOrder,{value:1490,currency:"RUB"});
assert.equal(select("20HR1179").promocode.isFirstOrderOnly,true);
assert.match(select("HR1179").promocode.terms,/не суммируются/);
assert.deepEqual(select("VSTCLCZ").promocode.minimumOrder,{value:3000,currency:"RUB"});
assert.deepEqual(select("30V8RX3X").promocode.minimumOrder,{value:1500,currency:"RUB"});
assert.match(select("AGAIN18").promocode.terms,/более 180 дней.*50%/);
assert.equal(select("PFL7ALL1").promocode.expires,"2026-12-31T00:59:00+03:00");
assert.match(select("PFSNOW99").promocode.terms,/с 1 января 2027/);
assert.equal(select("2921156763794").promocode.isBarcode,true);
assert.match(select("2921156763794").promocode.barcodeImage,/data=2921156763794&code=EAN13/);
const geltek=rows.filter(c=>c.store.slug==="geltek");assert.equal(dedupeCoupons([{source:"custom",coupons:geltek}]).coupons.length,2);
assert.equal(dedupeCoupons([{source:"custom",coupons:[...geltek,geltek[0]]}]).coupons.length,2);
const oldGeltek={...geltek[0],affiliate:{...geltek[0].affiliate,link:"https://geltek.prfl.me/sites/mykw8n?erid=2RanynaSRvC",ordMarker:"2RanynaSRvC"}};
assert.ok(supersededByDec30WebsiteOffer(oldGeltek,start));
assert.ok(!supersededByDec30WebsiteOffer({...oldGeltek,affiliate:{...oldGeltek.affiliate,link:"https://geltek.prfl.me/sites/future-reviewed?erid=2RanyfutureX"}},start));

// Exercise entry points against bundled fallback, not an external affiliate
// URL. Known unrelated records must stay byte-identical across the boundary.
process.env.E2E_FIXTURES="true";
const { getCombinedCoupons, getPerfluenceCoupons, getStore, getCoupons, isApprovedPublicCouponPlacement } = await import("../src/lib/perfluence.ts");
const { GET: catalog } = await import("../src/app/api/catalog/route.ts");
const { GET: search } = await import("../src/app/api/search/route.ts");
const actualNow=Date.now;
const touched=new Set([...rows.map(c=>c.store.slug),"avito-puteshestviya","poizon","detskaya-sberkarta-sertifikat-na-vybor","start-ru"]);
try {
  Date.now=()=>start - 1;
  const old=await getCombinedCoupons();
  Date.now=()=>start;
  for(const [surface,load] of [["combined",getCombinedCoupons],["snapshot",getPerfluenceCoupons],["catalog",async()=> (await (await catalog()).json()).coupons]]){
    const current=await load();
    for (const [code,[slug,placement,marker]] of expected) {
      const matches=current.filter(c=>c.store.slug===slug&&c.promocode.code===code);
      assert.equal(matches.length,1,`${surface} ${code}`);
      assert.ok(matches[0].affiliate.link.endsWith(`/sites/${placement}?erid=${marker}`), `${surface} ${code} attribution`);
      assert.equal(matches[0].id,select(code).id); assert.equal(matches[0].store.id,expectedProjects.get(slug));
      assert.equal(matches[0].promocode.expires,select(code).promocode.expires);
    }
    assert.ok(!current.some(c=>c.store.slug==="citydrive"&&["POEHALI92","BACK163"].includes(c.promocode.code)));
    assert.ok(!current.some(c=>c.store.slug==="podruzhka"&&c.promocode.code==="2921060875255"&&c.affiliate.link.includes("/sites/jsodcb")));
    assert.ok(!current.some(c=>c.store.slug==="start-ru"&&c.id===17625624));
    assert.ok(current.some(c=>c.store.slug==="start-ru"&&c.promocode.code==="pf38bxpf773r"));
    const sber=current.find(c=>c.store.id===3622&&c.id===17600900);assert.equal(sber?.promocode.expires,"2026-12-31T23:59:59.999+03:00");
    const poizon=current.find(c=>c.id===1765650817904);assert.match(poizon?.promocode.bonusName,/на два заказа/);assert.match(poizon?.promocode.terms,/Не более двух/);
    assert.equal(current.filter(c=>c.store.slug==="vkusvill-dostavka"&&c.affiliate.link.includes("/sites/t1yw24")).length,4);
    if(surface==="combined") {
      const earlier={...sber,promocode:{...sber.promocode,expires:"2026-12-30T23:59:00+03:00"}};
      assert.equal(applyDec30WebsiteMetadata(earlier,start).promocode.expires,earlier.promocode.expires);
      const changed={...poizon,promocode:{...poizon.promocode,bonusName:"Другая новая акция"}};
      assert.equal(applyDec30WebsiteMetadata(changed,start),changed);
      const oldTerms={...poizon,promocode:{...poizon.promocode,terms:"Дополнительные условия источника."}};
      assert.match(applyDec30WebsiteMetadata(oldTerms,start).promocode.terms,/Дополнительные условия источника.*Не более двух/);
    }
    if(surface!=="snapshot"){
      const avito=current.find(c=>c.store.id===3161&&c.id===17624989);assert.match(avito?.promocode.bonusName,/3 000 ₽/);assert.equal(avito?.promocode.expires,"2027-01-10T23:59:59.999+03:00");
      assert.ok(current.some(c=>c.store.slug==="citydrive"&&c.promocode.code==="SAVE1480"));assert.ok(current.some(c=>c.store.slug==="citydrive"&&c.promocode.code==="1500DRIVE202"));
      assert.ok(current.some(c=>c.store.slug==="tanukifamily"&&c.promocode.code==="KH1371"));
      assert.ok(current.some(c=>c.store.slug==="librederm"&&c.promocode.code==="A558ECE1C433"&&c.promocode.expires.slice(0,10)==="2026-12-30"));
    }
    if(surface==="combined"){
      const unrelated=x=>x.filter(c=>!touched.has(c.store.slug)).sort((a,b)=>a.id-b.id);
      assert.deepEqual(unrelated(current),unrelated(old),"unaffected stores remain identical, including SUNLIGHT and KASSIR");
    }
  }
  for(const c of rows) assert.ok(isApprovedPublicCouponPlacement(c));
  const matches=(await getStore("geltek")).coupons.filter(c=>["WOW-YVVL","WOW-L6DH"].includes(c.promocode.code));assert.equal(matches.length,2);
  const searchRows=(await (await search(new Request("https://promofact.ru/api/search?q=Гельтек"))).json()).coupons.filter(c=>["WOW-YVVL","WOW-L6DH"].includes(c.code));assert.equal(new Map(searchRows.map(c=>[c.id,c])).size,2);
  Date.now=()=>Date.parse("2026-12-31T01:00:00+03:00");
  assert.ok(!(await getCoupons()).some(c=>c.store.slug==="ostrovok"&&c.promocode.code==="PFL7ALL1"));
  Date.now=()=>Date.parse("2027-01-01T00:00:00+03:00");
  const after=await getCoupons();
  assert.ok(!after.some(c=>["FLldlhm","A08BD5E96F49","PFL7ALL1","KH1371","POEHALI92","BACK163"].includes(c.promocode.code)));
  assert.ok(!after.some(c=>c.id===17600900));
} finally { Date.now=actualNow; }
console.log("Dec30 website: signed exact placements, scoped suppression, unrelated catalog unchanged, distinct Geltek IDs, expiry and actual merged/snapshot/store/search/catalog entry points PASS");
