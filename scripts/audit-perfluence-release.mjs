/**
 * Offline, reproducible release gate for the bundled Perfluence feed.
 * This does not assert that a code works at checkout or that live Perfluence
 * and Supabase currently contain the same records.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { register } from "node:module";
import { pathToFileURL } from "node:url";

register("./scripts/ts-loader.mjs", pathToFileURL("./"));

const { parsePayload, getPerfluenceCoupons, isPerfluenceConfigured,
  isApprovedPublicCouponPlacement } = await import("../src/lib/perfluence.ts");
const { isPublicPerfluenceWidgetCoupon } =
  await import("../src/lib/perfluenceAffiliateSafety.ts");
const { withoutPausedPublisherOffers, isPausedWebsitePerfluenceOffer } =
  await import("../src/lib/publisherPauses.ts");
const { isApprovedOct16PublisherOffer } =
  await import("../src/lib/perfluenceOct16Offers.ts");
const { isApprovedOct18WebsitePlacement } =
  await import("../src/lib/perfluenceOct18Scheduled.ts");
const { isCouponActive } = await import("../src/lib/couponExpiry.ts");
const { carriesOverduePlacement, isExhaustedCode } = await import("../src/lib/overduePlacements.ts");

// Independently enumerate the only authenticated website-post additions to
// this public fallback snapshot (publisher account 3074542, 24–25 Dec).
// Do NOT derive expected rows from a production reviewed-placement helper: an
// unexpected synthetic identity must fail the full parity check below.
// Date-only tracking deadline uses the preceding day's last instant, not
// the end of the unspecified deadline day. SUNLIGHT expiry is exact.
const now = Date.now();
const reviewedGroups = [
  now < Date.parse("2026-12-24T21:31:23+03:00") ?
    [2417, "food-band", 17629172, "https://foodbandru.prfl.me/sites/77rpnv", "2Ranym4eiB6", "7743486432",
      [["DVJ352", "2027-01-21"], ["DVV6", "2027-01-10"], ["DVD351", "2027-01-21"], ["DVF351", "2027-01-21"],
        ["DVG350", "2027-01-21"], ["DVA351", "2027-01-21"], ["DVB351", "2027-01-21"], ["DVS350", "2027-01-21"]]] :
    [2417, "food-band", 17637023, "https://foodbandru.prfl.me/sites/tp4cml", "2RanyoJ292t", "7743486432",
      [["DVJ352", "2027-01-22"], ["DVV6", "2027-01-10"], ["DVD351", "2027-01-22"], ["DVF351", "2027-01-22"],
        ["DVG350", "2027-01-22"], ["DVA351", "2027-01-22"], ["DVB351", "2027-01-22"], ["DVS350", "2027-01-22"]]],
  [1100, "sunlight-ru", 17626751, "https://sunlight.prfl.me/sites/0r45r7", "2Ranyo7WVqE", "7731316845",
    [["pfnd82854", "2026-12-28"], ["pfdc53396", "2026-12-28"], ["pfd18869", "2026-12-28"], ["pfdn87833", "2026-12-28"]]],
  [1341, "vkusvill-dostavka", 17606769, "https://vksvl.prfl.me/sites/v1ru4d", "2Ranyo4Q812", "1217700253671",
    [["VSTCLCZ", "2027-01-16"], ["VSYGG5G", "2027-01-16"], ["VSDJR76", "2027-01-16"]]],
  [1341, "vkusvill-dostavka", 17536324, "https://vksvl.prfl.me/sites/2q5xu9", "2RanyoADg4k", "1217700253671",
    [["30V8RX3X", "2027-01-02"]]],
];
// Four new authenticated site placements scheduled on 25 Dec; no tracking
// date shown, so the independently verified nominal cutoffs govern all six.
const reviewedDec25Start = Date.parse("2026-12-25T14:01:00+03:00");
const reviewedDec25Groups = [
  [1135, "yandeks-puteshestviya", 17640213, "https://travelyandex.prfl.me/sites/jnxxoa", "2RanymjP94g", "7704340327",
    [["PF-SHASHLYK2O-T64QZ", "2026-12-25"]]],
  [3750, "yandeks-tsvety", 17640218, "https://yaflowers.prfl.me/sites/yheddd", "2Ranymum436", "9705114405",
    [["mxd162", "2026-12-27"]]],
  [4579, "fmart", 17640222, "https://fmart-flowers.prfl.me/sites/jw2iec", "2Ranyn1h1AU", "1237700524060",
    [["FMPE10000cbak", "2026-12-27"], ["FMPE25mjwz9", "2026-12-31"]]],
  [2548, "m-kosmetik", 17640225, "https://mgntksm1.prfl.me/sites/2ykolz", "2RanynStnxL", "2310031475",
    [["25DFKI3VCN", "2026-12-25"], ["Гирлянда", "2026-12-29"]]],
];
const reviewedDec26Start = Date.parse("2026-12-26T14:30:00+03:00");
if (now >= reviewedDec26Start) reviewedDec25Groups.push(
  [1135, "yandeks-puteshestviya", 17645277, "https://travelyandex.prfl.me/sites/mkixbj", "2Ranynhdy7A", "7704340327",
    [["PF-ZAGAR2O-VL9AA", "2026-12-27"]]]
);
if (now >= reviewedDec25Start) reviewedGroups.push(...reviewedDec25Groups);
// Independently exclude known exact source copies from raw widget parity:
// identical canonical rows must not count twice, and a conflicting marker on
// the same known path is not a new legitimate placement. Separate website
// paths or other project codes remain in the full ordinary parity check.
function isKnownDec25SourceCopy(c) {
  if (now < reviewedDec25Start) return false;
  const group = reviewedDec25Groups.find(([project,slug,,,,,codes]) =>
    c.store.id === project && c.store.slug === slug &&
    codes.some(([code]) => code.toUpperCase() === c.promocode.code.trim().toUpperCase()));
  if (!group) return false;
  try {
    const actual = new URL(c.affiliate.link);
    const known = new URL(group[3]);
    const partner = actual.protocol === "https:" && !actual.username && !actual.password &&
      !actual.port && (actual.hostname === "prfl.me" || actual.hostname.endsWith(".prfl.me"));
    if (!partner) return false;
    const channel = decodeURIComponent(actual.pathname).split("/").filter(Boolean)[0]?.toLowerCase();
    return channel === "smart_zakupka" ||
      (actual.origin === known.origin && actual.pathname === known.pathname);
  } catch { return false; }
}
const reviewedExpected = reviewedGroups.flatMap(([project, slug, post, url, marker, organization, codes]) => codes.map(([code, date], idx) => {
  const link = url + "?erid=" + marker;
  return { id: post * 1000 + idx + 1, store: { id: project, slug },
    promocode: { code, expires: date + "T23:59:59.999+03:00" },
    affiliate: { link, landingLink: link, ordMarker: marker, ordText: "Реклама. " + organization + " erid: " + marker },
    organization };
}));
assert.equal(reviewedExpected.length, now >= reviewedDec26Start ? 23 : now >= reviewedDec25Start ? 22 : 16);
// Four previously Published site placements recovered on 25 Dec after the
// Telegram queue cleanup; Avito has a genuine no-code landing with its original post ID.
const recoveryStart = Date.parse("2026-12-25T15:27:00+03:00");
const jan01ReReview = Date.parse("2027-01-01T18:33:00+03:00");
const fishReviewedEnd = now >= jan01ReReview ? "2027-01-02" : "2026-12-31";
const recoveredRows = [
  [17626795,3161,"avito-puteshestviya","", "2026-12-29", "https://avito.prfl.me/sites/sh1ilg", "2RanynQ1BRW", 'ООО "КЕХ еКоммерц", ИНН 7710668349, ОГРН 5077746422859'],
  [17540776001,1977,"vazhnaya-ryba","SPTB1068", fishReviewedEnd, "https://vipfish1.prfl.me/sites/uhb8g1", "2RanykqA4ya", "ООО «КЕЙТЕРИНГ-РЕНТ», ИНН 7804597213."],
  [17540776002,1977,"vazhnaya-ryba","УГОРЬ549", fishReviewedEnd, "https://vipfish1.prfl.me/sites/uhb8g1", "2RanykqA4ya", "ООО «КЕЙТЕРИНГ-РЕНТ», ИНН 7804597213."],
  [17540776003,1977,"vazhnaya-ryba","ТЕМПУРА291", fishReviewedEnd, "https://vipfish1.prfl.me/sites/uhb8g1", "2RanykqA4ya", "ООО «КЕЙТЕРИНГ-РЕНТ», ИНН 7804597213."],
];
if (now >= recoveryStart) reviewedExpected.push(...recoveredRows.map(([id, project, slug, code, date, path, marker, organization]) => {
  const link=path+"?erid="+marker;
  return { id, store:{ id:project,slug }, promocode:{ code,expires:date+"T23:59:59.999+03:00" },
    affiliate:{ link,landingLink:link,ordMarker:marker,ordText:"Реклама. "+organization+" erid: "+marker }, organization };
}));
if (now >= jan01ReReview) reviewedExpected.push({ id:17536324002, store:{ id:1341,slug:"vkusvill-dostavka" },
  promocode:{ code:"35VEM5EY",expires:"2027-01-02T23:59:59.999+03:00" },
  affiliate:{ link:"https://vksvl.prfl.me/sites/2q5xu9?erid=2RanyoADg4k",landingLink:"https://vksvl.prfl.me/sites/2q5xu9?erid=2RanyoADg4k",ordMarker:"2RanyoADg4k",ordText:"Реклама. АО ВкусВилл, ОГРН 1217700253671. Подробности на сайте vkusvill.ru. erid: 2RanyoADg4k" },organization:"1217700253671" });
function isKnownRecoveryCopy(c) {
  if (now < recoveryStart) return false;
  const row = recoveredRows.find(([id, project, slug, code]) => c.store.id===project && c.store.slug===slug &&
    c.promocode.code.trim().toUpperCase()===code && (project!==3161 || c.id===id));
  if (!row) return false;
  try {
    const actual=new URL(c.affiliate.link), known=new URL(row[5]);
    if (actual.protocol!=="https:" || actual.username || actual.password || actual.port || actual.origin!==known.origin) return false;
    return actual.pathname===known.pathname || (row[1]===1977 && decodeURIComponent(actual.pathname).split("/").filter(Boolean)[0]?.toLowerCase()==="smart_zakupka");
  } catch { return false; }
}
// Independent, enumerated evidence for the 26 Dec cross-source reconciliation.
const reconcileStart = Date.parse("2026-12-26T17:33:00+03:00");
const kassirRenewed = now >= Date.parse("2026-12-28T15:10:00+03:00");
const reconcileGroups = [
  kassirRenewed
    ? [2533,"kassir-ru",17655006,"https://kssr.prfl.me/sites/36bg6q","2RanynuCjxG","7841075409",[[9724,"NSP529","2027-01-26"],[17790,"NPP1580","2027-01-26"]]]
    : [2533,"kassir-ru",17595106,"https://kssr.prfl.me/sites/jc8ldt","2Ranynrhd5W","7841075409",[[9724,"NSP529","2027-01-14"],[17790,"NPP1580","2027-01-14"]]],
  [2233,"yandex-plus",17536346,"https://yaplus45.prfl.me/sites/iureo3","2RanykQ7M7S","7736207543",[[17109,"7WLYFFLU9K","2027-01-02"]]],
  [223201,"yandex-knigi",17536349,"https://yabooks45.prfl.me/sites/f6lrik","2RanykT5Kg8","7736207543",[[17110,"76P8XXT9AP","2027-01-02"]]],
  [1100,"sunlight-ru",17626751,"https://sunlight.prfl.me/sites/0r45r7","2Ranyo7WVqE","7731316845",[[17413,"pfnd92428","2026-12-28"],[15523,"pfdc64274","2026-12-28"],[17415,"pfd46400","2026-12-28"],[17412,"pfdn53615","2026-12-28"]]],
  [3611,"megamarket",17575270,"https://megamarket1.prfl.me/sites/iheob7","2RanykRe2n8","1167746803180",[[17744,"LAPKI20","2026-12-31"]]],
  [4176,"poizon",17625713,"https://poizon.prfl.me/sites/d5p6i7","2Ranymxi1vk","9909735626",[[15107,"PERFD8O7X","2027-01-30"]]],
  [4338,"geltek",17530369,"https://geltek.prfl.me/sites/mykw8n","2RanynaSRvC","7729523682",[[17067,"WOW-L6DH","2026-12-31"]]],
  [1102,"elementaree",17594968,"https://elementaree.prfl.me/sites/lby4i0","2RanynSxp8C","7724417578",[[10029,"leam99","2027-01-14"],[15067,"NY27_CB3","2026-12-30"]]],
  [2451,"sberzdorovie",17597329,"https://docdoc.prfl.me/sites/9nubve","2RanynhJ95v","9710011437",[[14533,"SH500perf-sale434","2027-01-14"]]],
  [4447,"carte-blanche",17643077,"https://carteblanche.prfl.me/sites/irgurs","2Ranym7ZL9i","7743238687",[[16114,"YC3CDA841698","2026-12-26"]]],
  [3468,"sberzdorovie",0,"https://sberanalizy.prfl.me/sites/n15pye","2Ranym67gwE","1197746310618",[[2026122209,"PERPREGA309361","2027-01-20"]]],
];
if (now >= reconcileStart) for (const [id,slug,post,url,marker,organization,rows] of reconcileGroups) {
  const link=url+"?erid="+marker;
  for (const [bonus,code,date] of rows) reviewedExpected.push({
    id:post*100000+bonus,store:{id,slug},promocode:{code,expires:date+"T23:59:59.999+03:00"},
    affiliate:{link,landingLink:link,ordMarker:marker,ordText:"Реклама. "+organization+" erid: "+marker},organization
  });
}
if (kassirRenewed) for (const [id,code,url,marker,expires] of [
  [17655008,"SHP108","https://kassir.prfl.me/sites/85jr4y","2RanynyehoJ","2027-01-04T17:59:59.999+03:00"],
  [17655010,"LPP101","https://kassiroz.prfl.me/sites/7e4sjp","2Ranyo2cgMz","2027-01-08T17:59:59.999+03:00"],
]) {
  const link=url+"?erid="+marker, organization="7841075409";
  reviewedExpected.push({id,store:{id:2533,slug:"kassir-ru"},promocode:{code,expires},
    affiliate:{link,landingLink:link,ordMarker:marker,ordText:"Реклама. "+organization+" erid: "+marker},organization});
}
// Samokat #17654997: exact four observed website identities, independently
// pinned here so the public fallback cannot silently add/change a promotion.
const samokatStart = Date.parse("2026-12-28T00:00:00+03:00");
const samokatIds = [
  [1765499717621, "DCK6SBHHB"], [1765499717772, "DQDQESU"],
  [1765499717895, "DCHWQ4JXW"], [1765499717894, "DCJFGLRJ4"],
];
if (now >= samokatStart) for (const [id, code] of samokatIds) {
  const link = "https://samokat1.prfl.me/sites/32z13u?erid=2RanyoMtBYY", organization = "7811657720";
  reviewedExpected.push({ id, store: { id: 305, slug: "samokat" }, promocode: { code, expires: "2026-12-31T23:59:59.999+03:00" },
    affiliate: { link, landingLink: link, ordMarker: "2RanyoMtBYY", ordText: 'Реклама. ООО "Умный Ритейл", ИНН 7811657720. erid: 2RanyoMtBYY' }, organization });
}
function isKnownSamokatRenewalCopy(c) {
  return now >= samokatStart && c.store.slug === "samokat" &&
    samokatIds.some(([, code]) => code === c.promocode.code.trim().toUpperCase());
}
// Independently pin every Dec30 reviewed SITE identity. Do not import the
// production Dec30 helper: this full equality gate must reject any extra,
// absent, wrong-ID, wrong-ERID or wrong-deadline row.
const dec30Start = Date.parse("2026-12-30T13:50:04+03:00");
const dec30Groups = [
  [602,"tanukifamily","https://tanukifamily.prfl.me/sites/kq8ctc","2RanymuWxGU","7730290633",[
    [17666153001,"20HR1179","2027-01-11"],[17666153002,"15HR1179","2027-01-31"],
    [17666153003,"HR1179","2027-01-17"],[17666153004,"KH1371","2026-12-31"]]],
  [3690,"flowwow","https://fwow.prfl.me/sites/tvfl9z","2Ranyn1SuPr","1207700263198",[[17666158001,"FLldlhm","2026-12-31"]]],
  [4575,"carely","https://carely.prfl.me/sites/s8gye9","2Ranyn4QsxY","9715397054",[[17666160001,"A08BD5E96F49","2026-12-31"]]],
  [1483,"citydrive","https://citydrive.prfl.me/sites/mp6yqf","2RanynPe2ma","7704314221",[
    [1766577417919,"BOOST13","2027-01-31"],[1766577417920,"TURBO13","2027-01-31"],
    [1766577417921,"ROAD13","2027-01-31"],[1766577417947,"MISS18","2027-01-31"]]],
  [1341,"vkusvill-dostavka","https://vksvl.prfl.me/sites/t1yw24","2RanymyyFbS","1217700253671",[
    [17666236001,"VSTCLCZ","2027-01-31"],[17666236002,"30V8RX3X","2027-01-31"],
    [17666236003,"VSYGG5G","2027-01-31"],[17666236004,"VSDJR76","2027-01-31"]]],
  [4338,"geltek","https://geltek.prfl.me/sites/g0pa97","2RanymehkQt","7729523682",[
    [17666255001,"WOW-L6DH","2027-01-31"],[17666255002,"WOW-YVVL","2027-01-31"]]],
  [2271,"ostrovok","https://ostrovok.prfl.me/sites/yeexhe","2RanynEo8Qt","7703389880",[
    [17666241001,"PFSNOW99","2027-02-28"],[17666241002,"PFL7ALL1","2026-12-31T00:59:00+03:00"]]],
  [2657,"podruzhka","https://podrygka.prfl.me/sites/vg4vw4","2RanykM63ZN","7709505477",[[17666208001,"2921156763794","2027-01-12"]]],
  [3807,"librederm","https://librederm2.prfl.me/sites/7dyonu","2RanymuXdEL","5036098060",[[17666261001,"A1743DE22433","2027-01-31"]]],
];
const dec31Start = Date.parse("2026-12-31T08:39:00+03:00");
const dec31Groups = now >= dec31Start ? [
  [2548,"m-kosmetik","https://mgntksm1.prfl.me/sites/k46g86","2Ranym1d3zt","2310031475",[[1764022514884,"PK4GMWJUK","2026-12-31"],[1764022517788,"MKDFPXX17","2026-12-31"],[17669106001,"Санта","2027-01-05"]]],
  [2332,"sberzdorovie","https://sberanalizy.prfl.me/sites/9lro3f","2RanymAWygx","1197746310618",[[17669111001,"SH40284BF","2026-12-31"],[17669111002,"SH40351A7","2026-12-31"]]],
  [2004,"yandeks-apteki","https://yaapteki.prfl.me/sites/gpodfg","2RanymKQuP2","9705114405",[[1764280517605,"NOV2HWT","2026-12-31"]]],
] : [];
const jan01SberStart = Date.parse("2027-01-01T00:00:00+03:00");
const jan01SberGroups = now >= jan01SberStart ? [
  [2332,"sberzdorovie","https://sberanalizy.prfl.me/sites/c4cti2","2RanykUvAsN","1197746310618",[[1767257517951,"SH405EC542","2027-01-10"],[17672575002,"SH40AD3338","2027-01-10"]]],
] : [];
const jan01SunlightStart = Date.parse("2027-01-01T11:04:09+03:00");
const jan01SunlightGroups = now >= jan01SunlightStart ? [
  [1100,"sunlight-ru","https://sunlight.prfl.me/sites/nn17yn","2RanykxeQdA","7731316845",[[1767102517412,"pfjn45253","2027-01-11"],[1767102517413,"pfnj63573","2027-01-11"],[1767102517415,"pfj88566","2027-01-11"],[1767102515523,"pfjr90798","2027-01-11"]]],
] : [];
const dec30ReviewedExpected = [...dec30Groups, ...dec31Groups, ...jan01SberGroups, ...jan01SunlightGroups].flatMap(([project,slug,url,marker,organization,rows])=>rows.map(([id,code,date])=>{
  const link=url+"?erid="+marker;
  return {id,store:{id:project,slug},promocode:{code,expires:date.length===10 ? date+"T23:59:59.999+03:00" : date},
    affiliate:{link,landingLink:link,ordMarker:marker,ordText:"Реклама. "+organization+" erid: "+marker},organization};
}));
const expectedDec31Count = now >= dec31Start ? 6 : 0;
assert.equal(dec30ReviewedExpected.length,20 + expectedDec31Count + (now >= jan01SberStart ? 2 : 0) + (now >= jan01SunlightStart ? 4 : 0));
assert.equal(new Set(dec30ReviewedExpected.map(c=>c.id)).size,20 + expectedDec31Count + (now >= jan01SberStart ? 2 : 0) + (now >= jan01SunlightStart ? 4 : 0));
// Explicit independent expectation for the signed SITE report #17671019.
// Preserve every field required by the narrow exception; do not import the
// production recovery rows or relax the full public-snapshot equality gate.
const jan02PerekrestokStart=Date.parse("2027-01-02T12:00:00+03:00");
const jan02PerekrestokCodes=[
  [17671019001,"229kjx3au","2027-01-17",1000,"Скидка 99% на товары из категории «Готовая еда» при первом заказе от 1 000 ₽ в приложении Перекрёсток Доставка",null,"Скидка только на товары категории «Готовая еда». "],
  [17671019002,"227wwe79a","2027-01-31",1500,"Скидка 650 ₽ на первый заказ от 1 500 ₽ в приложении Перекрёсток Доставка","Волгоград, Сочи, Екатеринбург, Самара, Нижний Новгород, Тула, Курск","Только в городах: Волгоград, Сочи, Екатеринбург, Самара, Нижний Новгород, Тула, Курск. "],
  [17671019003,"226qubzbd","2027-01-31",1500,"Скидка 40% на первый заказ от 1 500 ₽ в приложении Перекрёсток Доставка",null,""],
  [17671019004,"2280f5gge","2027-01-31",1200,"Скидка 300 ₽ на первый заказ от 1 200 ₽ в приложении Перекрёсток Доставка",null,""],
];
const jan02PerekrestokExpected=now>=jan02PerekrestokStart ? jan02PerekrestokCodes.map(([id,code,date,minimum,bonusName,region,extra])=>{
  const link="https://perekrestok.prfl.me/sites/nmpewc?erid=2RanykwARLp";
  return {id,store:{id:4328,slug:"perekrestok-dostavka"},
    promocode:{id,code,bonusName,terms:extra+"Также действует для пользователей, которые не заказывали в доставке более года.",
      expires:date+"T23:59:59.999+03:00",isHit:false,isUniversal:false,isFirstOrderOnly:false,
      customerTypeLabel:"Первый заказ или не заказывали более года",
      minimumOrder:{value:minimum,currency:"RUB"},region,isBarcode:false,barcodeImage:null,group:"perfluence"},
    affiliate:{link,landingLink:link,ordMarker:"2RanykwARLp",ordText:'Реклама. ООО "ИКС 5 ДИДЖИТАЛ", ИНН 9722010808 erid: 2RanykwARLp'},
    extraLinks:[],organization:"9722010808"};
}) : [];
assert.equal(jan02PerekrestokExpected.length, now>=jan02PerekrestokStart ? 4 : 0);
assert.equal(new Set(jan02PerekrestokExpected.map(c=>c.id)).size, jan02PerekrestokExpected.length);
// Old source placements must not revive after the new signed card expires.
// Identify the source by reviewed project, code and exact old/new paths,
// independently of the production suppression helper. Separate later site
// placements with a different path and unrelated advertisers stay in parity.
const dec30PreviousPaths = [
  ...(now >= dec31Start ? [[2548,"m-kosmetik",["PK4GMWJUK","MKDFPXX17","САНТА"],["https://mgntksm1.prfl.me/sites/2ykolz","https://mgntksm1.prfl.me/sites/6i3lek"]],
    [2004,"yandeks-apteki",["NOV2HWT"],["https://yaapteki.prfl.me/sites/we9wee"]]] : []),
  [602,"tanukifamily",["KH1371"],["https://tanukifamily.prfl.me/sites/qhrix2"]],
  [3690,"flowwow",["FLLDLHM"],["https://fwow.prfl.me/sites/imm0k1"]],
  [4575,"carely",["A08BD5E96F49"],["https://carely.prfl.me/sites/bv0l2e"]],
  [1341,"vkusvill-dostavka",["VSTCLCZ","30V8RX3X","VSYGG5G","VSDJR76"],["https://vksvl.prfl.me/sites/ni6chn","https://vksvl.prfl.me/sites/etfzjw","https://vksvl.prfl.me/sites/wly5gq","https://vksvl.prfl.me/sites/v1ru4d","https://vksvl.prfl.me/sites/2q5xu9","https://vksvl.prfl.me/sites/eknq2o"]],
  [4338,"geltek",["WOW-L6DH","WOW-YVVL"],["https://geltek.prfl.me/sites/mykw8n"]],
  [2271,"ostrovok",["PFL7ALL1"],["https://ostrovok.prfl.me/sites/y0wiwq","https://ostrovok.prfl.me/sites/qdvk27"]],
  [3807,"librederm",["A1743DE22433"],["https://librederm2.prfl.me/sites/bb8e2b"]],
];
function isKnownDec30SourceCopy(c) {
  if(now<dec30Start) return false;
  const code=c.promocode.code.trim().toUpperCase();
  const exact=(project,slug)=>c.store.id===project&&c.store.slug===slug;
  try {
    const url=new URL(c.affiliate.link);
    if(url.protocol!=="https:"||url.username||url.password||url.port||!(url.hostname==="prfl.me"||url.hostname.endsWith(".prfl.me"))) return false;
    const path=url.origin+url.pathname;
    const channel=decodeURIComponent(url.pathname).split("/").filter(Boolean)[0]?.toLowerCase();
    if(exact(1483,"citydrive")&&["POEHALI92","BACK163"].includes(code)) return true;
    // Independently identify only the generic variants of signed #17665774.
    if(exact(1483,"citydrive")&&Math.floor(c.id/100000)===17665774&&
      c.affiliate.link==="https://citydrive.prfl.me/sites/mp6yqf?erid=2RanynPe2ma"&&c.affiliate.ordMarker==="2RanynPe2ma"&&
      ["AGAIN18","EXTRA87","TRIP87","RIDE87"].includes(code)) return true;
    if(exact(2657,"podruzhka")&&code==="2921060875255"&&path==="https://podrygka.prfl.me/sites/jsodcb") return true;
    if(exact(1623,"start-ru")&&c.id===17625624&&!code&&path==="https://start.prfl.me/sites/ihw0ul") return true;
    return [...dec30Groups,...dec31Groups,...jan01SberGroups,...jan01SunlightGroups].some(([id,slug,current,, ,rows])=>exact(id,slug)&&rows.some(([,x])=>x.toUpperCase()===code)&&(path===current||channel==="smart_zakupka"))||
      dec30PreviousPaths.some(([id,slug,codes,paths])=>exact(id,slug)&&codes.includes(code)&&paths.includes(path));
  } catch { return false; }
}
// Exact metadata-only source cutoffs (the identity stays the same). Evaluate
// the signed maximum independently from the ordinary raw-feed expiration.
const dec30MetadataDeadlines = [
  [3622,"detskaya-sberkarta-sertifikat-na-vybor",17600900,"","https://sberbank1.prfl.me/sites/dul2yh?erid=2RanynSv8MA","7707083893","Оформить детскую СберКарту с сертификатом на 1 000 ₽ и розыгрышем 100 млн бонусов Спасибо","2026-12-31"],
  [3161,"avito-puteshestviya",17624989,"","https://avito.prfl.me/sites/3hsuor?erid=2RanykW7ge8","7710668349","Забронировать жильё на сайте или в приложении со скидкой 10%","2027-01-10"],
  [4176,"poizon",1765650817904,"AROMAK2ZRO6","https://poizon.prfl.me/sites/qpnd9j?erid=2Ranymz5dWt","9909735626","Скидка 12,5% (максимум 2 000 ₽) на любой заказ товаров из подборки парфюмерии на сайте и в приложении по промокоду","2027-12-15"],
];
function pastDec30MetadataDeadline(c) {
  if(now>=dec31Start&&c.store.id===3611&&c.store.slug==="megamarket"&&c.id===17546706&&c.promocode.code===""&&
    c.promocode.bonusName==="Заказать бытовую технику от бренда Kitfort с повышенным списанием бонусов (до 31.12)"&&
    c.affiliate.link==="https://megamarket1.prfl.me/sites/hmdtuf?erid=2RanykfD1e4"&&c.affiliate.ordText.includes("1167746803180")&&!isCouponActive("2026-12-31",now)) return true;
  return now>=dec30Start&&dec30MetadataDeadlines.some(([project,slug,id,code,link,advertiser,title,date])=>
    c.store.id===project&&c.store.slug===slug&&c.id===id&&c.promocode.code.trim().toUpperCase()===code&&c.promocode.bonusName===title&&
    c.affiliate.link===link&&c.affiliate.ordText.includes(advertiser)&&!isCouponActive(date,now));
}
const reviewedStart = Date.parse("2026-12-24T00:00:00+03:00");

// Independent release expectation: these two placements are served only
// through their short-lived, page-specific grant. Keep other codes in the parity check.
function isDec19GrantOnly(c) {
  const code = c.promocode.code.trim().toUpperCase();
  return (c.store.id === 2548 && code === "19DFHNWOV2") ||
    (c.store.id === 1135 && code === "PF-PIKNIKI5-TDQ5NT");
}

const feed = JSON.parse(fs.readFileSync("src/data/perfluence-feed.json", "utf8"));
const parsed = parsePayload(JSON.stringify(feed));
const active = parsed.filter((c) => isCouponActive(c.promocode.expires, now));
const verified = active.filter(isPublicPerfluenceWidgetCoupon);
const blocked = verified.filter((c) => !isApprovedPublicCouponPlacement(c));
const selected = withoutPausedPublisherOffers(verified)
  .filter(isApprovedOct16PublisherOffer)
  .filter(isApprovedOct18WebsitePlacement)
  .filter(isApprovedPublicCouponPlacement)
  .filter((c) => !isDec19GrantOnly(c) && !isKnownDec25SourceCopy(c) && !isKnownRecoveryCopy(c) && !isKnownSamokatRenewalCopy(c))
  .filter(c=>!isKnownDec30SourceCopy(c)&&!pastDec30MetadataDeadline(c)&&!isPausedWebsitePerfluenceOffer(c));

const publicSnapshot = await getPerfluenceCoupons();
assert(!publicSnapshot.some(c => c.store.id === 2417 && c.promocode.code.toUpperCase() === "DVL351" &&
  ["https://foodbandru.prfl.me/sites/77rpnv?erid=2Ranym4eiB6", "https://foodbandru.prfl.me/sites/tp4cml?erid=2RanyoJ292t"].includes(c.affiliate.link)),
  "Conflicting DVL351 minimum must stay out of public snapshot for both exact Food Band posts");
assert(!publicSnapshot.some(isDec19GrantOnly),
  "The two Dec 19 flash offers must stay out of the generic public snapshot");
assert(publicSnapshot.every((c) =>
  isCouponActive(c.promocode.expires, now) &&
  isPublicPerfluenceWidgetCoupon(c) &&
  isApprovedPublicCouponPlacement(c) &&
  c.affiliate.sourceLink === undefined),
  "Public fallback snapshot must contain only active approved offers, never audit-only URLs");

if (!isPerfluenceConfigured()) {
  // Without a live widget URL, the server uses this bundled feed. Check
  // the actual output, not only the gate's implementation.
  const identity = (c) => [c.store.slug, c.promocode.code, c.id, c.affiliate.link].join("|");
  const expectedActiveReviewed = withoutPausedPublisherOffers([...reviewedExpected.filter(c=>!isKnownDec30SourceCopy(c)), ...(now>=dec30Start ? dec30ReviewedExpected : []), ...jan02PerekrestokExpected])
    .filter(c => now >= reviewedStart && isCouponActive(c.promocode.expires, now))
    .filter(c => !carriesOverduePlacement(c) && !isExhaustedCode(c) && !isPausedWebsitePerfluenceOffer(c));

  // Full equality, not a subset/exclusion of editorial rows. In addition
  // to the existing widget gates, every added identity must match the
  // audited link, marker, advertiser/organisation and exact deadline.
  assert.deepEqual(publicSnapshot.map(identity).sort(), [...selected, ...expectedActiveReviewed].map(identity).sort(),
    "Public fallback must equal approved bundled widget rows plus exact reviewed website posts");
  for (const expected of expectedActiveReviewed) {
    const matches = publicSnapshot.filter(c => identity(c) === identity(expected));
    assert.equal(matches.length, 1, expected.promocode.code);
    const c = matches[0];
    assert.equal(c.store.id, expected.store.id);
    assert.equal(c.promocode.expires, expected.promocode.expires);
    assert.equal(c.affiliate.ordMarker, expected.affiliate.ordMarker);
    assert.equal(c.affiliate.landingLink, expected.affiliate.link);
    assert.ok(c.affiliate.ordText.includes(expected.organization));
    assert.equal(c.affiliate.sourceLink, undefined);
  }
}

const stats = {
  generatedAt: new Date(now).toISOString(),
  feedProjectCount: feed.data?.length ?? 0,
  candidates: parsed.length,
  currentlyActive: active.length,
  passedAffiliateValidation: verified.length,
  excludedByPlacementRules: blocked.length,
  publishedSnapshot: publicSnapshot.length,
  verifiedButBlocked: blocked.map((c) => ({ store: c.store.slug, code: c.promocode.code })),
  note: "Archived bundled feed only. Not an independent live publisher or merchant-cart verification."
};
console.log("PERFLUENCE RELEASE GATE:\n" + JSON.stringify(stats, null, 2));
assert(publicSnapshot.every((c) => c.store.slug !== "winlab"),
  "WinLab must not appear even if a source updates its ORD marker");
console.log("PERFLUENCE RELEASE GATE PASS");
