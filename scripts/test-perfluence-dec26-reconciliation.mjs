import assert from "node:assert/strict";
import {register} from "node:module";
import {pathToFileURL} from "node:url";
import {readFileSync} from "node:fs";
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
const renewal = Date.parse("2026-12-29T15:38:00+03:00");
const renewalEnd = Date.parse("2026-12-29T23:59:59.999+03:00");
for (const [code,min,first] of [["pfnd92428",30000,true],["pfdc64274",15000,false],["pfd46400",80000,false],["pfdn53615",5000,true]]) {
  const historical = byCode.get(code);
  assert.ok(!dec26SiteOffers(renewal-1).some(c=>c.id===historical.id));
  for (const now of [renewal, renewalEnd]) {
    const current = dec26SiteOffers(now).find(c=>c.id===historical.id);
    assert.ok(current,code);
    assert.deepEqual(current, {...historical,promocode:{...historical.promocode,expires:"2026-12-29T23:59:59.999+03:00"}});
    assert.equal(current.promocode.minimumOrder.value,min);
    assert.equal(current.promocode.isFirstOrderOnly,first);
    assert.equal(current.promocode.isUniversal,!first);
    assert.ok(exactDec26Offer(current,now));
    assert.ok(!exactDec26Offer(historical,now));
  }
  assert.ok(!dec26SiteOffers(renewalEnd+1).some(c=>c.id===historical.id));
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
// The rolling bundled feed may contain a later, independently reviewed KASSIR
// placement. Simulate the Dec26 view without that future post, then explicitly
// exercise the unmodified feed after the Dec28 review. Never alter production data.
const currentWidget = JSON.parse(readFileSync(new URL("../src/data/perfluence-feed.json",import.meta.url),"utf8"));
const laterKassirPost = 17655006;
const laterKassirMarker = "2RanynuCjxG";
const historicalWidget = structuredClone(currentWidget);
for (const project of historicalWidget.data) {
  if (Number(project.project?.id) !== 2533) continue;
  for (const group of project.groups ?? []) {
    if (Array.isArray(group.promocodes)) group.promocodes = group.promocodes.filter(c =>
      !(Number(c.post_id) === laterKassirPost && c.ord_marker === laterKassirMarker
        && ["NSP529","NPP1580"].includes(c.code)));
  }
}
const fixtureUrl = "https://fixture.invalid/dec26-widget";
const originalFetch = globalThis.fetch;
process.env.PERFLUENCE_WIDGET_URL=fixtureUrl;
let widget = historicalWidget;
globalThis.fetch = async (input, init) => {
  if (String(input) !== fixtureUrl) throw new Error("Unexpected network request in frozen widget test");
  return new Response(JSON.stringify(widget), {status:200,headers:{"Content-Type":"application/json"}});
};
const {getCombinedCoupons,getPerfluenceCoupons,invalidatePerfluenceRuntimeCache}=await import("../src/lib/perfluence.ts");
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
// Test the *unfiltered* rolling widget with the later review active. Keep
// the previous uniqueness assertions and independently prove no duplicate
// current KASSIR rows after renewal.
widget = currentWidget;
Date.now = () => renewal;
invalidatePerfluenceRuntimeCache();
for (const [surface,load] of [["catalog",getCombinedCoupons],["widget",getPerfluenceCoupons]]) {
  const catalog=await load();
  for (const code of ["NSP529","NPP1580"]) {
    const matches=catalog.filter(c=>c.promocode.code.trim().toUpperCase()===code);
    assert.equal(matches.length,1,surface+": renewed "+code);
    assert.equal(matches[0].affiliate.link,"https://kssr.prfl.me/sites/36bg6q?erid=2RanynuCjxG");
    assert.equal(matches[0].promocode.expires,"2027-01-26T23:59:59.999+03:00");
  }
}
globalThis.fetch=originalFetch;
console.log("Dec26: 15 canonical codes, sources, terms, cutoffs, holdouts, existing SUNLIGHT and both catalog paths PASS");
