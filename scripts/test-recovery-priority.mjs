import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { byScore } from "../src/lib/perfluence.ts";
import { withoutForbiddenCoPromotions } from "../src/lib/publisherPlacementRules.ts";
import { withoutLegacyTwins } from "../src/lib/storeDisplayName.ts";

const rank = JSON.parse(fs.readFileSync("src/data/earnings-rank.json", "utf8"));
assert.deepEqual(Object.keys(rank).sort(), ["codes", "projects", "windowDays"], "Public ranking contains order only");
assert.equal(rank.windowDays, 30);
assert.deepEqual(rank.projects.slice(0, 6), [3077, 305, 602, 4338, 4579, 1384]);
assert.equal(new Set(rank.projects).size, rank.projects.length);
assert(rank.projects.every(Number.isSafeInteger));
assert.deepEqual(rank.codes, [], "A partial feed cannot provide a complete current code-level rank");

const coupon = (projectId, slug, name = slug) => ({ id: projectId,
  store: { id: projectId, slug, name }, promocode: { code: "TEST", isHit: false } });
const active = [coupon(4264, "pyaterochka"), coupon(4338, "geltek"), coupon(4579, "fmart"), coupon(1384, "yandex-eda")].sort(byScore);
assert.deepEqual(active.map((c) => c.store.slug), ["geltek", "fmart", "yandex-eda", "pyaterochka"]);

const compiled = ts.transpileModule(fs.readFileSync("src/components/PopularStores.tsx", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText;
const paused = coupon(3077, "netprint");
const empty = { ...coupon(99999, "empty").store, coupons: [] };
const availableStores = [...active, paused].reverse().map((c) => ({ ...c.store, coupons: [c] }));
availableStores.push(empty);
async function render(coupons) {
  const exports = {};
  vm.runInNewContext(compiled, { exports, require: (name) => {
    if (name === "@/lib/perfluence") return { getCoupons: async () => coupons, getStores: async () => availableStores };
    if (name === "@/lib/publisherPlacementRules") return { withoutForbiddenCoPromotions };
    if (name === "@/lib/storeDisplayName") return { withoutLegacyTwins };
    if (name === "@/lib/format") return { plural: () => "акции" };
    if (name === "react/jsx-runtime") return { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
    return name === "next/link" ? "a" : "logo";
  } });
  const links = [];
  const visit = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(visit);
    if (node.type === "a" && node.props?.href?.startsWith("/store/")) links.push(node.props.href.slice(7));
    visit(node.props?.children);
  };
  const tree = await exports.default();
  visit(tree);
  return { links, tree };
}
const actual = await render(active);
assert.deepEqual(actual.links, active.map((c) => c.store.slug), "Homepage follows ranked active offers, not store-list or fixed brand order");
assert(!actual.links.includes("netprint"), "A paused store absent from active offers is never restored by its high rank");
assert(!actual.links.includes("empty"));
const restricted = await render([coupon(305, "samokat"), coupon(602, "tanukifamily"), ...active, coupon(2333, "farfor")]);
assert(!restricted.links.includes("samokat"), "Homepage grocery co-promotion rule stays active");
assert(!restricted.links.includes("tanukifamily"), "Homepage Tanuki/FARFOR restriction stays active");
assert.equal((await render([])).tree, null, "No fallback revives unavailable offers");
console.log("Recovery priority: order-only ranking, active source order, paused exclusion and publisher restrictions PASS");
