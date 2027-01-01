import assert from "node:assert/strict";
import { DEC30_REVIEW_START, reviewedDec30WebsiteOffers, exactDec30WebsiteOffer, supersededByDec30WebsiteOffer, applyDec30WebsiteMetadata } from "../src/lib/perfluenceDec30Website.ts";
import { isPublicPerfluenceWidgetCoupon } from "../src/lib/perfluenceAffiliateSafety.ts";
import { isCouponActive, expiryTimestamp } from "../src/lib/couponExpiry.ts";
import { dedupeCoupons } from "../src/lib/dedupe.ts";
import { refineOffer } from "../src/lib/offerRefiner.ts";
import { refineReviewedCatalogOffer } from "../src/lib/reviewedCatalogCorrections.ts";
const start = DEC30_REVIEW_START;
const rows = reviewedDec30WebsiteOffers(start);
const expected = new Map([
  ["20HR1179", ["tanukifamily", "kq8ctc", "2RanymuWxGU", "2027-01-11"]], ["15HR1179", ["tanukifamily", "kq8ctc", "2RanymuWxGU", "2027-01-31"]], ["HR1179", ["tanukifamily", "kq8ctc", "2RanymuWxGU", "2027-01-17"]],
  ["KH1371", ["tanukifamily", "kq8ctc", "2RanymuWxGU", "2026-12-31"]],
  ["FLldlhm", ["flowwow", "tvfl9z", "2Ranyn1SuPr", "2026-12-31"]], ["A08BD5E96F49", ["carely", "s8gye9", "2Ranyn4QsxY", "2026-12-31"]],
  ...["BOOST13", "TURBO13", "ROAD13", "MISS18"].map(code => [code,["citydrive", "mp6yqf", "2RanynPe2ma", "2027-01-31"]]),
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
  // Dec31 verified gift notes can legitimately change the terms while the
  // exact Podruzhka identity and original expiry remain the same.
  const finalTimestamp = expiryTimestamp(c.promocode.expires);
  const finalRow = reviewedDec30WebsiteOffers(finalTimestamp).find(x=>x.id===c.id);
  assert.ok(exactDec30WebsiteOffer(c.promocode.code==="2921156763794" ? finalRow : c, finalTimestamp));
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
assert.equal(select("MISS18").id,1766577417947);
assert.match(select("MISS18").promocode.terms,/более 180 дней.*50%/);
const genericCodes=["AGAIN18","EXTRA87","TRIP87","RIDE87"];
// Mutate the known signed generic witness solely for negative/positive guard
// testing; production does not fabricate source IDs for TRIP87/RIDE87.
for(const code of genericCodes){
  const base=select("MISS18"),id=code==="EXTRA87"?1766577417925:1766577417946;
  const raw={...base,id,promocode:{...base.promocode,id,code}};
  assert.ok(supersededByDec30WebsiteOffer(raw,start),code);
  assert.ok(!supersededByDec30WebsiteOffer({...raw,id:1766577317946,promocode:{...raw.promocode,id:1766577317946}},start),"different report untouched");
  assert.ok(!supersededByDec30WebsiteOffer({...raw,affiliate:{...raw.affiliate,link:"https://citydrive.prfl.me/sites/other?erid=2RanynPe2ma"}},start),"different path untouched");
  assert.ok(!supersededByDec30WebsiteOffer({...raw,affiliate:{...raw.affiliate,ordMarker:"2Ranyother"}},start),"different marker untouched");
  assert.ok(!supersededByDec30WebsiteOffer({...raw,store:{...raw.store,id:7000000}},start),"different project untouched");
}
function assertDisplay(c, type, discount, condition){
  const {bonusName,terms,code,isFirstOrderOnly}=c.promocode,store=c.store.name;
  const offer=refineOffer(bonusName,terms||"",code,store,isFirstOrderOnly);
  assert.deepEqual(offer,{type,discount,condition,fullTerms:terms?bonusName+". "+terms:bonusName,isNoCode:false},code);
  for(const [t,tr,co,st] of [[bonusName+" changed",terms||"",code,store],[bonusName,(terms||"")+" changed",code,store],[bonusName,terms||"",code+"X",store],[bonusName,terms||"",code,"other store"]])
    assert.equal(refineReviewedCatalogOffer(t,tr,co,st,false),null,"exact reviewed display scope only "+code);
}
assertDisplay(select("BOOST13"),"rub","−1 500 ₽","на первые 5 поездок (максимум 50% на каждую)");
assertDisplay(select("MISS18"),"rub","−500 ₽","на одну повторную поездку, но не более 50% стоимости; если не ездили более 180 дней");
for(const code of ["TURBO13","ROAD13"]){const c=select(code);assert.equal(refineReviewedCatalogOffer(c.promocode.bonusName,c.promocode.terms||"",code,c.store.name,false),null,"existing non-target presentation unchanged");}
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
const {default: historicalDec31}=await import("./fixtures/perfluence-dec30-31-historical-projects.json",{with:{type:"json"}});
const {default: testFeed}=await import("../src/data/perfluence-feed.json",{with:{type:"json"}});
const historicalSber=historicalDec31.data.find(x=>x.project.id===3622);
assert.equal(historicalSber.groups.length,1);
const currentSber=testFeed.data.find(x=>x.project.id===3622);
assert.ok(currentSber);
if(!currentSber.groups.some(g=>g.landing?.post_id===17600900))currentSber.groups.push(structuredClone(historicalSber.groups[0]));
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
    assert.ok(!current.some(c=>c.store.slug==="citydrive"&&Math.floor(c.id/100000)===17665774&&c.affiliate.link==="https://citydrive.prfl.me/sites/mp6yqf?erid=2RanynPe2ma"&&genericCodes.includes(c.promocode.code)));
    assert.deepEqual(current.filter(c=>c.store.slug==="citydrive"&&c.affiliate.link==="https://citydrive.prfl.me/sites/mp6yqf?erid=2RanynPe2ma").map(c=>c.promocode.code).sort(),["BOOST13","MISS18","ROAD13","TURBO13"]);
    assert.ok(!current.some(c=>c.store.slug==="podruzhka"&&c.promocode.code==="2921060875255"&&c.affiliate.link.includes("/sites/jsodcb")));
    assert.ok(!current.some(c=>c.store.slug==="start-ru"&&c.id===17625624));
    assert.ok(current.some(c=>c.store.slug==="start-ru"&&c.promocode.code==="pf38bxpf773r"));
    const sber=current.find(c=>c.store.id===3622&&c.id===17600900);assert.equal(sber?.promocode.expires,"2026-12-31T23:59:59.999+03:00");
    const poizon=current.find(c=>c.id===1765650817904);assert.match(poizon?.promocode.bonusName,/на два заказа/);assert.match(poizon?.promocode.terms,/Не более двух/);
    assertDisplay(poizon,"percent","−12,5%","на два заказа товаров из подборки парфюмерии, максимум 2 000 ₽");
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
      const independentFlash = c => c.store.slug==="librederm" && c.promocode.code==="A558ECE1C433" && c.promocode.expires.slice(0,10)==="2026-12-30";
      // The Dec31 feed removed the naturally expired flash. The review must
      // preserve its presence/absence across the historical boundary, not revive it.
      assert.equal(current.some(independentFlash), old.some(independentFlash), "Independent Librederm flash unchanged");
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
