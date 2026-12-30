import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

// Execute actual CLI entry points with explicitly injected fake environment
// credentials. No real credentials are read or sent; both transports are
// replaced before loading the scripts, and real socket connects are forbidden.
const cutoff = Date.parse("2026-12-30T21:00:00Z");
function runLegacy(file, times, {telegramToken = true, saleadsToken = false, removeSaleadsAfterFirst = false} = {}) {
  const preloader = `
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { EventEmitter } from "node:events";
const require = createRequire(pathToFileURL(process.cwd() + "/package.json"));
const fs = require("node:fs"), https = require("node:https"), net = require("node:net");
const times = ${JSON.stringify(times)};
let tick = 0;
Date.now = () => times[Math.min(tick++, times.length - 1)];
delete process.env.TELEGRAM_BOT_TOKEN;
delete process.env.SALEADS_API_TOKEN;
if (${telegramToken}) process.env.TELEGRAM_BOT_TOKEN = "fixture-telegram";
if (${saleadsToken}) process.env.SALEADS_API_TOKEN = "fixture-saleads";
// Do not load any real local .env file. The dual legacy fixture's direct
// readFileSync(".env.local") below remains independently mocked.
const oldExists = fs.existsSync;
fs.existsSync = function(filename) {
  if (String(filename).endsWith(".env.local")) return false;
  return oldExists.call(this, filename);
};
const oldRead = fs.readFileSync;
fs.readFileSync = function(filename, ...args) {
  if (filename === ".env.local") return "TELEGRAM_BOT_TOKEN=fixture\\nTELEGRAM_CHANNEL_ID=@fixture\\nVK_ACCESS_TOKEN=fixture\\nVK_OWNER_ID=-123\\n";
  return oldRead.call(this, filename, ...args);
};
net.Socket.prototype.connect = function() { throw new Error("Unmocked network forbidden"); };
function record(host) {
  if (host === "api.telegram.org") console.log("MOCK_PROVIDER:telegram");
  else if (host === "api.vk.com") console.log("MOCK_PROVIDER:vk");
  else if (host === "saleads.pro") console.log("MOCK_PROVIDER:saleads");
  else throw new Error("Unexpected provider");
}
globalThis.fetch = async (value, init) => {
  const url = new URL(String(value));
  record(url.hostname);
  if (url.hostname === "saleads.pro") {
    if (init?.headers?.Authorization !== "Bearer fixture-saleads") throw new Error("Unexpected Saleads credential source");
    if (url.pathname === "/api/v1/offer") {
      if (${removeSaleadsAfterFirst}) delete process.env.SALEADS_API_TOKEN;
      return new Response(JSON.stringify({data:[{uuid:"fixture-local-offer",name:"Fixture",status:1}]}));
    }
    if (url.pathname === "/api/v1/connector/get-or-create") return new Response(JSON.stringify({urls:[]}));
    throw new Error("Unexpected Saleads endpoint");
  }
  if (url.hostname === "api.telegram.org" && !url.pathname.includes("fixture") ) throw new Error("Unexpected non-fixture Telegram credential");
  return new Response(JSON.stringify({ok:true,result:{message_id:123},response:{post_id:123}}));
};
https.request = (options) => {
  record(options.hostname);
  if (options.hostname === "api.telegram.org" && !options.path.includes("fixture-telegram")) throw new Error("Unexpected Telegram credential source");
  const req = new EventEmitter();
  req.write = () => {};
  req.end = () => {};
  return req;
};
`;
  const result = spawnSync(process.execPath, ["--import", "data:text/javascript;base64," + Buffer.from(preloader).toString("base64"), file], {
    encoding: "utf8", timeout: 10000,
  });
  assert.ifError(result.error);
  const providers = [...result.stdout.matchAll(/^MOCK_PROVIDER:(telegram|vk|saleads)$/gm)].map(x => x[1]);
  return { providers, status: result.status, stderr: result.stderr };
}
for (const file of ["scripts/post-1977-direct.js", "scripts/post-tanuki.js"]) {
  const before = runLegacy(file, [cutoff - 1]);
  assert.equal(before.status, 0, file + ": permitted prior to cutoff");
  assert.deepEqual(before.providers, ["telegram"], file + ": actual sender reaches only mocked Telegram");
  const noToken = runLegacy(file, [cutoff - 1], {telegramToken:false});
  assert.equal(noToken.status,1,file + ": missing env token fails closed");
  assert.deepEqual(noToken.providers,[]);
  assert.match(noToken.stderr,/TELEGRAM_BOT_TOKEN is required/);
  const closedNoToken = runLegacy(file,[cutoff],{telegramToken:false});
  assert.equal(closedNoToken.status,1);
  assert.deepEqual(closedNoToken.providers,[]);
  assert.match(closedNoToken.stderr,/Perfluence Telegram\/YouTube publication restricted/,"cutoff is checked before credential requirement");
  for (const moment of [cutoff, cutoff + 1]) {
    const blocked = runLegacy(file, [moment]);
    assert.deepEqual(blocked.providers, [], file + ": zero provider calls at/after cutoff");
    assert.equal(blocked.status, 1, file + ": blocked CLI is not a successful publish");
    assert.match(blocked.stderr, /Perfluence Telegram\/YouTube publication restricted/);
  }
}
const dual = "scripts/post-1977.js";
assert.deepEqual(runLegacy(dual, [cutoff - 1]).providers, ["telegram", "vk"]);
assert.deepEqual(runLegacy(dual, [cutoff]).providers, ["vk"]);
assert.deepEqual(runLegacy(dual, [cutoff - 1, cutoff]).providers, ["vk"],
  "Cutoff crossing between initial selection and final outbound request must not stop VK");
const saleads = "scripts/autopilot.mjs";
const missingSaleads = runLegacy(saleads,[cutoff],{saleadsToken:false});
assert.equal(missingSaleads.status,1);
assert.deepEqual(missingSaleads.providers,[]);
assert.match(missingSaleads.stderr,/SALEADS_API_TOKEN is required/);
const configuredSaleads = runLegacy(saleads,[cutoff],{saleadsToken:true});
assert.equal(configuredSaleads.status,0);
assert.deepEqual(configuredSaleads.providers,["saleads","saleads"],"both independent Saleads requests use the configured env token");
const removedSaleads = runLegacy(saleads,[cutoff],{saleadsToken:true,removeSaleadsAfterFirst:true});
assert.deepEqual(removedSaleads.providers,["saleads"],"recheck missing credential at actual connector request");
console.log("Legacy 1977/Tanuki cutoff, env-only Saleads/Telegram credentials, zero live provider calls, independent VK preserved PASS");
