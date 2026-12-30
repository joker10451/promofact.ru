import assert from "node:assert/strict";
import fs from "node:fs";
import { NextRequest } from "next/server";

const {
  extractTileSlice,
  isActivationResponseAccepted,
  isProjectAllowed,
  MAX_SCHEDULED_TG_BACKLOG,
  parseAccountTileActions,
  resolveStoreSlug,
  runPerfluenceAutopilotCycle,
  submitPerfluenceReportHttp,
  WEBSITE_ACCOUNT_ID,
  TELEGRAM_ACCOUNT_ID,
} = await import("../src/lib/perfluenceAutopilot.ts");
const { submitReportHttp, submitReportPlaywright } = await import("./perfluence-report.mjs");
const {
  OVERDUE_PLACEMENT_ERIDS,
  addRuntimeOverdueErids,
  carriesOverduePlacement,
} = await import("../src/lib/overduePlacements.ts");
const { GET, POST } = await import("../src/app/api/perfluence-live/autopilot/route.ts");

// Historical compatibility cases model pre-global-cutoff behavior; explicit boundary cases override this clock.
Date.now = () => Date.parse("2026-12-25T13:00:00+03:00");

// 1. Tile HTML parsing for Available request + new landing + repeat publication
const mixedTile = `
  <div id="pb-tile-3074542" class="card border-success">
    Аккаунт одобрен promofact.ru
    <a href="/blogger/project/request?id=4811&amp;account_id=3074542">Подать заявку</a>
    <a href="/blogger/posts/create-publication?projectId=3611&amp;landing_id=12916&amp;accountId=3074542">Получить промокод</a>
    <a href="/blogger/posts/create-publication?projectId=3611&amp;landing_id=12890&amp;accountId=3074542"><i class="fa fa-repeat"></i>Повторить публикацию</a>
  </div>`;
const parsed = parseAccountTileActions(mixedTile, WEBSITE_ACCOUNT_ID);
assert.equal(parsed.approved, true);
assert.equal(parsed.requestHref, "/blogger/project/request?id=4811&account_id=3074542");
assert.deepEqual(parsed.newLandingHrefs, [
  "/blogger/posts/create-publication?projectId=3611&landing_id=12916&accountId=3074542",
]);
assert.deepEqual(parsed.repeatHrefs, [
  "/blogger/posts/create-publication?projectId=3611&landing_id=12890&accountId=3074542",
]);

// Telegram mutations must identify the same scanned project. Site parser is
// unchanged (the existing site fixture intentionally contains distinct IDs).
const mismatchedTgTile = `
  <div id="pb-tile-3066585">Аккаунт одобрен smart_zakupka
    <a href="/blogger/project/request?id=3716&amp;account_id=3066585">Подать заявку</a>
    <a href="/blogger/project/request?id=4264&amp;project_id=5067&amp;account_id=3066585">Подать заявку</a>
    <a href="/blogger/project/request?id=4264&amp;account_id=3066585">Подать заявку</a>
    <a href="/blogger/posts/create-publication?projectId=3716&amp;landing_id=9&amp;accountId=3066585">Получить промокод</a>
    <a href="/blogger/posts/create-publication?projectId=4264&amp;projectId=5067&amp;landing_id=9&amp;accountId=3066585">Получить промокод</a>
    <a href="/blogger/posts/create-publication?projectId=4264&amp;project_id=5067&amp;landing_id=9&amp;accountId=3066585">Получить промокод</a>
    <a href="/blogger/posts/create-publication?landing_id=9&amp;accountId=3066585">Получить промокод</a>
    <a href="/blogger/posts/create-publication?projectId=4264&amp;landing_id=202&amp;accountId=3066585">Получить промокод</a>
    <a href="/blogger/posts/create-publication?projectId=5067&amp;landing_id=203&amp;accountId=3066585">Повторить публикацию</a>
    <a href="/blogger/posts/create-publication?projectId=4264&amp;landing_id=204&amp;accountId=3066585">Повторить публикацию</a>
  </div>`;
const boundTgActions=parseAccountTileActions(mismatchedTgTile,TELEGRAM_ACCOUNT_ID,4264);
assert.equal(boundTgActions.requestHref,"/blogger/project/request?id=4264&account_id=3066585");
assert.deepEqual(boundTgActions.newLandingHrefs,["/blogger/posts/create-publication?projectId=4264&landing_id=202&accountId=3066585"]);
assert.deepEqual(boundTgActions.repeatHrefs,["/blogger/posts/create-publication?projectId=4264&landing_id=204&accountId=3066585"]);
const unboundTgActions=parseAccountTileActions(mismatchedTgTile,TELEGRAM_ACCOUNT_ID);
assert.equal(unboundTgActions.requestHref,null);
assert.deepEqual(unboundTgActions.newLandingHrefs,[]);
assert.deepEqual(unboundTgActions.repeatHrefs,[]);
assert.equal(parseAccountTileActions('<a href="/blogger/project/request?project_id=4264&account_id=3066585">Подать заявку</a>',TELEGRAM_ACCOUNT_ID,4264).requestHref,
  "/blogger/project/request?project_id=4264&account_id=3066585");


// 1b. extractTileSlice keeps inner pb-tile-*-copy / -ord / -promocode buttons inside account slice
const nestedButtonsHtml = `
  <div id="pb-tile-3066585">
    Аккаунт одобрен smart_zakupka
    <a id="pb-tile-788883645-copy" data-clipboard-text="https://mgnt1.prfl.me/smart_zakupka/tijbwj?erid=2RanykUjPUp">copy</a>
    <a id="pb-tile-1491938365-ord" data-clipboard-text="erid: 2RanykUjPUp">ord</a>
    <a id="pb-tile-86938603-promocode" data-clipboard-text="PRF519RYTF">code</a>
  </div>
  <div id="pb-tile-3074542">Аккаунт одобрен promofact.ru https://mgnt1.prfl.me/sites/wrong?erid=WRONG</div>
`;
const tgSlice = extractTileSlice(nestedButtonsHtml, TELEGRAM_ACCOUNT_ID) || "";
assert.ok(tgSlice.includes("https://mgnt1.prfl.me/smart_zakupka/tijbwj?erid=2RanykUjPUp"), "extractTileSlice must not truncate at pb-tile-*-copy");
assert.ok(tgSlice.includes("PRF519RYTF"), "extractTileSlice must retain inner promocodes");
assert.equal(tgSlice.includes("/sites/wrong"), false, "extractTileSlice must still stop at next account tile pb-tile-3074542");

// 2. Canonical store slug resolution
assert.equal(resolveStoreSlug(3611, "Мегамаркет СРА"), "megamarket");
assert.equal(resolveStoreSlug(1135, "Яндекс Путешествия"), "yandeks-puteshestviya");
assert.equal(resolveStoreSlug(4815, "Сберздоровье_Умные устройства"), "sberzdorovie");
assert.equal(resolveStoreSlug(2004, "Яндекс Аптеки"), "yandeks-apteki");
assert.equal(resolveStoreSlug(832, "Альфа-Банк. Альфа Карта дебетовая"), "alfa-bank");
assert.equal(resolveStoreSlug(4383, "Вклад в Сбере"), "vklad-v-sbere");
assert.equal(resolveStoreSlug(1174, ""), "randewoo");
assert.equal(resolveStoreSlug(2584, ""), "eeeeeee-ex-ebidoebi");
assert.equal(resolveStoreSlug(4247, "Нетология"), "netology");
assert.equal(isProjectAllowed(2728, "Благотворительный Фонд", WEBSITE_ACCOUNT_ID), false);

// 3. Runtime dynamic overdue ERIDs never mutate OVERDUE_PLACEMENT_ERIDS.size (91 contract)
assert.equal(OVERDUE_PLACEMENT_ERIDS.size, 91);
const testErid = "2RanyAUTOTEST99";
assert.equal(carriesOverduePlacement({ affiliate: { link: `https://x.prfl.me/s?erid=${testErid}`, landingLink: "", ordMarker: testErid, ordText: "" } }), false);
assert.equal(addRuntimeOverdueErids([testErid, "2Ranymq94ZR"]), 1);
assert.equal(carriesOverduePlacement({ affiliate: { link: `https://x.prfl.me/s?erid=${testErid}`, landingLink: "", ordMarker: testErid, ordText: "" } }), true);
assert.equal(OVERDUE_PLACEMENT_ERIDS.size, 91);

// 4. API route auth boundary (must fail closed on missing or invalid secret)
const prevSecret = process.env.TELEGRAM_POSTING_SECRET;
process.env.TELEGRAM_POSTING_SECRET = "unit-secret-123";
try {
  const unauthRes = await GET(new NextRequest("https://promofact.ru/api/perfluence-live/autopilot"));
  assert.equal(unauthRes.status, 401);
  const wrongRes = await POST(new NextRequest("https://promofact.ru/api/perfluence-live/autopilot", {
    method: "POST",
    headers: { Authorization: "Bearer wrong" },
  }));
  assert.equal(wrongRes.status, 401);
} finally {
  if (prevSecret === undefined) delete process.env.TELEGRAM_POSTING_SECRET;
  else process.env.TELEGRAM_POSTING_SECRET = prevSecret;
}

// 5. HTTP report submission validates Yii2 200 error response vs 302 success
const origFetch = globalThis.fetch;
try {
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (init?.method === "POST") {
      return new Response('<div class="error-summary">Необходимо загрузить скриншот</div>', { status: 200 });
    }
    if (u.includes("/posts/update/")) {
      return new Response('<form><input name="_csrf" value="tok123"><input name="Post[post_link]"></form>', { status: 200 });
    }
    throw new Error("Unexpected URL: " + u);
  };
  const needsShot = await submitPerfluenceReportHttp("s=1", "99999", "https://promofact.ru/store/megamarket");
  assert.equal(needsShot.ok, false);
  assert.equal(needsShot.needsScreenshot, true);

  globalThis.fetch = async (url, init) => {
    if (init?.method === "POST") {
      return new Response("<form><p>Исправьте следующие ошибки: Необходимо заполнить Скрин публикации Проект Мегамаркет</p></form>", { status: 200 });
    }
    return new Response('<form><input name="_csrf" value="tok123"><input name="Post[post_link]"></form>', { status: 200 });
  };
  const needsShotSummary = await submitPerfluenceReportHttp("s=1", "99999", "https://promofact.ru/store/megamarket");
  assert.equal(needsShotSummary.ok, false);
  assert.equal(needsShotSummary.needsScreenshot, true);

  globalThis.fetch = async (url, init) => {
    if (init?.method === "POST") {
      return new Response("", { status: 302, headers: { location: "/posts" } });
    }
    return new Response('<form><input name="_csrf" value="tok123"><input name="Post[post_link]"></form>', { status: 200 });
  };
  const okRes = await submitPerfluenceReportHttp("s=1", "99999", "https://promofact.ru/store/megamarket");
  assert.equal(okRes.ok, true);
  assert.equal(okRes.needsScreenshot, false);
} finally {
  globalThis.fetch = origFetch;
}

// 6. VPS bash cron script must keep Unix LF endings
const cronBytes = fs.readFileSync("scripts/vps-autopilot-cron.sh", "utf8");
assert.equal(cronBytes.includes("\r\n"), false, "vps-autopilot-cron.sh must use LF line endings for Ubuntu bash");
assert.ok(WEBSITE_ACCOUNT_ID === "3074542" && TELEGRAM_ACCOUNT_ID === "3066585");

// 7. Paused publisher stores (1409 WinLab) are blocked across both accounts & TG backlog cap constant
assert.equal(resolveStoreSlug(1409, "WinLab"), "winlab");
assert.equal(isProjectAllowed(1409, "WinLab", WEBSITE_ACCOUNT_ID), false);
assert.equal(isProjectAllowed(1409, "WinLab", TELEGRAM_ACCOUNT_ID), false);
assert.equal(isProjectAllowed(112, "Delimobil", WEBSITE_ACCOUNT_ID), false);
assert.equal(isProjectAllowed(3077, "Netprint", WEBSITE_ACCOUNT_ID), true);
assert.equal(isProjectAllowed(3611, "Мегамаркет СРА", WEBSITE_ACCOUNT_ID), true);
assert.equal(MAX_SCHEDULED_TG_BACKLOG, 3);

// 8. runPerfluenceAutopilotCycle returns scheduledPosts, skips paused 1409 WinLab, and enforces MAX_SCHEDULED_TG_BACKLOG
const prevSessionB64 = process.env.PERFLUENCE_SESSION_B64;
const prevSessionDeployed = process.env.PERFLUENCE_SESSION_B64_DEPLOYED;
const origFetchAutopilot = globalThis.fetch;
try {
  process.env.PERFLUENCE_SESSION_B64 = Buffer.from(
    JSON.stringify({ cookies: [{ domain: ".perfluence.net", name: "_pf_test", value: "1" }] }),
  ).toString("base64");
  delete process.env.PERFLUENCE_SESSION_B64_DEPLOYED;

  const activatedHrefs = [];
  const reportedLinks = [];

  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes("/posts/list/scheduled?page=1")) {
      return new Response(
        [
          '<div class="post-tile-widget"><a href="/posts/update/9001">Edit</a><a href="/project/2233">Яндекс Плюс</a><span title="Аккаунт smart_zakupka"></span></div>',
          '<div class="post-tile-widget"><a href="/posts/update/9002">Edit</a><a href="/project/1483">Ситидрайв</a><span title="Аккаунт smart_zakupka"></span></div>',
          '<div class="post-tile-widget"><a href="/posts/update/9003">Edit</a><a href="/project/4328">Перекрёсток Доставка</a><span title="Аккаунт smart_zakupka"></span></div>',
          '<div class="post-tile-widget"><a href="/posts/update/17464165">Edit</a><a href="/project/1409">WinLab</a><span title="Аккаунт promofact.ru"></span></div>',
        ].join(""),
        { status: 200 },
      );
    }
    if (u.includes("/posts/list/scheduled?page=") || u.includes("/posts/list/approved?page=")) return new Response("<html></html>", { status: 200 });
    if (u.includes("/posts/list/pending_removal?page=")) return new Response("<html></html>", { status: 200 });
    if (u.includes("https://mock.widget/data")) return new Response(JSON.stringify({ data: [] }), { status: 200 });
    if (u.includes("/notifications/block")) return new Response(JSON.stringify({ data: [] }), { status: 200 });
    if (u.includes("/projects/my?page=1")) {
      return new Response('<a href="/project/1409">WinLab</a><a href="/project/3611">Мегамаркет</a>', { status: 200 });
    }
    if (u.includes("/projects")) return new Response("<html></html>", { status: 200 });
    if (u.includes("/project/1409/accounts")) {
      return new Response(
        `<title>Проект "WinLab"</title>
         <div id="pb-tile-3066585">Аккаунт одобрен smart_zakupka <a href="/blogger/posts/create-publication?projectId=1409&amp;landing_id=1&amp;accountId=3066585">Получить промокод</a></div>
         <div id="pb-tile-3074542">Аккаунт одобрен promofact.ru <a href="/blogger/posts/create-publication?projectId=1409&amp;landing_id=2&amp;accountId=3074542">Получить промокод</a></div>`,
        { status: 200 },
      );
    }
    if (u.includes("/project/3611/accounts")) {
      return new Response(
        `<title>Проект "Мегамаркет"</title>
         <div id="pb-tile-3066585">Аккаунт одобрен smart_zakupka <a href="/blogger/posts/create-publication?projectId=3611&amp;landing_id=101&amp;accountId=3066585">Получить промокод</a></div>
         <div id="pb-tile-3074542">Аккаунт одобрен promofact.ru <a href="/blogger/posts/create-publication?projectId=3611&amp;landing_id=102&amp;accountId=3074542">Получить промокод</a></div>`,
        { status: 200 },
      );
    }
    if (u.includes("/blogger/posts/create-publication")) {
      activatedHrefs.push(u);
      return new Response("ok", { status: 200 });
    }
    if (u.includes("promofact.ru/store/")) {
      reportedLinks.push(u);
      return new Response("not ready", { status: 404 });
    }
    if (init?.method === "POST") return new Response("", { status: 302, headers: { location: "/posts" } });
    throw new Error("Unexpected URL in mock autopilot fetch: " + u);
  };

  const cycle = await runPerfluenceAutopilotCycle({
    dryRun: false,
    widgetUrl: "https://mock.widget/data",
    enableTelegramCleanup: false,
  });
  assert.equal(cycle.scheduledPosts.length, 4);
  assert.equal(activatedHrefs.some((h) => h.includes("projectId=1409")), false, "paused 1409 WinLab must never activate");
  assert.equal(activatedHrefs.some((h) => h.includes(`accountId=${TELEGRAM_ACCOUNT_ID}`)), false, "non-hot TG activation must be gated when scheduledTgCount >= MAX_SCHEDULED_TG_BACKLOG");
  assert.equal(activatedHrefs.some((h) => h.includes("projectId=3611") && h.includes(`accountId=${WEBSITE_ACCOUNT_ID}`)), true, "eligible website landing activates normally");
  assert.equal(reportedLinks.some((u) => u.includes("/store/winlab")), false, "paused 1409 WinLab must not be verified/reported");
} finally {
  globalThis.fetch = origFetchAutopilot;
  if (prevSessionB64 === undefined) delete process.env.PERFLUENCE_SESSION_B64;
  else process.env.PERFLUENCE_SESSION_B64 = prevSessionB64;
  if (prevSessionDeployed !== undefined) process.env.PERFLUENCE_SESSION_B64_DEPLOYED = prevSessionDeployed;
}

// 8b. When allowTelegramForAll + enableRepeatAllWidgetTg are enabled and TG backlog is below cap,
// non-excluded live widget retail projects can repeat for TG while excluded projects are skipped
try {
  process.env.PERFLUENCE_SESSION_B64 = Buffer.from(
    JSON.stringify({ cookies: [{ domain: ".perfluence.net", name: "_pf_test", value: "1" }] }),
  ).toString("base64");
  delete process.env.PERFLUENCE_SESSION_B64_DEPLOYED;

  const tgActivated = [];
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes("/posts/list/scheduled?page=") || u.includes("/posts/list/approved?page=")) return new Response("<html></html>", { status: 200 });
    if (u.includes("/posts/list/pending_removal?page=")) return new Response("<html></html>", { status: 200 });
    if (u.includes("https://mock.widget/data")) {
      return new Response(
        JSON.stringify({ data: [{ project: { id: 2548 } }, { project: { id: 4264 } }] }),
        { status: 200 },
      );
    }
    if (u.includes("/notifications/block")) return new Response(JSON.stringify({ data: [] }), { status: 200 });
    if (u.includes("/projects/my?page=1")) {
      return new Response('<a href="/project/2548">М.Косметик</a><a href="/project/4264">Пятёрочка</a>', { status: 200 });
    }
    if (u.includes("/projects")) return new Response("<html></html>", { status: 200 });
    if (u.includes("/project/2548/accounts")) {
      return new Response(
        `<title>Проект "М.Косметик"</title>
         <div id="pb-tile-3066585">Аккаунт одобрен smart_zakupka <a href="/blogger/posts/create-publication?projectId=2548&amp;landing_id=201&amp;accountId=3066585">Повторить публикацию</a></div>`,
        { status: 200 },
      );
    }
    if (u.includes("/project/4264/accounts")) {
      return new Response(
        `<title>Проект "Пятёрочка"</title>
         <div id="pb-tile-3066585">Аккаунт одобрен smart_zakupka
          <a href="/blogger/posts/create-publication?projectId=3716&amp;landing_id=999&amp;accountId=3066585">Повторить публикацию</a>
          <a href="/blogger/posts/create-publication?projectId=4264&amp;landing_id=202&amp;accountId=3066585">Повторить публикацию</a></div>`,
        { status: 200 },
      );
    }
    if (u.includes("/blogger/posts/create-publication")) {
      tgActivated.push(u);
      return new Response("ok", { status: 200 });
    }
    if (init?.method === "POST") return new Response("", { status: 302, headers: { location: "/posts" } });
    throw new Error("Unexpected URL in mock 8b fetch: " + u);
  };

  await runPerfluenceAutopilotCycle({
    dryRun: false,
    widgetUrl: "https://mock.widget/data",
    enableTelegramCleanup: false,
    allowTelegramForAll: true,
    enableRepeatAllWidgetTg: true,
    excludeTelegramProjectIds: [2548],
  });
  assert.equal(tgActivated.some((h) => h.includes("projectId=2548")), false, "Recently posted project 2548 must stay excluded");
  assert.equal(tgActivated.some((h) => h.includes("projectId=3716")), false, "Wrong-project Telegram mutation never reaches the provider");
  assert.equal(tgActivated.some((h) => h.includes("projectId=4264") && h.includes(`accountId=${TELEGRAM_ACCOUNT_ID}`)), true, "Eligible live retail project 4264 must repeat-activate for @smart_zakupka");
} finally {
  globalThis.fetch = origFetchAutopilot;
  if (prevSessionB64 === undefined) delete process.env.PERFLUENCE_SESSION_B64;
  else process.env.PERFLUENCE_SESSION_B64 = prevSessionB64;
  if (prevSessionDeployed !== undefined) process.env.PERFLUENCE_SESSION_B64_DEPLOYED = prevSessionDeployed;
}

// 9. submitReportPlaywright uploads strictly into #post-screen_post container and rejects Yii2 errors
function makeFakeLocator(actions, key) {
  const self = {
    count: async () => (key === 'input[name="PostForm[screen_post]"]' || key.includes(":visible") ? 0 : 1),
    first: () => self,
    last: () => self,
    locator: (sub) => makeFakeLocator(actions, `${key} >> ${sub}`),
    fill: async (val) => {
      actions.fills.push({ key, val });
    },
    selectOption: async (val) => {
      actions.selects.push({ key, val });
    },
    click: async () => {
      actions.clicks.push(key);
    },
    isChecked: async () => true,
    check: async () => {},
    setInputFiles: async (file) => {
      actions.files.push({ key, file });
    },
    inputValue: async () => "@s3cloud/screens/test-proof.png",
  };
  return self;
}

function createFakeChromium({ failValidation = false } = {}) {
  const actions = { fills: [], selects: [], clicks: [], files: [], evaluated: [] };
  const engine = {
    actions,
    launch: async () => ({
      newPage: async () => ({
        goto: async () => {},
        waitForTimeout: async () => {},
        screenshot: async () => {},
        close: async () => {},
      }),
      newContext: async () => ({
        newPage: async () => {
          let currentUrl = "https://dash.perfluence.net/posts/update/17495973";
          return {
            goto: async (url) => {
              currentUrl = url;
            },
            url: () => currentUrl,
            locator: (sel) => makeFakeLocator(actions, sel),
            waitForFunction: async (fn, arg) => {
              actions.evaluated.push({ fn: fn.toString(), arg });
            },
            waitForTimeout: async () => {},
            waitForNavigation: async () => {
              if (!failValidation) currentUrl = "https://dash.perfluence.net/posts/list/published";
            },
            evaluate: async () =>
              failValidation
                ? "Исправьте следующие ошибки: Необходимо заполнить Скрин публикации"
                : "Опубликован",
          };
        },
      }),
      close: async () => {},
    }),
  };
  return engine;
}

const okChromium = createFakeChromium({ failValidation: false });
const pwRes = await submitReportPlaywright("17495973", "https://promofact.ru/store/megamarket", {
  headless: true,
  _storageState: {},
  _chromium: okChromium,
});
assert.equal(pwRes.success, true);
assert.equal(okChromium.actions.files.length, 1);
assert.ok(
  okChromium.actions.files[0].key.includes("#post-screen_post") &&
    okChromium.actions.files[0].key.includes('input[type="file"][name="img"]'),
  `must target #post-screen_post ancestor file input, got: ${okChromium.actions.files[0].key}`,
);

const failChromium = createFakeChromium({ failValidation: true });
await assert.rejects(
  submitReportPlaywright("17495973", "https://promofact.ru/store/megamarket", {
    headless: true,
    _storageState: {},
    _chromium: failChromium,
  }),
  /Perfluence отклонил форму поста #17495973/,
);

// 10. submitReportHttp uploads PNG via /upload/image/post_screen and re-submits Post[screen_post] over HTTP
const prevB64Http = process.env.PERFLUENCE_SESSION_B64;
const origFetchReport = globalThis.fetch;
let postAttempts = 0;
let uploadedScreenPayload = false;
try {
  process.env.PERFLUENCE_SESSION_B64 = Buffer.from(
    JSON.stringify({ cookies: [{ domain: ".perfluence.net", name: "_pf_http", value: "ok" }] }),
  ).toString("base64");

  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes("/posts/update/8888888") && (!init?.method || init.method === "GET")) {
      return new Response(
        '<meta name="csrf-token" content="meta_tok"><form><input name="_csrf" value="form_tok"><input name="Post[post_link]"><input id="post-screen_post" name="Post[screen_post]"><input type="hidden" value="/upload/image/post_screen"></form>',
        { status: 200 },
      );
    }
    if (u.includes("/upload/image/post_screen") && init?.method === "POST") {
      uploadedScreenPayload = init.body instanceof FormData;
      return new Response(JSON.stringify({ success: true, filename: "@s3cloud/screens/http-proof.png" }), {
        status: 200,
      });
    }
    if (u.includes("/posts/update/8888888") && init?.method === "POST") {
      postAttempts += 1;
      const bodyStr = String(init.body || "");
      if (postAttempts === 1) {
        assert.equal(bodyStr.includes("screen_post"), false);
        return new Response("<div>Исправьте следующие ошибки: Необходимо заполнить Скрин публикации</div>", {
          status: 200,
        });
      }
      assert.ok(
        bodyStr.includes("Post%5Bscreen_post%5D=%40s3cloud%2Fscreens%2Fhttp-proof.png"),
        `second POST must include Post[screen_post], got: ${bodyStr}`,
      );
      return new Response("", { status: 302, headers: { location: "/posts/update/8888888" } });
    }
    throw new Error("Unexpected fetch URL in Test 10: " + u);
  };

  const httpShotRes = await submitReportHttp("8888888", "https://t.me/smart_zakupka/132", {
    headless: true,
    _chromium: okChromium,
  });
  assert.equal(uploadedScreenPayload, true);
  assert.equal(postAttempts, 2);
  assert.equal(httpShotRes.success, true);
  assert.equal(httpShotRes.method, "http-screenshot");
  assert.equal(httpShotRes.screenKey, "@s3cloud/screens/http-proof.png");
} finally {
  globalThis.fetch = origFetchReport;
  if (prevB64Http === undefined) delete process.env.PERFLUENCE_SESSION_B64;
  else process.env.PERFLUENCE_SESSION_B64 = prevB64Http;
}

// 11. isActivationResponseAccepted rejects Perfluence moderation modals and alert errors
assert.equal(
  isActivationResponseAccepted({
    ok: true,
    status: 200,
    html: JSON.stringify({
      actions: [
        {
          action: "open-url-modal",
          href: "/blogger/posts/request-promo-with-moderation?projectId=2576&accountId=3074542",
        },
      ],
    }),
    location: null,
  }),
  false,
);
assert.equal(
  isActivationResponseAccepted({
    ok: true,
    status: 200,
    html: JSON.stringify({
      actions: [
        {
          action: "open-modal",
          content: '<div class="alert alert-info">У тебя уже есть запланированная публикация</div>',
        },
      ],
    }),
    location: null,
  }),
  false,
);
assert.equal(
  isActivationResponseAccepted({
    ok: true,
    status: 200,
    html: JSON.stringify({ actions: [{ action: "reload" }] }),
    location: null,
  }),
  true,
);
assert.equal(
  isActivationResponseAccepted({ ok: false, status: 302, html: "", location: "/posts/update/123" }),
  true,
);
assert.equal(
  isActivationResponseAccepted({ ok: false, status: 302, html: "", location: "/site/login" }),
  false,
);

// 12. VPS route suppresses Telegram notification spam when only moderation modals and pending screenshots exist
const prevRouteSecret = process.env.TELEGRAM_POSTING_SECRET;
const prevAdminChat = process.env.TELEGRAM_ADMIN_CHAT_ID;
const prevBotTok = process.env.TELEGRAM_BOT_TOKEN;
const prevBotTokDep = process.env.TELEGRAM_BOT_TOKEN_DEPLOYED;
const prevSess12 = process.env.PERFLUENCE_SESSION_B64;
const prevSessDep12 = process.env.PERFLUENCE_SESSION_B64_DEPLOYED;
const prevWidget12 = process.env.PERFLUENCE_WIDGET_URL;
const origFetchRoute = globalThis.fetch;
let tgCalls = 0;
try {
  process.env.TELEGRAM_POSTING_SECRET = "route-secret-12";
  process.env.TELEGRAM_ADMIN_CHAT_ID = "999999999";
  process.env.TELEGRAM_BOT_TOKEN = "123456:TEST";
  delete process.env.TELEGRAM_BOT_TOKEN_DEPLOYED;
  delete process.env.PERFLUENCE_WIDGET_URL;
  delete process.env.PERFLUENCE_SESSION_B64_DEPLOYED;
  process.env.PERFLUENCE_SESSION_B64 = Buffer.from(
    JSON.stringify({ cookies: [{ domain: ".perfluence.net", name: "_pf_vps", value: "ok" }] }),
  ).toString("base64");

  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes("api.telegram.org")) {
      tgCalls += 1;
      return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), { status: 200 });
    }
    if (u.includes("/posts/list/scheduled?page=1")) {
      return new Response(
        '<div class="post-tile-widget"><a href="/posts/update/17496042">Edit</a><a href="/project/1483">Ситидрайв</a><span title="Аккаунт promofact.ru"></span></div>',
        { status: 200 },
      );
    }
    if (
      u.includes("/posts/list/scheduled?page=") ||
      u.includes("/posts/list/approved?page=") ||
      u.includes("/posts/list/pending_removal?page=")
    ) {
      return new Response("<html></html>", { status: 200 });
    }
    if (u.includes("/notifications/block")) {
      return new Response(JSON.stringify({ data: [] }), { status: 200 });
    }
    if (u.includes("/projects/my?page=1")) {
      return new Response('<a href="/project/2576">Проект 2576</a>', { status: 200 });
    }
    if (u.includes("/projects")) {
      return new Response("<html></html>", { status: 200 });
    }
    if (u.includes("/project/2576/accounts")) {
      return new Response(
        `<title>Проект "2576"</title>
         <div id="pb-tile-3074542">Аккаунт одобрен promofact.ru <a href="/blogger/posts/create-publication?projectId=2576&amp;landing_id=12800&amp;accountId=3074542">Получить промокод</a></div>`,
        { status: 200 },
      );
    }
    if (u.includes("/blogger/posts/create-publication")) {
      return new Response(
        JSON.stringify({
          actions: [
            {
              action: "open-url-modal",
              href: "/blogger/posts/request-promo-with-moderation?projectId=2576&accountId=3074542&landing_id=12800",
            },
          ],
        }),
        { status: 200 },
      );
    }
    if (u.includes("/store/citydrive")) {
      return new Response('<a href="https://cd.prfl.me/a?erid=2RanyTest123">erid: 2RanyTest123</a>', { status: 200 });
    }
    if (u.includes("/posts/update/17496042")) {
      if (init?.method === "POST") {
        return new Response("<div>Исправьте следующие ошибки: Необходимо заполнить Скрин публикации</div>", {
          status: 200,
        });
      }
      return new Response('<form><input name="_csrf" value="tok"><input name="Post[post_link]"></form>', { status: 200 });
    }
    throw new Error("Unexpected URL in Test 12: " + u);
  };

  const apiRes = await POST(
    new NextRequest("https://promofact.ru/api/perfluence-live/autopilot", {
      method: "POST",
      headers: { Authorization: "Bearer route-secret-12" },
    }),
  );
  assert.equal(apiRes.status, 200);
  const apiJson = await apiRes.json();
  assert.equal(apiJson.ok, true);
  assert.equal(apiJson.report.activatedLandings.length, 0);
  assert.equal(apiJson.report.needsScreenshotPosts.length, 1);
  assert.equal(tgCalls, 0, "idle VPS cycle with only modal rejections + pending screenshot must not spam Telegram");

  // Timeout on one Perfluence project page must not abort runPerfluenceAutopilotCycle
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("/posts/list/") || u.includes("/notifications/block") || u.includes("/projects")) {
      return new Response(u.includes("/projects/my?page=1") ? '<a href="/project/2576">Проект</a>' : "<html></html>", {
        status: 200,
      });
    }
    if (u.includes("/posts")) {
      return new Response("<html></html>", { status: 200 });
    }
    throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
  };
  const timeoutSafeReport = await runPerfluenceAutopilotCycle({
    dryRun: false,
    enablePendingRemovalSync: false,
    enableTelegramCleanup: false,
    enableAutoReportSite: false,
  });
  assert.equal(timeoutSafeReport.sessionExpired, false);
  assert.equal(timeoutSafeReport.myProjectIds.length, 1);
} finally {
  globalThis.fetch = origFetchRoute;
  if (prevRouteSecret === undefined) delete process.env.TELEGRAM_POSTING_SECRET;
  else process.env.TELEGRAM_POSTING_SECRET = prevRouteSecret;
  if (prevAdminChat === undefined) delete process.env.TELEGRAM_ADMIN_CHAT_ID;
  else process.env.TELEGRAM_ADMIN_CHAT_ID = prevAdminChat;
  if (prevBotTok === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
  else process.env.TELEGRAM_BOT_TOKEN = prevBotTok;
  if (prevBotTokDep !== undefined) process.env.TELEGRAM_BOT_TOKEN_DEPLOYED = prevBotTokDep;
  if (prevSess12 === undefined) delete process.env.PERFLUENCE_SESSION_B64;
  else process.env.PERFLUENCE_SESSION_B64 = prevSess12;
  if (prevSessDep12 !== undefined) process.env.PERFLUENCE_SESSION_B64_DEPLOYED = prevSessDep12;
  if (prevWidget12 !== undefined) process.env.PERFLUENCE_WIDGET_URL = prevWidget12;
}

// 13. Approved tab (/posts/list/approved) is scanned alongside /posts/list/scheduled and parses tiles with <img> logo link first
const prevSess13 = process.env.PERFLUENCE_SESSION_B64;
const origFetch13 = globalThis.fetch;
try {
  process.env.PERFLUENCE_SESSION_B64 = Buffer.from(
    JSON.stringify({ cookies: [{ domain: ".perfluence.net", name: "_pf_test13", value: "1" }] }),
  ).toString("base64");
  const submittedUrls13 = [];
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes("/posts/list/approved?page=1")) {
      return new Response(
        `<div class="post-tile-widget"><div class="card-post-approved">
          <a href="/project/2576/view"><img src="https://s3sc.perfluence.net/logo.png" alt=""></a>
          <a href="/project/2576/view">СберПрайм</a>
          <a href="/profile/update-account-new/3074542">promofact.ru</a>
          <a href="/posts/update/17536311">Детали</a>
        </div></div>`,
        { status: 200 },
      );
    }
    if (u.includes("/posts/list/") || u.includes("/notifications/block") || u.includes("/projects")) {
      return new Response("<html></html>", { status: 200 });
    }
    if (u.includes("/store/sberprime")) {
      return new Response('<a href="https://sberprime.prfl.me/sites/abc?erid=2RanynKJ5mN">erid: 2RanynKJ5mN</a>', {
        status: 200,
      });
    }
    if (u.includes("/posts/update/17536311")) {
      if (init?.method === "POST") {
        submittedUrls13.push(String(init.body || ""));
        return new Response("", { status: 302, headers: { location: "/posts" } });
      }
      return new Response('<form><input name="_csrf" value="tok13"><input name="Post[post_link]"></form>', {
        status: 200,
      });
    }
    throw new Error("Unexpected URL in Test 13: " + u);
  };
  const approvedCycle = await runPerfluenceAutopilotCycle({
    dryRun: false,
    enablePendingRemovalSync: false,
    enableTakeAvailable: false,
    enableActivateNewLandings: false,
    enableRepeatMissing: false,
    enableTelegramCleanup: false,
  });
  assert.equal(approvedCycle.scheduledPosts.length, 1);
  assert.equal(approvedCycle.scheduledPosts[0].postId, "17536311");
  assert.equal(approvedCycle.scheduledPosts[0].projectName, "СберПрайм");
  assert.equal(approvedCycle.scheduledPosts[0].accountId, WEBSITE_ACCOUNT_ID);
  assert.equal(approvedCycle.reportedSitePosts.length, 1);
  assert.equal(approvedCycle.reportedSitePosts[0].slug, "sberprime");
  assert.ok(submittedUrls13[0].includes("promofact.ru%2Fstore%2Fsberprime"));
} finally {
  globalThis.fetch = origFetch13;
  if (prevSess13 === undefined) delete process.env.PERFLUENCE_SESSION_B64;
  else process.env.PERFLUENCE_SESSION_B64 = prevSess13;
}

console.log("PASS: Perfluence autopilot parsing, safety denylist, API auth, Yii2 validation, Netprint pause, TG cap, #post-screen_post upload, HTTP screenshot upload, modal rejection & idle alert suppression");

// Actual report submission HTTP/PW helpers, never perform a real request.
const policy = await import('../src/lib/telegramPublicationPolicy.mjs');
const socialDeadline=Date.parse('2026-12-30T21:00:00Z');
const siteReport='https://promofact.ru/store/test';
const tgReport='https://t.me/fixture/123';
const ytReport='https://youtu.be/fixture';
const siteHeading='Пост promofact.ru для проекта «Тест»';
const tgHeading='Пост smart_zakupka для проекта «Тест»';
assert.equal(policy.reportFormAllowed(siteReport,siteHeading,socialDeadline),true);
assert.equal(policy.reportFormAllowed(siteReport,tgHeading,socialDeadline),false);
assert.equal(policy.reportFormAllowed(siteReport,'',socialDeadline),false);
assert.equal(policy.reportFormAllowed(tgReport,tgHeading,socialDeadline-1),true);
assert.equal(policy.reportFormAllowed(tgReport,tgHeading,socialDeadline),false);
assert.equal(policy.reportFormAllowed(ytReport,tgHeading,socialDeadline),false);
assert.equal(policy.reportFormAllowed(ytReport,'Пост Youtube для проекта «СберДевайсы»',Date.parse('2026-12-25T00:00:00+03:00')),false);
const oldClock=Date.now, oldGlobalFetch=globalThis.fetch;
const calls=[];
try {
  Date.now=()=>socialDeadline;
  globalThis.fetch=async(url,init)=>{calls.push({url:String(url),method:init?.method||'GET'});return new Response(init?.method==='POST'?'':`<h1>${siteHeading}</h1><input name="_csrf" value="fixture"><input name="Post[post_link]">`,{status:init?.method==='POST'?302:200});};
  for(const url of [tgReport,ytReport]) {
    assert.equal((await submitPerfluenceReportHttp('fixture','123',url)).reason,'SOCIAL_PUBLICATION_RESTRICTED');
    await assert.rejects(submitReportHttp('123',url),/restricted/i);
    await assert.rejects(submitReportPlaywright('123',url),/restricted/i);
  }
  assert.equal(calls.length,0);
  assert.equal((await submitPerfluenceReportHttp('fixture','123',siteReport)).ok,true);
  assert.deepEqual(calls.map(c=>c.method),['GET','POST']);
  calls.length=0;
  Date.now=()=>socialDeadline-1;
  globalThis.fetch=async(url,init)=>{calls.push({url:String(url),method:init?.method||'GET'});Date.now=()=>socialDeadline;return new Response(`<h1>${tgHeading}</h1><input name="_csrf" value="fixture"><input name="Post[post_link]">`);};
  assert.equal((await submitPerfluenceReportHttp('fixture','123',tgReport)).reason,'SOCIAL_PUBLICATION_RESTRICTED');
  assert.deepEqual(calls.map(c=>c.method),['GET']);
} finally {Date.now=oldClock;globalThis.fetch=oldGlobalFetch;}
console.log('Perfluence report deadline: TG/YouTube refusal, verified site submission, final form race PASS');
