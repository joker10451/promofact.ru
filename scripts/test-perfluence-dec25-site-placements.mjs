import assert from "node:assert/strict";
import { getReviewedDec25SitePlacements as reviewed, isReviewedDec25SitePlacement as exact, supersededByDec25SitePlacement as supersedes } from "../src/lib/perfluenceDec25SitePlacements.ts";
import { expiryTimestamp } from "../src/lib/couponExpiry.ts";
import { isPublicPerfluenceWidgetCoupon, perfluencePlacementChannel } from "../src/lib/perfluenceAffiliateSafety.ts";
import { refineOffer } from "../src/lib/offerRefiner.ts";

const t = Date.parse("2026-12-25T14:01:00+03:00");
const end = d => `2026-12-${d}T23:59:59.999+03:00`;
assert.deepEqual(reviewed(t-1), []);
const rows = reviewed(t);
assert.equal(rows.length, 6);
const expected = [
  ["PF-SHASHLYK2O-T64QZ",17640213001,1135,"jnxxoa","travelyandex","2RanymjP94g",'Реклама. ООО "ЯНДЕКС.ВЕРТИКАЛИ", ИНН 7704340327.',25,false,null,/20%.*100 000 ₽.*01–14\.05\.2027/u,/01\.05\.2027 по 14\.05\.2027.*одно применение.*100% предоплата.*Не суммируется с баллами Яндекс Плюс/u],
  ["mxd162",17640218001,3750,"yheddd","yaflowers","2Ranymum436",'Реклама. ООО "ЯНДЕКС.ЕДА", ИНН 9705114405.',27,true,3000,/40%.*первый заказ в приложении.*3 000 ₽.*1 200 ₽/u,/приложении Яндекс Цветы.*3 000 ₽.*1 200 ₽/u],
  ["FMPE10000cbak",17640222001,4579,"jw2iec","fmart-flowers","2Ranyn1h1AU",'Реклама. ООО "ФМАРТ" ОГРН 1237700524060 г. Москва',27,false,3000,/1 000 ₽.*первый или один повторный заказ букетов от 3 000 ₽/u,/первый или один повторный заказ букетов на сайте fmart-flowers\.ru.*Не суммируется с другими промокодами и сертификатами/u],
  ["FMPE25mjwz9",17640222002,4579,"jw2iec","fmart-flowers","2Ranyn1h1AU",'Реклама. ООО "ФМАРТ" ОГРН 1237700524060 г. Москва',31,false,null,/25%.*первый или один повторный заказ.*700 ₽/u,/первый или один повторный заказ.*700 ₽/u],
  ["25DFKI3VCN",17640225001,2548,"2ykolz","mgntksm1","2RanynStnxL",'Реклама. АО "Тандер", ИНН 2310031475.',25,false,2500,/42%.*один любой заказ в Магнит Доставка от 2 500 ₽.*2 000 ₽/u,/один любой заказ в Магнит Доставка от 2 500 ₽.*2 000 ₽.*Суммируется/u],
  ["Гирлянда",17640225002,2548,"2ykolz","mgntksm1","2RanynStnxL",'Реклама. АО "Тандер", ИНН 2310031475.',29,false,1500,/41%.*каждый заказ от 1 500 ₽ на подборку М\.Косметик/u,/каждый заказ от 1 500 ₽ на подборку «Магнит», раздел М\.Косметик/u],
];
for (const [code,id,store,path,host,marker,legal,day,first,min,title,terms] of expected) {
  const c = rows.find(c => c.id === id);
  const p = c.promocode;
  assert.equal(p.code, code);
  assert.equal(c.store.id, store);
  assert.equal(c.affiliate.link, `https://${host}.prfl.me/sites/${path}?erid=${marker}`);
  assert.equal(c.affiliate.landingLink, c.affiliate.link);
  assert.equal(c.affiliate.ordMarker, marker);
  assert.equal(c.affiliate.ordText, legal + " erid: " + marker);
  assert.equal(perfluencePlacementChannel(c.affiliate.link), "website");
  assert.ok(isPublicPerfluenceWidgetCoupon(c));
  assert.equal(p.expires, end(day));
  assert.equal(p.isFirstOrderOnly, first);
  assert.equal(p.minimumOrder?.value ?? null, min);
  assert.match(p.bonusName,title);
  assert.match(p.terms,terms);
  const visible = refineOffer(p.bonusName,p.terms,p.code,c.store.name,p.isFirstOrderOnly);
  assert.equal(visible.isNoCode,false);
  assert.match(visible.discount + " " + visible.condition,title,code+" visible card headline");
  assert.match(visible.fullTerms,terms);
  const cutoff = expiryTimestamp(p.expires);
  assert.ok(reviewed(cutoff).some(x => x.id===id));
  assert.ok(!reviewed(cutoff+1).some(x => x.id===id));
  assert.ok(exact(c,t));
  assert.ok(exact(c,cutoff));
  assert.equal(exact(c,cutoff+1),false);
  assert.equal(exact({...c,promocode:{...p,terms:"different"}},t),false);
  assert.equal(exact({...c,affiliate:{...c.affiliate,ordText:"different"}},t),false);
  assert.equal(supersedes({...c,promocode:{...p,code:"unrelated"}},t),false);
  assert.equal(supersedes({...c,store:{...c.store,id:-1}},t),false);
  assert.equal(supersedes({...c,affiliate:{...c.affiliate,link:"https://other.invalid"}},t),false);
  for (const link of [c.affiliate.link, c.affiliate.link.replace("/sites/","/smart_zakupka/"), c.affiliate.link.replace(marker,"CONFLICT1234")]) {
    const raw = {...c,id:c.id+100000,affiliate:{...c.affiliate,link}};
    assert.ok(supersedes(raw,t));
    assert.ok(supersedes(raw,cutoff+1),code+" stale raw must not reappear");
    assert.equal(exact(raw,t),false);
  }
  const differentSite = {...c,affiliate:{...c.affiliate,link:c.affiliate.link.replace("/sites/"+path,"/sites/later-site-placement")}};
  assert.equal(supersedes(differentSite,t),false,"Different website place not permanently tombstoned");
  assert.equal(supersedes(differentSite,cutoff+1),false);
  assert.equal(exact(differentSite,t),false);
}
assert.equal(rows.find(c=>c.id===17640222001).promocode.customerTypeLabel,"Первый или один повторный заказ");
assert.equal(rows.find(c=>c.id===17640222002).promocode.customerTypeLabel,"Первый или один повторный заказ");

// Actual catalog merger, public fallback, and site API projection.
const originalNow=Date.now, oldEnv=process.env.NODE_ENV;
try {
  process.env.NODE_ENV="production";
  Date.now=()=>t-1;
  const { getCoupons,getPerfluenceCoupons,getPerfluenceAuditCoupons }=await import("../src/lib/perfluence.ts");
  const { GET }=await import("../src/app/api/catalog/route.ts");
  const { GET: search }=await import("../src/app/api/catalog/search/route.ts");
  const actualApi=async()=>{const r=await GET(); assert.equal(r.status,200); return (await r.json()).coupons;};
  const normalize=s=>s.trim().toUpperCase();
  const related=(list, c)=>list.filter(x=>x.store.id===c.store.id&&normalize(x.promocode.code)===normalize(c.promocode.code));
  const oldCodes=new Set(["PF-ALL2O27-CP3PS","PF-CHUDO27-ASVQH","SHARJAH26","QX7GZZ","FMPE19BZ1PR","PK4GMWJUK","MKDFPXX17"]);
  const oldIdentity=list=>list.filter(c=>oldCodes.has(normalize(c.promocode.code))).map(c=>[c.id,c.promocode.code,c.affiliate.link,c.affiliate.ordText]).sort();
  const before=oldIdentity(await getCoupons());
  assert.ok(before.length >= 5, "baseline contains independently published older offers");
  Date.now=()=>t;
  const assertCurrent=(list,now)=>{
    for (const c of rows) {
      const match=related(list,c);
      const shouldExist=now <= expiryTimestamp(c.promocode.expires);
      assert.equal(match.length,shouldExist?1:0,c.promocode.code);
      if (shouldExist) {
        assert.equal(match[0].id,c.id);
        assert.equal(match[0].affiliate.link,c.affiliate.link);
        assert.equal(match[0].affiliate.landingLink,c.affiliate.landingLink);
        assert.equal(match[0].affiliate.ordText,c.affiliate.ordText);
        assert.equal(match[0].promocode.expires,c.promocode.expires);
        assert.equal(match[0].promocode.bonusName,c.promocode.bonusName);
      }
    }
  };
  assert.deepEqual(oldIdentity(await getCoupons()),before,"Old published offers must preserve original attribution");
  for (const list of [await getCoupons(),await getPerfluenceCoupons(),await actualApi()]) assertCurrent(list,t);
  const rawBefore=JSON.stringify(await getPerfluenceAuditCoupons());
  for (const c of rows) {
    const r=await search(new Request("https://promofact.invalid/api/catalog/search?q="+encodeURIComponent(c.promocode.code)));
    assert.equal(r.status,200);
    const match=related((await r.json()).coupons,c);
    assert.equal(match.length,1);
    assert.equal(match[0].affiliate.ordText,c.affiliate.ordText);
    assert.equal(match[0].affiliate.link,c.affiliate.link);
  }
  for(const day of [25,27,29,31]){
    for (const now of [Date.parse(end(day)),Date.parse(end(day))+1]){
      Date.now=()=>now;
      for(const list of [await getCoupons(),await getPerfluenceCoupons(),await actualApi()]) assertCurrent(list,now);
    }
  }
  Date.now=()=>t;
  assert.equal(JSON.stringify(await getPerfluenceAuditCoupons()),rawBefore,"Never mutate raw diagnostic feed");
} finally {
  Date.now=originalNow;
  if (oldEnv===undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV=oldEnv;
}
console.log("PASS Dec25: six exact website placements, caps, audience, site-only ERID identity, visible card text, +1ms Moscow cutoffs, merged/fallback/API/scoped search and historic offer preservation.");
