import assert from "node:assert/strict";
import fs from "node:fs";
import { getArticle } from "../src/lib/articles.ts";
import { toCatalogCoupon } from "../src/lib/catalogCoupon.ts";
import { getReviewedDec24Attribution } from "../src/lib/perfluenceDec24Attribution.ts";
import { SUNLIGHT_GUIDE_SLUG, sunlightGuideOffers, sunlightGuideNextExpiry } from "../src/lib/sunlightGuideOffers.ts";

const end = Date.parse("2026-12-28T23:59:59.999+03:00");
const article = getArticle(SUNLIGHT_GUIDE_SLUG, end);
assert.ok(article);
const copy = JSON.stringify(article);
assert.doesNotMatch(copy, /pfnd82854|pfdc53396|pfd18869|pfdn87833|pfdn53615|pfs526851|pfs195416|(?:14|17|25|28) декабря/i);
assert.match(copy, /условный пример, не действующую акцию/);
assert.match(copy, /13 500 ₽/);
assert.equal(article.ctaButton.href, "/store/sunlight-ru");
assert.deepEqual(getArticle(SUNLIGHT_GUIDE_SLUG, end + 1), article, "Static editorial copy and FAQ stay equally truthful after expiry");

const expected = new Set(["pfnd82854","pfdc53396","pfd18869","pfdn87833"]);
const rows = getReviewedDec24Attribution(end).map(toCatalogCoupon);
const selected = sunlightGuideOffers(rows, end);
assert.equal(selected.length, 4);
assert.deepEqual(new Set(selected.map(c => c.promocode.code)), expected);
assert.equal(selected.filter(c => c.promocode.isFirstOrderOnly).length, 2);
assert.ok(selected.every(c => c.affiliate.link === "https://sunlight.prfl.me/sites/0r45r7?erid=2Ranyo7WVqE" &&
  c.affiliate.landingLink === c.affiliate.link && c.affiliate.ordText.includes("7731316845") &&
  c.promocode.terms.includes("Хит-цена") && c.promocode.terms.includes("подарочные карты")));
assert.equal(sunlightGuideNextExpiry(selected, end), end + 1);
assert.deepEqual(sunlightGuideOffers(rows, end + 1), [], "Even previously fetched rows must hide at exact Moscow midnight");
assert.equal(sunlightGuideNextExpiry([], end + 1), null);
assert.deepEqual(sunlightGuideOffers([...rows, ...selected], end), selected, "Duplicate IDs and codes are not rendered twice");

const sample = selected[0];
const withPromo = (p) => ({...sample,promocode:{...sample.promocode,...p}});
const withAffiliate = (a) => ({...sample,affiliate:{...sample.affiliate,...a}});
const bad = [
  null, {...sample,id:-1}, {...sample,store:{...sample.store,id:999}}, {...sample,store:{...sample.store,slug:"other"}},
  withPromo({id:-1}), withPromo({expires:"invalid"}), withPromo({expires:null}), withPromo({expires:"2026-12-24"}), withPromo({code:""}),
  withAffiliate({link:sample.affiliate.link.replace("/sites/","/smart_zakupka/")}), withAffiliate({landingLink:"https://other.invalid"}),
  withAffiliate({ordText:"Реклама. ИНН 7731316845. erid: OTHER12345"}),
  withAffiliate({ordText:"Реклама. ИНН 0000000000. erid: 2Ranyo7WVqE"}),
  withAffiliate({ordText:"erid: 2Ranyo7WVqE; 7731316845"}),
  withAffiliate({link:sample.affiliate.link+"&erid=2Ranyo7WVqE",landingLink:sample.affiliate.link+"&erid=2Ranyo7WVqE"}),
];
for (const row of bad) assert.deepEqual(sunlightGuideOffers([row], end), []);
assert.equal(sunlightGuideOffers([withPromo({expires:"2026-12-28"})], end).length, 1, "Business date-only expires at Moscow midnight");
assert.deepEqual(sunlightGuideOffers([withPromo({expires:"2026-12-28"})], end+1), []);
assert.equal(sunlightGuideOffers([{...sample, id:sample.id+99, promocode:{...sample.promocode,id:sample.id+99,code:"NEW_VERIFIED",expires:"2027-01-03"}}], end+1).length, 1, "Future valid catalog rows do not require another article edit");

// Real public scoped catalog entry point at both sides of the boundary. The
// previous response is then tested at midnight, just as a long-open tab sees it.
const savedNow = Date.now;
const savedEnv = process.env.NODE_ENV;
try {
  process.env.NODE_ENV = "production";
  const { GET } = await import("../src/app/api/catalog/search/route.ts");
  const read = async (now) => {
    Date.now = () => now;
    const response = await GET(new Request("https://promofact.ru/api/catalog/search?q=SUNLIGHT"));
    assert.equal(response.status, 200);
    return (await response.json()).coupons;
  };
  const previousCutoff = Date.parse("2026-12-26T00:00:00+03:00");
  assert.deepEqual(new Set(sunlightGuideOffers(await read(previousCutoff),previousCutoff).map(c => c.promocode.code)), expected);
  const old = await read(end);
  assert.deepEqual(new Set(sunlightGuideOffers(old,end).map(c => c.promocode.code)), new Set([...expected,"pfnd92428","pfdc64274","pfd46400","pfdn53615"]));
  assert.deepEqual(sunlightGuideOffers(old,end+1), []);
  const after = await read(end+1);
  assert.deepEqual(sunlightGuideOffers(after,end+1), []);
  // New independently authenticated Published SITE post #17671025. Its
  // four rows may not leak into December from a newer bundled feed.
  const startJan = Date.parse("2027-01-01T11:04:09+03:00");
  const endJan = Date.parse("2027-01-11T23:59:59.999+03:00");
  const linkJan = "https://sunlight.prfl.me/sites/nn17yn?erid=2RanykxeQdA";
  const january = new Map([
    ["pfjn45253", [1767102517412,1500,5000,true]], ["pfnj63573", [1767102517413,5000,30000,true]],
    ["pfj88566", [1767102517415,8000,80000,false]], ["pfjr90798", [1767102515523,1500,15000,false]],
  ]);
  const janRows = (rows, now) => sunlightGuideOffers(rows, now).filter(c => c.affiliate.link === linkJan);
  assert.deepEqual(janRows(await read(startJan-1),startJan-1), []);
  const current = await read(startJan);
  const selectedJan = janRows(current,startJan);
  assert.equal(selectedJan.length,4);
  assert.deepEqual(new Set(selectedJan.map(c=>c.promocode.code)),new Set(january.keys()));
  const { getCoupons, getPerfluenceCoupons, isApprovedPublicCouponPlacement, isPublishableWidgetOffer } = await import("../src/lib/perfluence.ts");
  for(const rows of [await getCoupons(),await getPerfluenceCoupons()]){
    const group = rows.filter(c=>c.affiliate.link===linkJan);
    assert.equal(group.length,4);
    for(const c of group){
      assert.ok(january.has(c.promocode.code));
      const [id,discount,minimum,first] = january.get(c.promocode.code);
      assert.equal(c.id,id); assert.equal(c.promocode.id,id);
      assert.equal(c.promocode.minimumOrder.value,minimum); assert.equal(c.promocode.isFirstOrderOnly,first);
      assert.equal(c.promocode.isUniversal,!first); assert.equal(c.promocode.expires,"2027-01-11T23:59:59.999+03:00");
      assert.equal(c.affiliate.ordMarker,"2RanykxeQdA"); assert.match(c.affiliate.ordText,/7731316845/);
      assert.equal(c.affiliate.landingLink,linkJan);
      assert.match(c.promocode.bonusName,new RegExp(`^Скидка ${String(discount).replace(/\B(?=(\d{3})+(?!\d))/g," ")} ₽`));
      assert.match(c.promocode.terms,/бонусными баллами.*Хит-цена/); assert.doesNotMatch(c.promocode.terms,/подарочные карты|первого уровня/i);
      assert.ok(isApprovedPublicCouponPlacement(c)); assert.ok(isPublishableWidgetOffer(c));
      const altered={...c,promocode:{...c.promocode,terms:"Непроверенные условия"}};
      assert.ok(!isApprovedPublicCouponPlacement(altered)); assert.ok(!isPublishableWidgetOffer(altered));
    }
  }
  assert.ok(!sunlightGuideOffers(current,startJan).some(c=>c.affiliate.link.includes("/0r45r7?")||c.affiliate.link.includes("/pb18wl?")));
  assert.equal(janRows(await read(endJan),endJan).length,4);
  assert.equal(sunlightGuideNextExpiry(selectedJan,endJan),endJan+1);
  assert.deepEqual(janRows(selectedJan,endJan+1),[]);
  assert.deepEqual(janRows(await read(endJan+1),endJan+1),[]);
} finally {
  Date.now = savedNow;
  if (savedEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = savedEnv;
}

// Guard the render wiring: shared static metadata/FAQ from article, no generic
// server card fallback or stored offer passed to the live island.
const page = fs.readFileSync("src/app/sovety/[slug]/page.tsx", "utf8");
const client = fs.readFileSync("src/components/SunlightGuideOffers.tsx", "utf8");
assert.match(page, /export const revalidate = false/);
assert.match(page, /const isSunlightGuide = slug === SUNLIGHT_GUIDE_SLUG/);
assert.match(page, /if \(isSunlightGuide\) return \[\]/);
assert.match(page, /isSunlightGuide && <SunlightGuideOffers \/>/);
assert.equal((page.match(/<SunlightGuideOffers/g)||[]).length,1);
assert.match(page, /description: article.description/);
assert.match(page, /mainEntity: article.faq.map/);
assert.match(client, /status: "loading"/);
assert.match(client, /\/api\/catalog\/search\?q=SUNLIGHT/);
assert.match(client, /cache: "no-store"/);
assert.match(client, /receivedAt: Date.now\(\)/);
assert.match(client, /sunlightGuideNextExpiry\(active, now\)/);
assert.match(client, /Сейчас в каталоге нет подходящих действующих предложений SUNLIGHT/);
assert.match(client, /placement="article_coupon"/);
console.log("PASS SUNLIGHT neutral copy/metadata/FAQ, live scoped API, exact site attribution, four distinct cards, stale response and Moscow expiry boundary, no generic fallback.");
