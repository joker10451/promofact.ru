import assert from "node:assert/strict";
import {register} from "node:module";
import {pathToFileURL} from "node:url";
register("./scripts/ts-loader.mjs", pathToFileURL("./"));
const {dec26SiteOffers, exactDec26Offer, supersededByDec26Offer, DEC26_REVIEW_START: start} = await import("../src/lib/perfluenceDec26Reconciliation.ts");
const assertions = [
["NSP529","2027-01-14",2533,"/sites/jc8ldt","2Ranynrhd5W"],["NPP1580","2027-01-14",2533,"/sites/jc8ldt","2Ranynrhd5W"],
["7WLYFFLU9K","2027-01-02",2233,"/sites/iureo3","2RanykQ7M7S"],["76P8XXT9AP","2027-01-02",223201,"/sites/f6lrik","2RanykT5Kg8"],
...["pfnd92428","pfdc64274","pfd46400","pfdn53615"].map(code => [code,"2026-12-28",1100,"/sites/0r45r7","2Ranyo7WVqE"]),
["LAPKI20","2026-12-31",3611,"/sites/iheob7","2RanykRe2n8"],["PERFD8O7X","2027-01-30",4176,"/sites/d5p6i7","2Ranymxi1vk"],
["WOW-L6DH","2026-12-31",4338,"/sites/mykw8n","2RanynaSRvC"],["NY27_CB3","2026-12-30",1102,"/sites/lby4i0","2RanynSxp8C"],
["leam99","2027-01-14",1102,"/sites/lby4i0","2RanynSxp8C"],["SH500perf-sale434","2027-01-14",2451,"/sites/9nubve","2RanynhJ95v"],
["YC3CDA841698","2026-12-26",4447,"/sites/irgurs","2Ranym7ZL9i"]
];
const rows=dec26SiteOffers(start), byCode=new Map(rows.map(c=>[c.promocode.code,c]));
assert.equal(rows.length,assertions.length);
assert.equal(byCode.size,assertions.length);
assert.equal(dec26SiteOffers(start-1).length,0);
for (const [code,end,project,path,marker] of assertions) {
  const c=byCode.get(code); assert.ok(c,code); const p=c.promocode;
  assert.equal(c.store.id,project); assert.equal(new URL(c.affiliate.link).pathname,path);
  assert.equal(c.affiliate.ordMarker,marker);assert.equal(c.affiliate.link,c.affiliate.landingLink);
  assert.equal(new URL(c.affiliate.link).searchParams.get("erid"),marker);
  assert.ok(c.affiliate.ordText.includes(marker)); const stop=Date.parse(end+"T23:59:59.999+03:00");
  assert.equal(Date.parse(p.expires),stop); assert.ok(exactDec26Offer(c,["NSP529","NPP1580"].includes(code) ? start : stop)); assert.ok(!exactDec26Offer(c,stop+1));
  assert.ok(!dec26SiteOffers(stop+1).some(x=>x.id===c.id));
  for (const bad of [{...c,id:c.id+1},{...c,promocode:{...p,terms:"different"}},{...c,store:{...c.store,id:project+1}},{...c,affiliate:{...c.affiliate,ordMarker:"wrong"}},{...c,affiliate:{...c.affiliate,landingLink:"https://example.test/"}},{...c,extraLinks:[{link:"https://example.test/",title:"other"}]}]) assert.ok(!exactDec26Offer(bad,start),code);
  assert.ok(supersededByDec26Offer(c,stop+1));
  assert.ok(!supersededByDec26Offer({...c,promocode:{...p,code:"SOMETHING-ELSE"}},start));
}
const p=code=>byCode.get(code).promocode;
assert.equal(p("NPP1580").isFirstOrderOnly,true); assert.equal(p("NSP529").isFirstOrderOnly,false);
assert.ok(p("NSP529").terms.includes("Олег Газманов"));assert.equal(byCode.get("76P8XXT9AP").store.slug,"yandex-knigi");
assert.equal(p("leam99").isFirstOrderOnly,false); assert.equal(p("leam99").isUniversal,true);
assert.ok(p("NY27_CB3").terms.includes("Кешбэк")); assert.equal(p("NY27_CB3").minimumOrder.value,3000);
assert.ok(p("SH500perf-sale434").terms.includes("противопоказания")); assert.match(byCode.get("SH500perf-sale434").affiliate.ordText,/ПРОТИВОПОКАЗАНИЯ/);
assert.ok(!byCode.has("DVL351")); assert.ok(!rows.some(c => c.store.slug==="winlab"));
const carte=byCode.get("YC3CDA841698"), previous={...carte,affiliate:{...carte.affiliate,link:"https://carteblanche.prfl.me/smart_zakupka/yk2ovx?erid=2RanyoDL57a"}};
assert.ok(supersededByDec26Offer(previous,start));assert.ok(!exactDec26Offer(previous,start));
const elem=byCode.get("leam99");
assert.ok(supersededByDec26Offer({...elem,affiliate:{...elem.affiliate,link:"https://elementareenw.prfl.me/sites/s2jeki?erid=2RanykFDRRN"}},start));
assert.equal(supersededByDec26Offer({...elem,affiliate:{...elem.affiliate,link:"https://elementareenw.prfl.me/sites/other?erid=other"}},start),false);
// Exercise the public aggregation paths with a frozen review date and fixture inputs;
// independent of the wall clock on local machines or CI.
Date.now=()=>start+60_000;
process.env.E2E_FIXTURES="true";
// The mutable bundled snapshot now includes the Dec28 15:10 MSK KASSIR
// renewal (post 17655006). Model the Dec26 review against its own historical
// input, not a future publisher placement. This modifies only the in-memory
// JSON module of this isolated test process; production data remains intact.
// Current renewal and its exact IDs are covered by test-kassir-dec28-renewal.
const {default: historicalFeed}=await import("../src/data/perfluence-feed.json",{with:{type:"json"}});
const laterKassirStart=Date.parse("2026-12-28T15:10:00+03:00");
const laterKassirBonuses=new Map([[9724,"NSP529"],[17790,"NPP1580"]]);
assert.ok(Date.now()<laterKassirStart);
for(const item of historicalFeed.data) {
  if(item.project?.id!==2533) continue;
  item.groups=(item.groups??[]).flatMap(group=>{
    const link=group.links_for_subscribers?.[0]?.link;
    if(!link) return [group];
    const url=new URL(link);
    if(url.origin!=="https://kssr.prfl.me"||url.pathname!=="/sites/36bg6q") return [group];
    const promos=group.promocodes??[];
    const remaining=promos.filter(raw=>!(raw.post_id===17655006&&
      laterKassirBonuses.get(raw.bonus_id)===raw.code&&raw.ord_marker==="2RanynuCjxG"));
    if(remaining.length===promos.length) return [group];
    // This exact future placement contained only its two renewal promos.
    return remaining.length ? [{...group,promocodes:remaining}] : [];
  });
}
const {getCombinedCoupons,getPerfluenceCoupons}=await import("../src/lib/perfluence.ts");
for (const [surface,load] of [["catalog",getCombinedCoupons],["widget",getPerfluenceCoupons]]) {
  const catalog=await load();
  for(const [code] of assertions) {
    const matches=catalog.filter(c=>c.promocode.code.trim().toUpperCase()===code.toUpperCase());
    assert.equal(matches.length,1,surface+":"+code);
    assert.ok(exactDec26Offer(matches[0],start) || matches[0].affiliate.link===byCode.get(code).affiliate.link && matches[0].promocode.expires===p(code).expires,surface+":"+code+": canonical");
  }
  for(const code of ["pfnd82854","pfdc53396","pfd18869","pfdn87833"]) assert.equal(catalog.filter(c=>c.promocode.code.toLowerCase()===code).length,1,surface+":"+code);
}
for (const instant of ["2027-01-20T23:59:59.999+03:00","2027-01-21T00:00:00.000+03:00"]) {
  Date.now=()=>Date.parse(instant);
  const hits=(await getPerfluenceCoupons()).filter(c=>c.promocode.code==="PERPREGA309361");
  assert.equal(hits.length,instant.includes("20T")?1:0,"pregnancy /sites/n15pye: "+instant);
  if(hits.length) assert.equal(hits[0].promocode.expires,"2027-01-20T23:59:59.999+03:00");
}
Date.now=()=>start+60_000;
const {GET}=await import("../src/app/api/catalog/route.ts");
const reply=await GET(); assert.equal(reply.status,200); const payload=await reply.json();
for(const [code] of assertions) {
  const hit=payload.coupons.filter(c=>c.promocode.code.toUpperCase()===code.toUpperCase());
  assert.equal(hit.length,1,"GET /api/catalog:"+code);assert.equal(hit[0].affiliate.link,byCode.get(code).affiliate.link);
}
const {withDec16SitePlacement}=await import("../src/lib/perfluenceDec16SitePlacements.ts");
const fees=["NSP529","NPP1580"].map(code=>byCode.get(code)); assert.equal(withDec16SitePlacement({...fees[0].store,coupons:fees},Date.now()).coupons.length,2);
console.log("Dec26: 15 canonical codes, sources, terms, cutoffs, holdouts, existing SUNLIGHT and both catalog paths PASS");
