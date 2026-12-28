import assert from "node:assert/strict";
import {dec26SiteOffers, exactDec26Offer, supersededByDec26Offer} from "../src/lib/perfluenceDec26Reconciliation.ts";
import {getReviewedDec22SitePlacements} from "../src/lib/perfluenceDec22SitePlacements.ts";
import {getKassirFeeGuideOffers} from "../src/lib/kassirArticleOffers.ts";
import {withDec16SitePlacement} from "../src/lib/perfluenceDec16SitePlacements.ts";
import {KASSIR_DEC28_REVIEW_FROM as start} from "../src/lib/kassirDec28Renewal.ts";
const expected = [
  ["NSP529",1765500609724,"https://kssr.prfl.me/sites/36bg6q?erid=2RanynuCjxG","2027-01-26T23:59:59.999+03:00",false],
  ["NPP1580",1765500617790,"https://kssr.prfl.me/sites/36bg6q?erid=2RanynuCjxG","2027-01-26T23:59:59.999+03:00",true],
  ["SHP108",17655008,"https://kassir.prfl.me/sites/85jr4y?erid=2RanynyehoJ","2027-01-04T17:59:59.999+03:00",false],
  ["LPP101",17655010,"https://kassiroz.prfl.me/sites/7e4sjp?erid=2Ranyo2cgMz","2027-01-08T17:59:59.999+03:00",false],
];
const old = [...dec26SiteOffers(start-1), ...getReviewedDec22SitePlacements(start-1)].filter(c=>c.store.slug==="kassir-ru");
const fresh = dec26SiteOffers(start).filter(c=>c.store.slug==="kassir-ru");
assert.equal(fresh.length,4);
for (const [code,id,link,expires,first] of expected) {
  const match=fresh.filter(c=>c.promocode.code===code);
  assert.equal(match.length,1,code);
  const c=match[0], past=old.find(x=>x.promocode.code===code), stop=Date.parse(expires);
  assert.ok(past); assert.notEqual(past.id,id);
  assert.equal(c.id,id); assert.equal(c.promocode.id,id);
  assert.equal(c.promocode.terms,past.promocode.terms);
  assert.equal(c.promocode.bonusName,past.promocode.bonusName);
  assert.equal(c.promocode.isFirstOrderOnly,first);
  assert.equal(c.promocode.expires,expires);
  assert.equal(c.affiliate.link,link); assert.equal(c.affiliate.landingLink,link);
  const erid=new URL(link).searchParams.get("erid");
  assert.equal(c.affiliate.ordMarker,erid); assert.match(c.affiliate.ordText,/ИНН 7841075409/);
  assert.ok(c.affiliate.ordText.endsWith(erid));
  assert.equal(exactDec26Offer(c,start),true);
  assert.equal(exactDec26Offer(c,stop),true);
  assert.equal(exactDec26Offer(c,stop+1),false);
  assert.ok(!dec26SiteOffers(stop+1).some(x=>x.promocode.code===code));
  assert.equal(exactDec26Offer(past,start),false);
  assert.ok(supersededByDec26Offer(past,stop+1));
  assert.ok(supersededByDec26Offer(c,stop+1));
  assert.equal(exactDec26Offer({...c,affiliate:{...c.affiliate,ordMarker:"wrong"}},start),false);
  assert.equal(exactDec26Offer({...c,promocode:{...c.promocode,expires:"2027-01-31"}},start),false);
}
const store={...fresh[0].store,coupons:[...old,...fresh,...fresh]};
const guide=getKassirFeeGuideOffers(store,start);
assert.deepEqual(guide.map(x=>x.promocode.code),["NPP1580","NSP529"]);
assert.ok(guide.every(c=>c.affiliate.ordMarker==="2RanynuCjxG"));
const route=withDec16SitePlacement(store,start);
assert.equal(route.coupons.filter(x=>["NSP529","NPP1580"].includes(x.promocode.code)).length,2);
assert.equal(getKassirFeeGuideOffers(store,Date.parse("2027-01-27T00:00:00+03:00")).length,0);
console.log("Dec28 KASSIR renewal: 4 exact IDs/links/ERIDs, unchanged terms, tracking and event cutoffs, stale rows, store route and guide PASS");
