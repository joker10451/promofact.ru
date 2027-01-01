import assert from "node:assert/strict";
import {getReviewedPublishedRecovery as fish, isReviewedPublishedRecovery as exactFish} from "../src/lib/perfluenceDec25PublishedRecovery.ts";
import {getReviewedDec24Attribution as vkus, isReviewedDec24Attribution as exactVkus} from "../src/lib/perfluenceDec24Attribution.ts";

const start=Date.parse("2027-01-01T18:33:00+03:00");
const end=Date.parse("2027-01-02T23:59:59.999+03:00");
const ids=[17540776001,17540776002,17540776003,17536324002];
const expected=[
  ["SPTB1068",5499,false,"2RanykqA4ya","https://vipfish1.prfl.me/sites/uhb8g1","Санкт-Петербург"],
  ["УГОРЬ549",3999,false,"2RanykqA4ya","https://vipfish1.prfl.me/sites/uhb8g1","Санкт-Петербург"],
  ["ТЕМПУРА291",2999,true,"2RanykqA4ya","https://vipfish1.prfl.me/sites/uhb8g1","Санкт-Петербург"],
  ["35VEM5EY",2500,true,"2RanyoADg4k","https://vksvl.prfl.me/sites/2q5xu9","RU"],
];
const rows=now=>[...fish([],now),...vkus(now)].filter(c=>ids.includes(c.id));
assert.equal(rows(start-1).length,0);
assert.equal(rows(start).length,4);
assert.equal(rows(end).length,4);
assert.equal(rows(end+1).length,0);
for(let i=0;i<ids.length;i++){
  const c=rows(start).find(x=>x.id===ids[i]); const [code,min,first,marker,path,region]=expected[i];
  assert.equal(c.promocode.code,code); assert.equal(c.promocode.id,c.id);
  assert.equal(c.promocode.minimumOrder.value,min); assert.equal(c.promocode.isFirstOrderOnly,first);
  assert.equal(c.promocode.region,region); assert.equal(c.affiliate.ordMarker,marker);
  assert.equal(c.affiliate.link,path+"?erid="+marker); assert.equal(c.affiliate.landingLink,c.affiliate.link);
  assert.equal(Date.parse(c.promocode.expires),end);
  const exact=i===3?exactVkus:exactFish; assert.ok(exact(c,start)); assert.ok(!exact(c,end+1));
  assert.ok(!exact({...c,affiliate:{...c.affiliate,ordMarker:"UNAUTHORIZED"}},start));
  if(i===3){
    for(const changes of [{terms:"Непроверенные условия"},{bonusName:"Другая скидка"},{isFirstOrderOnly:false},{minimumOrder:{...c.promocode.minimumOrder,value:1}}])
      assert.ok(!exact({...c,promocode:{...c.promocode,...changes}},start));
  }
}
const old=Date.now;
try {
 Date.now=()=>start;
 const {getCoupons,getPerfluenceCoupons}=await import("../src/lib/perfluence.ts");
 for(const list of [await getCoupons(),await getPerfluenceCoupons()]){
  for(let i=0;i<4;i++){const c=list.filter(x=>x.promocode.code===expected[i][0]);assert.equal(c.length,1);assert.equal(c[0].id,ids[i]);assert.equal(Date.parse(c[0].promocode.expires),end)}
  assert.ok(!list.some(c=>c.store.id===1483&&["RIDE87","EXTRA87","TRIP87","AGAIN18"].includes(c.promocode.code)));
  assert.ok(!list.some(c=>c.store.id===2417&&c.promocode.code==="DVL351"));
 }
 Date.now=()=>end+1;assert.ok(!(await getCoupons()).some(c=>ids.includes(c.id)));
}finally{Date.now=old}
console.log("PASS 4 exact January SITE rows, temporal gates, catalog/snapshot, no duplicate; generic Citydrive and conflicting Food Band remain held");
