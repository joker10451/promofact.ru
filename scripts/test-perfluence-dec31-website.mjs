import assert from "node:assert/strict";
import {
  DEC31_REVIEW_START, reviewedDec30WebsiteOffers,
  exactDec30WebsiteOffer, supersededByDec30WebsiteOffer,
} from "../src/lib/perfluenceDec30Website.ts";
import { withDec16SitePlacement } from "../src/lib/perfluenceDec16SitePlacements.ts";
import { expiryTimestamp } from "../src/lib/couponExpiry.ts";
import { refineOffer } from "../src/lib/offerRefiner.ts";

const start = DEC31_REVIEW_START;
const mk = { project: 2548, slug: "m-kosmetik", link: "https://mgntksm1.prfl.me/sites/k46g86?erid=2Ranym1d3zt",
  marker: "2Ranym1d3zt", advertiser: "2310031475" };
const sber = { project: 2332, slug: "sberzdorovie", link: "https://sberanalizy.prfl.me/sites/9lro3f?erid=2RanymAWygx",
  marker: "2RanymAWygx", advertiser: "1197746310618", minimum: null, expiry: "2026-12-31T23:59:59.999+03:00", discount: "40%", first: false, universal: false };
const expected = [
  { id: 1764280517605, project: 2004, slug: "yandeks-apteki", code: "NOV2HWT",
    link: "https://yaapteki.prfl.me/sites/gpodfg?erid=2RanymKQuP2", marker: "2RanymKQuP2", advertiser: "9705114405",
    minimum: 1000, expiry: "2026-12-31T23:59:59.999+03:00", discount: "350 ₽", first: true, universal: false },
  { ...sber, id: 17669111001, code: "SH40284BF" },
  { ...sber, id: 17669111002, code: "SH40351A7" },  { ...mk, id: 1764022514884, code: "PK4GMWJUK", minimum: 1500, expiry: "2026-12-31T23:59:59.999+03:00", discount: "51%", first: true, universal: false },
  { ...mk, id: 1764022517788, code: "MKDFPXX17", minimum: 2500, expiry: "2026-12-31T23:59:59.999+03:00", discount: "41%", first: false, universal: false },
  { id: 17669106001, project: 2548, slug: "m-kosmetik", code: "Санта",
    link: "https://mgntksm1.prfl.me/sites/k46g86?erid=2Ranym1d3zt",
    marker: "2Ranym1d3zt", advertiser: "2310031475", minimum: 1500,
    expiry: "2027-01-05T23:59:59.999+03:00", discount: "41%", first: false, universal: true },
];
const ids = new Set(expected.map(c => c.id));
const verifiedRows = (now) => reviewedDec30WebsiteOffers(now).filter(c => ids.has(c.id));
assert.equal(verifiedRows(start - 1).length, 0);
assert.equal(verifiedRows(start).length, expected.length);

for (const e of expected) {
  const c = verifiedRows(start).find(x => x.id === e.id);
  assert.equal(c.store.id, e.project);
  assert.equal(c.store.slug, e.slug);
  assert.equal(c.promocode.code, e.code);
  assert.equal(c.promocode.expires, e.expiry);
  assert.equal(c.affiliate.link, e.link);
  assert.equal(c.affiliate.landingLink, e.link);
  assert.equal(c.affiliate.ordMarker, e.marker);
  assert.match(c.affiliate.ordText, new RegExp(e.advertiser));
  assert.deepEqual(c.promocode.minimumOrder, e.minimum===null?null:{value:e.minimum,currency:"RUB"});
  assert.equal(c.promocode.isFirstOrderOnly,e.first);
  assert.equal(c.promocode.isUniversal,e.universal);
  assert.ok(c.promocode.bonusName.includes(e.discount));
  const display=refineOffer(c.promocode.bonusName,c.promocode.terms||"",c.promocode.code,c.store.name,c.promocode.isFirstOrderOnly);
  assert.equal(display.type,e.code==="NOV2HWT"?"rub":"percent");
  assert.ok(display.discount.includes(e.discount));
  assert.ok(exactDec30WebsiteOffer(c,start));
  assert.ok(!exactDec30WebsiteOffer({...c,affiliate:{...c.affiliate,ordMarker:"2RanyWrong"}},start));
  assert.ok(supersededByDec30WebsiteOffer(c,start));
  assert.ok(!supersededByDec30WebsiteOffer(c,start-1));
  assert.ok(!supersededByDec30WebsiteOffer({...c,store:{...c.store,id:7000000}},start));
  assert.ok(!supersededByDec30WebsiteOffer({...c,affiliate:{...c.affiliate,link:"https://mgntksm1.prfl.me/sites/other?erid=2RanyOther"}},start));
  assert.ok(exactDec30WebsiteOffer(c,expiryTimestamp(e.expiry)));
  assert.ok(!exactDec30WebsiteOffer(c,expiryTimestamp(e.expiry)+1));
  assert.ok(supersededByDec30WebsiteOffer(c,expiryTimestamp(e.expiry)+1));
}
process.env.E2E_FIXTURES = "true";
const {default: historicalDec31}=await import("./fixtures/perfluence-dec30-31-historical-projects.json",{with:{type:"json"}});
const {default: testFeed}=await import("../src/data/perfluence-feed.json",{with:{type:"json"}});
const historicalProjectIds=new Set([2548,3611,305,2576]);
const archivedProjects=historicalDec31.data.filter(x=>historicalProjectIds.has(x.project.id));
assert.equal(archivedProjects.length,historicalProjectIds.size);
testFeed.data=testFeed.data.filter(x=>!historicalProjectIds.has(x.project.id)).concat(structuredClone(archivedProjects));
const { getCombinedCoupons, getPerfluenceCoupons, isApprovedPublicCouponPlacement } = await import("../src/lib/perfluence.ts");
const { GET: catalog } = await import("../src/app/api/catalog/route.ts");
const actualNow = Date.now;
try {
  Date.now = () => start - 1;
  const previous = await getCombinedCoupons();
  Date.now = () => start;
  const updated = await getCombinedCoupons();
  // The real store page invokes this legacy adapter after the catalog merge.
  // It must never overwrite the signed Dec31 row with the older Dec16 marker.
  const mkRows = updated.filter(c => c.store.slug === "m-kosmetik");
  const mkStore = { ...mkRows[0].store, coupons: mkRows };
  const pageStore = withDec16SitePlacement(mkStore, start);
  assert.deepEqual(pageStore, mkStore);
  for (const e of expected.filter(e => e.slug === "m-kosmetik")) {
    const list = pageStore.coupons.filter(c => c.promocode.code.toUpperCase() === e.code.toUpperCase());
    assert.equal(list.length, 1, "store page: " + e.code);
    assert.equal(list[0].id, e.id);
    assert.equal(list[0].affiliate.link, e.link);
    assert.equal(list[0].affiliate.ordMarker, e.marker);
  }
  const oldStore = withDec16SitePlacement(mkStore, start - 1);
  const old = oldStore.coupons.find(c => c.promocode.code === "MKDFPXX17");
  assert.equal(old.id, 17595105);
  assert.equal(old.affiliate.ordMarker, "2RanynojeWp");
  assert.ok(supersededByDec30WebsiteOffer(old, start));
  assert.deepEqual(withDec16SitePlacement({...mkStore,coupons:[old,...mkRows]}, start), mkStore);

  for (const [label, rows] of [["merged",updated],["snapshot",await getPerfluenceCoupons()],["catalog",(await (await catalog()).json()).coupons]]) {
    for (const e of expected) {
      const row = rows.filter(c => c.store.slug === e.slug && c.promocode.code.toUpperCase()===e.code.toUpperCase());
      assert.equal(row.length,1,label+":"+e.code);
      assert.equal(row[0].id,e.id);
      assert.equal(row[0].affiliate.link,e.link);
      if(label!=="catalog"){
        assert.equal(row[0].affiliate.ordMarker,e.marker);
        assert.ok(isApprovedPublicCouponPlacement(row[0]));
      }
    }
  }
  for(const oldCode of ["PK4GMWJUK","MKDFPXX17"]){
    const select=(rows)=>rows.filter(c=>c.store.slug==="m-kosmetik"&&c.promocode.code===oldCode);
    assert.ok(select(previous).length>0,oldCode+" exists before change");
    assert.equal(select(updated).length,1,oldCode+" no duplicate");
    // Source refreshes may encode the same signed Moscow 23:59 deadline at
    // minute, second or millisecond precision. Canonical exact cutoff is already
    // verified above; compare the signed minute to prove no deadline extension.
    assert.equal(Math.floor(expiryTimestamp(select(updated)[0].promocode.expires)/60000), Math.floor(expiryTimestamp(select(previous)[0].promocode.expires)/60000));
    assert.equal(select(updated)[0].affiliate.link,mk.link);
  }
  // Actual auto-import has appeared since this test was first written. Only the
  // exact four raw copies of reviewed placements may disappear at the boundary.
  const rawCopies = new Set([1766910917952, 1766911517605, 1766911117950, 176691111795103]);
  for (const id of rawCopies) assert.ok(!updated.some(c => c.id === id), "Raw reviewed duplicate must not remain: " + id);
  const unrelated=(rows)=>rows.filter(c=>!["m-kosmetik","podruzhka"].includes(c.store.slug)&&!ids.has(c.id)&&!rawCopies.has(c.id)&&c.id!==17546706);
  assert.deepEqual(unrelated(updated),unrelated(previous),"unrelated existing public offers unchanged at review boundary");
  assert.match(updated.find(c=>c.id===1764022514884).promocode.terms,/Аптека.*Финальная цена.*1500 ₽/);
  assert.equal(updated.find(c=>c.id===1764022517788).promocode.terms,"максимальная сумма скидки 1100 р");
  for(const code of ["SH40284BF","SH40351A7"]){
    const row=updated.find(c=>c.store.slug==="sberzdorovie"&&c.promocode.code===code);
    assert.ok(row);
    assert.match(row.promocode.terms,/до 40%.*зависит от лаборатории; для одной из лабораторий — 10%/);
    assert.doesNotMatch(row.promocode.terms,/Гемотест|KDL|Хеликс|Ситилаб|Инвитро/iu);
    assert.match(row.promocode.terms,/необходимо авторизоваться/);
    assert.match(row.promocode.terms,/бесплатная расшифровка результатов врачом/i);
    assert.match(row.affiliate.ordText,/Имеются противопоказания, необходима консультация специалиста/);
    assert.equal(row.promocode.customerTypeLabel,null);
  }
  Date.now=()=>Date.parse("2027-01-01T00:00:00+03:00");
  assert.ok(!(await getCombinedCoupons()).some(c=>["SH40284BF","SH40351A7"].includes(c.promocode.code)),"flash expired at Moscow midnight");
  Date.now=()=>start;
  const pickGift=(rows)=>rows.find(c=>c.id===17666208001);
  const gift=pickGift(updated);
  assert.match(gift.promocode.terms,/один из подарков, но не несколько подарков между собой/);
  assert.match(gift.promocode.terms,/1 300 ₽.*VIVIENNE SABO.*BEAUTY BOMB.*15 января/);
  assert.match(gift.promocode.terms,/2 000 ₽.*3 января/);
  assert.match(gift.promocode.terms,/1 990 ₽.*18 января/);
  assert.equal(gift.affiliate.link,pickGift(previous).affiliate.link);
  assert.equal(gift.promocode.expires,pickGift(previous).promocode.expires);
  assert.ok(exactDec30WebsiteOffer(gift,start));
  for (const [label, rows] of [["snapshot",await getPerfluenceCoupons()],["catalog",(await (await catalog()).json()).coupons]]) {
    assert.equal(pickGift(rows).promocode.terms,gift.promocode.terms,label);
  }
  Date.now=()=>Date.parse("2027-01-04T00:00:00+03:00");
  const januaryGift=pickGift(await getCombinedCoupons());
  assert.ok(januaryGift);
  assert.doesNotMatch(januaryGift.promocode.terms,/2 000 ₽|3 января/);
  assert.match(januaryGift.promocode.terms,/1 300 ₽.*1 990 ₽/);
  Date.now=()=>Date.parse("2027-01-13T00:00:00+03:00");
  assert.ok(!pickGift(await getCombinedCoupons()),"no combination with expired 30% code");
  Date.now=()=>Date.parse("2027-01-06T00:00:00+03:00");
  assert.ok(!(await getCombinedCoupons()).some(c=>c.store.slug==="m-kosmetik"&&c.promocode.code.toUpperCase()==="САНТА"));
}finally{Date.now=actualNow;}
console.log("Dec 31 verified website offers PASS");
