import assert from "node:assert/strict";
import {getPerekrestokJan02Offers as offers, isExactPerekrestokJan02Offer as exact,
  isPerekrestokJan02Candidate as candidate, PEREKRESTOK_JAN02_START as start,
  PEREKRESTOK_JAN02_LINK as link, PEREKRESTOK_JAN02_ERID as erid} from "../src/lib/perfluencePerekrestokJan02.ts";
import {isPausedWebsitePerfluenceOffer as paused, isPausedPublisherStore, isPausedPublisherProject} from "../src/lib/publisherPauses.ts";
import {exactDec30WebsiteOffer, reviewedDec30WebsiteOffers, supersededByDec30WebsiteOffer} from "../src/lib/perfluenceDec30Website.ts";
import {isPublicPerfluenceWidgetCoupon} from "../src/lib/perfluenceAffiliateSafety.ts";

const end17=Date.parse("2027-01-17T23:59:59.999+03:00");
const end31=Date.parse("2027-01-31T23:59:59.999+03:00");
const expected=[
 ["229kjx3au",1000,end17,null,/99%.*Готовая еда/],
 ["227wwe79a",1500,end31,"Волгоград, Сочи, Екатеринбург, Самара, Нижний Новгород, Тула, Курск",/650 ₽/],
 ["226qubzbd",1500,end31,null,/40%/],
 ["2280f5gge",1200,end31,null,/300 ₽/],
];
assert.equal(start, Date.parse("2027-01-02T12:00:00+03:00"));
assert.deepEqual(offers(start-1),[]);
assert.equal(offers(start).length,4);
assert.equal(offers(end17).length,4);
assert.equal(offers(end17+1).length,3);
assert.equal(offers(end31).length,3);
assert.equal(offers(end31+1).length,0);
assert.equal(link,"https://perekrestok.prfl.me/sites/nmpewc?erid=2RanykwARLp");
assert.equal(erid,"2RanykwARLp");
for (let i=0;i<expected.length;i++){
  const c=offers(start)[i], [code,min,end,region,benefit]=expected[i];
  assert.equal(c.id,17671019001+i);assert.equal(c.promocode.id,c.id);
  assert.equal(c.store.id,4328);assert.equal(c.store.slug,"perekrestok-dostavka");
  assert.equal(c.promocode.code,code);assert.equal(c.promocode.minimumOrder.value,min);
  assert.equal(c.promocode.region,region);assert.match(c.promocode.bonusName,benefit);
  assert.match(c.promocode.terms,/не заказывали в доставке более года/);
  assert.equal(c.promocode.isFirstOrderOnly,false);assert.equal(c.promocode.isUniversal,false);
  assert.equal(Date.parse(c.promocode.expires),end);
  assert.equal(c.affiliate.link,link);assert.equal(c.affiliate.landingLink,link);
  assert.equal(c.affiliate.ordMarker,erid);
  assert.equal(c.affiliate.ordText,'Реклама. ООО "ИКС 5 ДИДЖИТАЛ", ИНН 9722010808 erid: 2RanykwARLp');
  assert.ok(isPublicPerfluenceWidgetCoupon(c));assert.ok(exact(c,start));assert.ok(candidate(c));
  assert.ok(paused(c,start-1));assert.ok(!paused(c,start));assert.ok(paused(c,end+1));
  assert.ok(exactDec30WebsiteOffer(c,start));
  assert.ok(supersededByDec30WebsiteOffer(c,start));
  for (const altered of [
    {...c,id:c.id+500},
    {...c,promocode:{...c.promocode,code:"OLDHISTORICAL"}},
    {...c,promocode:{...c.promocode,terms:"Не подтверждено"}},
    {...c,promocode:{...c.promocode,region:"Москва"}},
    {...c,promocode:{...c.promocode,expires:"2027-12-31"}},
    {...c,promocode:{...c.promocode,minimumOrder:{value:1,currency:"RUB"}}},
    {...c,affiliate:{...c.affiliate,ordMarker:"OTHER"}},
    {...c,affiliate:{...c.affiliate,ordText:"Реклама. erid: "+erid}},
    {...c,affiliate:{...c.affiliate,landingLink:"https://perekrestok.prfl.me/smart_zakupka/other"}},
    {...c,affiliate:{...c.affiliate,link:"https://perekrestok.prfl.me/smart_zakupka/other"}},
    {...c,extraLinks:[{title:"extra",link:"https://example.test/"}]},
  ]) {assert.ok(!exact(altered,start));assert.ok(paused(altered,start));}
}
const old={...offers(start)[0],id:99,promocode:{...offers(start)[0].promocode,id:99,code:"OLDHISTORICAL"}};
assert.ok(paused(old,start));
assert.ok(isPausedPublisherStore("winlab"));
assert.equal(isPausedPublisherProject(4328),false); // existing website-specific gate unchanged
const c=offers(start)[0];
assert.ok(!exact({...c,store:{...c.store,id:4575,slug:"carely"}},start));
assert.ok(!exact({...c,store:{...c.store,id:2004,slug:"yandeks-apteki"}},start));
assert.ok(!exact({...c,store:{...c.store,id:1409,slug:"winlab"}},start));
const review=reviewedDec30WebsiteOffers(start).filter(x=>x.store.id===4328);
assert.equal(review.length,4);

process.env.E2E_FIXTURES="true";
const oldTime=Date.now;
try {
  const {getCoupons,getPerfluenceCoupons,getStore,isPublishableWidgetOffer,isApprovedPublicCouponPlacement}=await import("../src/lib/perfluence.ts");
  Date.now=()=>start-1;
  for(const rows of [await getCoupons(),await getPerfluenceCoupons()])assert.equal(rows.filter(c=>c.store.id===4328).length,0);
  Date.now=()=>start;
  for(const rows of [await getCoupons(),await getPerfluenceCoupons(),(await getStore("perekrestok-dostavka")).coupons]){
    const active=rows.filter(c=>c.store.id===4328);
    assert.deepEqual(active.map(c=>c.promocode.code).sort(),expected.map(x=>x[0]).sort());
    for(const c of active){assert.ok(exact(c,start));assert.ok(isPublishableWidgetOffer(c));assert.ok(isApprovedPublicCouponPlacement(c));}
  }
  Date.now=()=>end17+1;
  assert.equal((await getCoupons()).filter(c=>c.store.id===4328).length,3);
  Date.now=()=>end31+1;
  assert.equal((await getCoupons()).filter(c=>c.store.id===4328).length,0);
} finally { Date.now=oldTime; }
console.log("PASS exact SITE #17671019 review, dates, returning-customer scope, seven-city restriction, old/TG/foreign placements suppressed, public catalog and snapshot");
