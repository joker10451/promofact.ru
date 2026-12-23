import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";
import {
  prepare,
  selectApproved,
  digest,
  renderFeed,
  GRANTS,
  DZEN_CHANNEL_ID,
} from "../src/lib/dzenCouponFeed.ts";
import { GET } from "../src/app/dzen-rss.xml/route.ts";

const now = Date.parse("2026-12-23T12:00:00+03:00");
const c = {
  id: 1234,
  store: {
    slug: "test-cafe",
    id: 12,
    name: "Тестовое кафе",
    categorySlug: "dostavka-iz-restoranov",
  },
  promocode: {
    code: "DEMO81",
    bonusName: "До 12% от 2 000 ₽",
    terms: "Нельзя суммировать > 2 скидок & бонусов.",
    expires: "2026-12-24",
    isFirstOrderOnly: true,
    isBarcode: false,
    region: "Москва",
  },
  affiliate: {
    link: "https://demo.prfl.me/sites/sample?erid=SITEonly1",
    ordMarker: "SITEonly1",
    ordText: "Реклама. Тест. erid: SITEonly1",
  },
};
const g = {
  id: "test-article",
  status: "approved",
  projectId: 12,
  dzenPlacementId: 3456,
  slug: "test-cafe",
  channelId: DZEN_CHANNEL_ID,
  refs: [{ id: c.id, code: "DEMO81" }],
  publishAt: "2026-12-23T00:00:00+03:00",
  removeAfter: "2026-12-29T00:00:00+03:00",
  title: "Условия <&> ]]>",
  intro:
    "Скидка и порог: ]]>. Эта тестовая подборка сравнивает два способа применения кода и показывает, что сумма корзины считается до ввода скидки. Первое условие относится к составу покупки, второе к статусу покупателя; перед оплатой стоит проверить оба.",
  note: "Только в приложении. Если в заказе не набран минимальный порог, этот код применять не следует.",
  coverPath: "/images/test-only.png",
  coverWidth: 1200,
  coverHeight: 630,
  coverBytes: 1000,
  dzenErid: "DZENonly1",
  dzenLink:
    "https://demo.prfl.me/" + DZEN_CHANNEL_ID + "/sample?erid=DZENonly1",
  advertiser: "Реклама. Тест, ИНН 1234567890",
  approvedSha256: "",
};
const items = (grants, cs = [c], t = now) => selectApproved(grants, cs, t);
const candidate = prepare(g, [c], now);
assert.ok(candidate);
g.approvedSha256 = digest(candidate);
const selected = items([g]);
assert.equal(selected.length, 1);
const document = renderFeed(selected);
assert.ok(document.includes("dostavka") === false);
assert.match(document, /format-article/);
assert.match(document, /DEMO81/);
assert.match(document, /DZENonly1/);
assert.doesNotMatch(document, /SITEonly1|\/sites\/|test-only.invalid/);
assert.match(document, /24\.12\.2026, 23:59 МСК/);
assert.match(document, /Нельзя суммировать &gt; 2 скидок &amp; бонусов/);
assert.match(document, /\/akcii\/podborka\/test-article<\/link>/);
assert.equal(renderFeed(items([g], [c], now + 1000)), document);
assert.equal(items([g], [c], Date.parse("2026-12-24T20:59:59.999Z")).length, 1);
assert.equal(items([g], [c], Date.parse("2026-12-24T21:00:00Z")).length, 0);
for (const props of [
  { status: "pending" },
  { dzenPlacementId: 0 },
  { title: "Текст c SITEonly1" },
  { approvedSha256: "" },
  { channelId: "smart_zakupka" },
  { publishAt: "2026-12-24T00:00:00+03:00" },
  { removeAfter: "2026-12-23T12:00:00+03:00" },
  { dzenErid: c.affiliate.ordMarker },
  { dzenLink: c.affiliate.link },
  { dzenLink: g.dzenLink + "&erid=SITEonly1" },
  { refs: [...g.refs, ...g.refs] },
  { coverWidth: 120 },
  { note: "erid: SITEonly1" },
  { intro: "Обновили формулировку после согласования" },
])
  assert.equal(items([{ ...g, ...props }]).length, 0);
for (const overrides of [
  { store: { ...c.store, categorySlug: "finansy" } },
  { store: { ...c.store, id: 13 } },
  { promocode: { ...c.promocode, code: "SITEONLY" } },
  { promocode: { ...c.promocode, terms: "Не согласованное изменение." } },
  { promocode: { ...c.promocode, expires: null } },
  { promocode: { ...c.promocode, isBarcode: true } },
  {
    promocode: {
      ...c.promocode,
      terms: "Скрытая ссылка https://example.test/",
    },
  },
  { promocode: { ...c.promocode, terms: "invalid\u0001XML" } },
])
  assert.equal(items([g], [{ ...c, ...overrides }]).length, 0);
assert.equal(items([g, g]).length, 0);
assert.equal(items([g], [c, c]).length, 0);
const reissue = { ...g, id: "reissued" };
reissue.approvedSha256 = digest(prepare(reissue, [c], now));
assert.equal(items([g, reissue]).length, 1);
const resp = await GET();
assert.match(resp.headers.get("content-type"), /^application\/rss\+xml/);
assert.equal(resp.headers.get("cache-control"), "no-store");
const publicXml = await resp.text();
if (!GRANTS.some((g) => g.status === "approved"))
  assert.doesNotMatch(publicXml, /<item>|DEMO81|erid:/);
for (const grant of GRANTS.filter((g) => g.status === "approved")) {
  const img = await readFile(resolve("public", "." + grant.coverPath));
  const meta = await sharp(img).metadata();
  assert.ok(meta.width >= 700 && ["png", "jpeg"].includes(meta.format));
  assert.equal(meta.width, grant.coverWidth);
  assert.equal(meta.height, grant.coverHeight);
  assert.equal(img.byteLength, grant.coverBytes);
}
if (process.argv.includes("--print-fixture")) process.stdout.write(document);
else
  console.log(
    "Dzen RSS: consent, exact source + channel links, content changes, Moscow cutoff, duplicates, XML, images and public GET passed.",
  );
