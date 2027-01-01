import assert from "node:assert/strict";
import { DEC31_WEBSITE_PAUSE_FROM as pause, isPausedWebsitePerfluenceOffer, isPausedPublisherProject, isPausedPublisherStore } from "../src/lib/publisherPauses.ts";
import { applyDec30WebsiteMetadata } from "../src/lib/perfluenceDec30Website.ts";
const projectIds = [305,2576,3611];
const witness = id => ({store:{id,slug:"example"},affiliate:{link:"https://example.prfl.me/sites/example?erid=2RanyExample"}});
assert.equal(pause,Date.parse("2026-12-31T18:00:00+03:00"));
for(const id of projectIds){
  const c=witness(id);
  assert.equal(isPausedWebsitePerfluenceOffer(c,pause-1),false);
  assert.equal(isPausedWebsitePerfluenceOffer(c,pause),true);
  assert.equal(isPausedWebsitePerfluenceOffer(c,Date.parse("2027-01-01T00:00:00+03:00")),true);
  assert.equal(isPausedWebsitePerfluenceOffer({...c,affiliate:{link:"https://example.prfl.me/smart_zakupka/example?erid=2RanyExample"}},pause),false);
  assert.equal(isPausedWebsitePerfluenceOffer({...c,affiliate:{link:"https://example.com/sites/example"}},pause),false);
  assert.equal(isPausedPublisherProject(id),false);
}
assert.equal(isPausedWebsitePerfluenceOffer(witness(2548),pause),false);
for(const slug of ["samokat","sberprime","megamarket"])assert.equal(isPausedPublisherStore(slug),false);

process.env.E2E_FIXTURES="true";
const {default: historicalDec31}=await import("./fixtures/perfluence-dec30-31-historical-projects.json",{with:{type:"json"}});
const {default: testFeed}=await import("../src/data/perfluence-feed.json",{with:{type:"json"}});
const historicalProjectIds=new Set([2548,3611,305,2576]);
const archivedProjects=historicalDec31.data.filter(x=>historicalProjectIds.has(x.project.id));
assert.equal(archivedProjects.length,historicalProjectIds.size);
testFeed.data=testFeed.data.filter(x=>!historicalProjectIds.has(x.project.id)).concat(structuredClone(archivedProjects));
const {getCombinedCoupons,getPerfluenceCoupons,getPerfluenceAuditCoupons,getStore} = await import("../src/lib/perfluence.ts");
const {GET:catalog}=await import("../src/app/api/catalog/route.ts");
const {GET:search}=await import("../src/app/api/search/route.ts");
const now=Date.now;
const isPausedSite=c=>projectIds.includes(c.store.id)&&c.affiliate.link.includes(".prfl.me/sites/");
try{
  Date.now=()=>pause-1;
  const before=await getCombinedCoupons();
  for(const id of projectIds)assert.ok(before.some(c=>c.store.id===id&&isPausedSite(c)),"active prior to pause "+id);
  const kitfort=before.find(c=>c.id===17546706);
  assert.equal(kitfort.promocode.expires,"2026-12-31T23:59:59.999+03:00");
  const wrongKitfort={...kitfort,id:99999,promocode:{...kitfort.promocode,expires:null}};
  assert.equal(applyDec30WebsiteMetadata(wrongKitfort,pause-1).promocode.expires,null);
  for(const c of before.filter(c=>c.store.id===305))assert.equal(c.promocode.expires,"2026-12-31T23:59:59.999+03:00");
  Date.now=()=>pause;
  const combined=await getCombinedCoupons();
  for(const [label, rows] of [["merged",combined],["snapshot",await getPerfluenceCoupons()],["catalog",(await (await catalog()).json()).coupons]])assert.ok(!rows.some(isPausedSite),label+" excludes paused publisher placements");
  assert.deepEqual(combined.filter(c=>!projectIds.includes(c.store.id)),before.filter(c=>!projectIds.includes(c.store.id)),"unrelated catalog unchanged");
  for(const slug of ["samokat","sberprime","megamarket"]){
    const store=await getStore(slug);
    assert.ok(!store?.coupons.some(isPausedSite),slug+" store");
  }
  const audit=await getPerfluenceAuditCoupons();
  assert.ok(audit.some(c=>c.id===17546706&&c.promocode.expires===null),"raw data and original redemptions remain unchanged");
  const found=(await (await search(new Request("https://promofact.ru/api/search?q=Самокат"))).json()).coupons;
  assert.ok(!found.some(c=>c.storeSlug==="samokat"),"no paused coupons via search");
  Date.now=()=>Date.parse("2027-01-01T00:00:00+03:00");
  assert.ok(!(await getCombinedCoupons()).some(isPausedSite),"no assumed midnight reactivation");
}finally{Date.now=now;}
console.log("Dec31 website-only publisher pause PASS");
