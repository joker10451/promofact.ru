import assert from "node:assert/strict";
import { getReviewedPublishedRecovery as recovery, isReviewedPublishedRecovery as exact, supersededByPublishedRecovery as supersedes } from "../src/lib/perfluenceDec25PublishedRecovery.ts";
import { expiryTimestamp } from "../src/lib/couponExpiry.ts";
import { refineOffer } from "../src/lib/offerRefiner.ts";
const start=Date.parse("2026-12-25T15:27:00+03:00");
const end=day=>`2026-12-${day}T23:59:59.999+03:00`;
assert.deepEqual(recovery([],start-1),[]);
const rows=recovery([],start);
assert.equal(rows.length,4);
const expected=[
  [17626795,3161,"",29,40000,false,"https://avito.prfl.me/sites/sh1ilg?erid=2RanynQ1BRW",'Реклама. ООО "КЕХ еКоммерц", ИНН 7710668349, ОГРН 5077746422859 erid: 2RanynQ1BRW',/5 000 ₽.*одно первое или повторное оплаченное бронирование жилья от 40 000 ₽/u],
  [17540776001,1977,"SPTB1068",31,5499,false,"https://vipfish1.prfl.me/sites/uhb8g1?erid=2RanykqA4ya","Реклама. ООО «КЕЙТЕРИНГ-РЕНТ», ИНН 7804597213. erid: 2RanykqA4ya",/15%.*каждом заказе от 5 499 ₽/u],
  [17540776002,1977,"УГОРЬ549",31,3999,false,"https://vipfish1.prfl.me/sites/uhb8g1?erid=2RanykqA4ya","Реклама. ООО «КЕЙТЕРИНГ-РЕНТ», ИНН 7804597213. erid: 2RanykqA4ya",/Запечённый ролл «Угорь» в подарок при каждом заказе от 3 999 ₽/u],
  [17540776003,1977,"ТЕМПУРА291",31,2999,true,"https://vipfish1.prfl.me/sites/uhb8g1?erid=2RanykqA4ya","Реклама. ООО «КЕЙТЕРИНГ-РЕНТ», ИНН 7804597213. erid: 2RanykqA4ya",/креветкой темпура и соусом манго в подарок при первом заказе от 2 999 ₽/u],
];
for(const [id,project,code,day,min,first,link,legal,headline] of expected){
  const c=rows.find(x=>x.id===id),p=c.promocode;
  assert.equal(c.store.id,project);assert.equal(p.code,code);assert.equal(p.id,id);
  assert.equal(p.expires,end(day));assert.equal(p.minimumOrder.value,min);assert.equal(p.isFirstOrderOnly,first);
  assert.equal(c.affiliate.link,link);assert.equal(c.affiliate.landingLink,link);assert.equal(c.affiliate.ordText,legal);
  assert.equal(c.affiliate.ordMarker,new URL(link).searchParams.get("erid"));
  const visible=refineOffer(p.bonusName,p.terms,p.code,c.store.name,p.isFirstOrderOnly);
  assert.equal(visible.isNoCode,code==="");assert.match((visible.discount+" "+visible.condition).replace(/На первый заказ/u,"при первом заказе"),headline);
  assert.match(p.bonusName,headline);assert.ok(exact(c,start));
  assert.ok(recovery([],expiryTimestamp(p.expires)).some(x=>x.id===id));
  assert.ok(!recovery([],expiryTimestamp(p.expires)+1).some(x=>x.id===id));
  assert.ok(supersedes(c,expiryTimestamp(p.expires)+1));
  assert.equal(exact({...c,affiliate:{...c.affiliate,ordText:"wrong"}},start),false);
  assert.equal(supersedes({...c,affiliate:{...c.affiliate,link:link.replace(/\/sites\/[^?]+/,"/sites/different")}},start),false);
  if(project===1977){const tg={...c,id:id+100,affiliate:{...c.affiliate,link:"https://vipfish1.prfl.me/smart_zakupka/ny6255?erid=2RanykKurGU"}};assert.ok(supersedes(tg,start));assert.equal(exact(tg,start),false);}
}
const avito=rows[0];assert.match(avito.promocode.terms,/23 по 29 декабря.*автоматически, промокод не нужен.*суммируется.*чат поддержки/u);
assert.equal(supersedes({...avito,id:17536308},start),false);
assert.equal(supersedes({...avito,promocode:{...avito.promocode,code:"OTHER"}},start),false);
for(const code of ["FRESH2340","ЛАЙМ291"])assert.equal(supersedes({...rows[1],promocode:{...rows[1].promocode,code}},start),false);
const cut="2026-12-26T12:00:00+03:00";
const rawAvito={...avito,promocode:{...avito.promocode,expires:cut}};
assert.equal(recovery([rawAvito],start)[0].promocode.expires,cut);
assert.ok(!recovery([rawAvito],Date.parse(cut)+1).some(c=>c.id===avito.id));
assert.ok(!recovery([{...rawAvito,promocode:{...rawAvito.promocode,expires:"bad"}}],start).some(c=>c.id===avito.id));
const prevNow=Date.now,prevEnv=process.env.NODE_ENV;
try{
  process.env.NODE_ENV="production";Date.now=()=>start-1;
  const {getCoupons,getPerfluenceCoupons,getPerfluenceAuditCoupons}=await import("../src/lib/perfluence.ts");
  const {GET}=await import("../src/app/api/catalog/route.ts");
  const {GET:search}=await import("../src/app/api/catalog/search/route.ts");
  const related=(list,c)=>list.filter(x=>x.store.id===c.store.id&&(c.promocode.code?x.promocode.code.toUpperCase()===c.promocode.code:x.id===c.id));
  const stable=(list)=>list.filter(x=>[1977202612042,1977202612043,17536308,17536309].includes(x.id)).map(c=>[c.id,c.promocode.code,c.affiliate.link,c.affiliate.ordText]).sort();
  const baseline=stable(await getCoupons());assert.ok(baseline.length>=2);
  const rawBefore=JSON.stringify(await getPerfluenceAuditCoupons());
  Date.now=()=>start;
  for(const list of [await getCoupons(),await getPerfluenceCoupons(),(await (await GET()).json()).coupons])for(const c of rows){const a=related(list,c);assert.equal(a.length,1,c.promocode.code||"Avito");assert.equal(a[0].id,c.id);assert.equal(a[0].affiliate.link,c.affiliate.link);assert.equal(a[0].promocode.expires,c.promocode.expires);assert.equal(a[0].affiliate.ordText,c.affiliate.ordText);}
  assert.deepEqual(stable(await getCoupons()),baseline);
  for(const c of rows.slice(1)){const r=await search(new Request("https://promofact.invalid/api/catalog/search?q="+encodeURIComponent(c.promocode.code)));assert.equal(r.status,200);const j=await r.json();assert.ok(j.coupons.some(x=>x.id===c.id));}
  Date.now=()=>Date.parse(end(29))+1;assert.ok(!(await getCoupons()).some(c=>c.id===avito.id));
  Date.now=()=>Date.parse(end(31))+1;
  for(const list of [await getCoupons(),await getPerfluenceCoupons()])for(const c of rows)assert.equal(related(list,c).length,0,c.promocode.code||"Avito");
  assert.equal(JSON.stringify(await getPerfluenceAuditCoupons()),rawBefore);
}finally{Date.now=prevNow;if(prevEnv===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=prevEnv;}
console.log("PASS: four Published website recoveries, exact source/legal, no-code Avito, corrected fish terms, API/search/expiry and raw preservation");
