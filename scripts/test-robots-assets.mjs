import assert from "node:assert/strict";
import fs from "node:fs";
import robots from "../src/app/robots.ts";

// Model the matching rules documented by Google and Yandex. All compared
// paths use the same ASCII syntax, and the intended result must hold both
// for full rule length and for its literal-character length.
const escapeRegex = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function matches(rule, path) {
  const end = rule.endsWith("$");
  const body = end ? rule.slice(0, -1) : rule;
  return new RegExp("^" + body.split("*").map(escapeRegex).join(".*") + (end ? "$" : "")).test(path);
}
function permitted(groups, agent, url, specificity) {
  const arr = x => Array.isArray(x) ? x : x ? [x] : [];
  const group = groups.find(g=>arr(g.userAgent).some(a=>a !== "*" && a.toLowerCase() === agent.toLowerCase()))
    || groups.find(g=>arr(g.userAgent).includes("*"));
  const u = new URL(url, "https://promofact.ru");
  const target = u.pathname + u.search;
  const candidates = [
    ...arr(group?.allow).map(path=>({path,allowed:true})),
    ...arr(group?.disallow).map(path=>({path,allowed:false})),
  ].filter(r=>matches(r.path,target)).sort((a,b)=>specificity(b.path)-specificity(a.path)||Number(b.allowed)-Number(a.allowed));
  return candidates[0]?.allowed ?? true;
}
const groups = robots().rules;
assert(Array.isArray(groups));
const requiredAllowed = [
  "/",
  "/store/samokat",
  "/sovety/chto-takoe-promokod",
  "/_next/static/chunks/213ei0fgk6ft4.css",
  "/_next/static/chunks/asset.js?v=1",
  "/_next/image?url=%2Fimages%2Fsber-detskiy-aksessuar.jpg&w=3840&q=75",
  "/_next/image?url=%2Fimages%2Fsberprime-rozygrysh.jpg&w=3840&q=75",
  "/opengraph-image?1af88df88bb45d20",
  "/sovety/promokody-kassir-ru-dekabr-2026/opengraph-image?9f34cecbfc14a3d8",
];
const requiredBlocked = [
  "/admin", "/admin/coupons?x=1", "/api/catalog", "/api/catalog?q=samokat",
  "/go/example", "/stats/", "/catalog?q=samokat", "/catalog?search=samokat",
  "/catalog?sort=popular", "/collections/food-delivery?filter=first-order",
  "/store/samokat?utm_source=example", "/sovety/chto-takoe-promokod?foo=bar",
];
for (const agent of ["Googlebot", "Yandex", "Googlebot-Image", "OAI-SearchBot"]) {
  for (const specificity of [p=>p.length, p=>p.replace(/[*$]/g, "").length]) {
    for (const url of requiredAllowed) assert.equal(permitted(groups,agent,url,specificity),true,`${agent} asset/page ${url}`);
    for (const url of requiredBlocked) assert.equal(permitted(groups,agent,url,specificity),false,`${agent} blocked ${url}`);
  }
}
const existingDenied = ["Bytespider","GPTBot","ChatGPT-User","ClaudeBot","Anthropic-AI","PetalBot","AhrefsBot","SemrushBot","DotBot","MJ12bot","BLEXBot","DataForSeoBot"];
assert.deepEqual(groups[1].userAgent,existingDenied);
for (const agent of existingDenied) {
  for (const url of requiredAllowed) assert.equal(permitted(groups,agent,url,p=>p.length),false,`${agent} remains denied ${url}`);
}
if (process.argv.includes("--text")) {
  // Next's generated robots route, not a separately hand-written policy.
  const text = fs.readFileSync(".next/server/app/robots.txt.body","utf8");
  const publicRules = text.split(/\r?\n\r?\n/)[0];
  for (const rule of groups[0].allow) assert.ok(publicRules.includes(`Allow: ${rule}\n`));
  for (const rule of groups[0].disallow) assert.ok(publicRules.split(/\r?\n/).includes(`Disallow: ${rule}`));
  assert.match(text,/User-Agent: GPTBot[\s\S]*Disallow: \//);
  console.log("Generated robots.txt matches the tested policy PASS");
}
console.log("Robots asset rules, search/facet exclusions and existing crawler policy PASS");
