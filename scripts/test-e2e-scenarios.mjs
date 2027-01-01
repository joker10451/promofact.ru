import { spawn as cpSpawn, execSync } from "node:child_process";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert";
import { chromium, firefox, webkit } from "playwright";
import { isCouponActive } from "../src/lib/couponExpiry.ts";

const PORT = 3456;
const BASE_URL = `http://localhost:${PORT}`;

async function waitForServer(url, timeoutMs = 40000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      await new Promise((resolve, reject) => {
        const req = http.get(url, (res) => {
          if (res.statusCode && res.statusCode < 500) {
            resolve();
          } else {
            reject(new Error(`Status ${res.statusCode}`));
          }
        });
        req.on("error", reject);
        req.setTimeout(2000, () => {
          req.destroy();
          reject(new Error("Timeout"));
        });
      });
      return true;
    } catch {
      await new Promise((r) => setTimeout(r, 600));
    }
  }
  throw new Error(`Server did not respond at ${url} within ${timeoutMs}ms`);
}

let server = null;
const isWin = process.platform === "win32";

const cleanup = () => {
  if (server) {
    if (isWin) {
      try {
        cpSpawn("taskkill", ["/pid", String(server.pid), "/f", "/t"], { stdio: "ignore" });
      } catch {}
    } else {
      try {
        process.kill(-server.pid, "SIGKILL");
      } catch {
        try {
          server.kill("SIGKILL");
        } catch {}
      }
    }
  }
};

process.on("exit", cleanup);
process.on("SIGINT", () => { cleanup(); process.exit(1); });
process.on("SIGTERM", () => { cleanup(); process.exit(1); });

async function run() {
  console.log("================================================================================");
  console.log("🚀 ЗАПУСК РАСШИРЕННЫХ E2E СЦЕНАРИЕВ ДЛЯ PROMOFACT (PLAYWRIGHT)");
  console.log("================================================================================");

  console.log(`[1/3] Запуск локального production-сервера на порту ${PORT}...`);
  if (isWin) {
    try {
      execSync(`for /f "tokens=5" %a in ('netstat -aon ^| findstr :${PORT}') do taskkill /f /pid %a`, { stdio: "ignore", shell: "cmd.exe" });
    } catch {}
    server = cpSpawn("npx", ["next", "start", "-p", String(PORT)], {
      shell: true,
      stdio: "ignore",
      cwd: process.cwd(),
      env: { ...process.env, PORT: String(PORT), E2E_FIXTURES: "true" },
    });
  } else {
    server = cpSpawn("npx", ["next", "start", "-p", String(PORT)], {
      stdio: "ignore",
      cwd: process.cwd(),
      detached: true,
      env: { ...process.env, PORT: String(PORT), E2E_FIXTURES: "true" },
    });
  }

  try {
    await waitForServer(`${BASE_URL}/`);
    // Прогрев динамического API поиска для исключения задержек холодного старта в CI
    await fetch(`${BASE_URL}/api/search?q=farfor`).catch(() => {});
    console.log("✓ Сервер готов и отвечает 200 OK");

    const browser = await chromium.launch({ headless: true });
    const afterScreenshotsDir = path.resolve("./audit-screenshots/after");
    fs.mkdirSync(afterScreenshotsDir, { recursive: true });

    let passedTests = 0;
    const totalTests = 18;

    // --- СЦЕНАРИЙ 1: Найти магазин через поиск (раскладка, транслит) ---
    console.log("\n[Тест 1] Сценарий: Найти магазин через поиск (опечатка раскладки, транслит, клавиатура)");
    {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await context.newPage();
      await page.goto(`${BASE_URL}/`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(1500);

      const searchTrigger = page.locator('button[aria-label="Поиск по магазинам и купонам"]').first();
      await searchTrigger.click();

      const searchModal = page.locator('div[role="dialog"][aria-label="Поиск по магазинам и купонам"]');
      await searchModal.waitFor({ state: "visible", timeout: 5000 });

      const searchInput = searchModal.locator('input[type="search"]');
      await searchInput.waitFor({ state: "visible", timeout: 3000 });
      // Вводим опечатку раскладки: "афкащк" (farfor в русской раскладке)
      const query = "афкащк";

      const responsePromise = page.waitForResponse((response) => {
        try {
          const url = new URL(response.url());
          return (
            url.pathname === "/api/search" &&
            url.searchParams.get("q") === query &&
            response.status() === 200
          );
        } catch {
          return false;
        }
      });

      // Hold the destination response to verify both prefetch and pending feedback.
      let releaseStore;
      const holdStore = new Promise((resolve) => { releaseStore = resolve; });
      await page.route((url) => url.pathname === "/store/farfor", async (route) => {
        await holdStore;
        await route.continue().catch(() => {});
      });
      const storePrefetch = page.waitForRequest((request) => {
        const url = new URL(request.url());
        return url.pathname === "/store/farfor" && request.headers().rsc === "1";
      }, { timeout: 10000 });

      await searchInput.fill("");
      await searchInput.pressSequentially(query, { delay: 30 });

      const response = await responsePromise;
      const data = await response.json();

      // Проверяем, что API действительно вернул Farfor в результатах поиска
      assert.match(JSON.stringify(data), /farfor/i, "API /api/search должен вернуть объект с магазином farfor");

      const farforItem = searchModal.locator('a[href="/store/farfor"]').first();
      await farforItem.waitFor({ state: "visible", timeout: 10000 });
      console.log("  ✓ Поиск находит 'FARFOR' по опечатке клавиатуры 'афкащк'");

      try {
        await storePrefetch;
        await farforItem.click();
        const pending = page.getByRole("status").filter({ hasText: "Открываем магазин…" });
        await pending.waitFor({ state: "visible", timeout: 5000 });
      } finally {
        releaseStore();
      }
      await page.waitForURL("**/store/farfor", { timeout: 10000, waitUntil: "domcontentloaded" });
      await page.getByRole("heading", { level: 1 }).filter({ hasText: /farfor/i }).waitFor({ state: "visible" });
      console.log("  ✓ Страница магазина загружается заранее, ожидание видно после клика");

      await context.close();
      passedTests++;
    }

    // Store lookup must not wait for the full coupon/category search.
    {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await context.newPage();
      let indexRequests = 0;
      let releaseFullSearch;
      const holdFullSearch = new Promise((resolve) => { releaseFullSearch = resolve; });
      await page.route("**/api/search/stores", async (route) => {
        indexRequests++;
        await route.continue();
      });
      await page.route("**/api/search?*", async (route) => {
        await holdFullSearch;
        await route.abort().catch(() => {});
      });
      try {
        await page.goto(`${BASE_URL}/`, { waitUntil: "domcontentloaded" });
        const hero = page.getByPlaceholder("Магазин или промокод", { exact: true });
        const response = page.waitForResponse((res) => new URL(res.url()).pathname === "/api/search/stores" && res.ok());
        const fullSearchStarted = () => page.waitForRequest((req) => new URL(req.url()).pathname === "/api/search");
        const heroSearchStarted = fullSearchStarted();
        const start = Date.now();
        await hero.fill("афкащк");
        const indexResponse = await response;
        const { stores } = await indexResponse.json();
        assert.ok(stores.some((s) => s.slug === "farfor"));
        assert.ok(stores.every((s) => Object.keys(s).sort().join(",") === "category,logo,name,slug"));
        await page.locator('a[href="/store/farfor"]:visible').filter({ hasText: "Смотреть скидки" }).first()
          .waitFor({ state: "visible", timeout: 5000 });
        console.log(`  ✓ Первый поиск на главной, пока купоны ждут: ${Date.now() - start} мс`);

        await heroSearchStarted;
        await page.locator('button[aria-label="Поиск по магазинам и купонам"]').first().click();
        const dialog = page.getByRole("dialog", { name: "Поиск по магазинам и купонам" });
        const modalInput = dialog.locator('input[type="search"]');
        const modalSearchStarted = fullSearchStarted();
        const warmStart = Date.now();
        await modalInput.fill("афкащк");
        const result = dialog.locator('a[href="/store/farfor"]').first();
        await result.waitFor({ state: "visible", timeout: 3000 });
        console.log(`  ✓ Поиск из шапки с готовым списком: ${Date.now() - warmStart} мс`);
        assert.equal(indexRequests, 1, "Главная и шапка используют один список");
        await modalSearchStarted;
        await result.click();
        await page.waitForURL("**/store/farfor", { timeout: 10000, waitUntil: "domcontentloaded" });

        let fullCatalogRequests = 0;
        page.on("request", (request) => {
          if (new URL(request.url()).pathname === "/api/catalog") fullCatalogRequests++;
        });
        const catalogResponse = page.waitForResponse((res) => {
          const url = new URL(res.url());
          return url.pathname === "/api/catalog/search" && url.searchParams.get("q") === "farfor" && res.ok();
        });
        await page.goto(`${BASE_URL}/catalog?q=farfor`, { waitUntil: "domcontentloaded" });
        await catalogResponse;
        const catalog = page.locator("section#catalog");
        await catalog.locator('[id^="coupon-"]').first().waitFor({ state: "visible", timeout: 5000 });
        assert.equal(fullCatalogRequests, 0, "Deep-linked catalog search must not request the full feed");
        await page.goBack({ waitUntil: "domcontentloaded" });
        await page.waitForURL("**/store/farfor");
        await page.goForward({ waitUntil: "domcontentloaded" });
        await page.waitForURL("**/catalog?q=farfor");
        await catalog.getByText("«farfor»", { exact: true }).waitFor({ state: "visible", timeout: 5000 });
        await catalog.locator('[id^="coupon-"]').first().waitFor({ state: "visible", timeout: 5000 });
        assert.equal(fullCatalogRequests, 0, "Catalog back/forward must not request the full feed");
      } finally {
        releaseFullSearch();
        await context.close();
      }
    }


    // Catalog scoped request compatibility and fallback, isolated network failure.
    {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      await context.addInitScript(() => {
        Object.defineProperty(AbortSignal, "any", { configurable: true, value: undefined });
        Object.defineProperty(AbortSignal, "timeout", { configurable: true, value: undefined });
      });
      const page = await context.newPage();
      let scopedFails = true;
      let fullFails = false;
      let fullRequests = 0;
      let scopedRequests = 0;
      await page.route((url) => new URL(url).pathname === "/api/catalog/search", async (route) => {
        scopedRequests++;
        if (scopedFails) await route.fulfill({ status: 503, body: "synthetic failure" });
        else await route.continue();
      });
      await page.route((url) => new URL(url).pathname === "/api/catalog", async (route) => {
        fullRequests++;
        if (fullFails) await route.fulfill({ status: 503, body: "synthetic failure" });
        else await route.continue();
      });
      try {
        const fallbackResponse = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/catalog" && response.ok());
        await page.goto(`${BASE_URL}/catalog?q=farfor`, { waitUntil: "domcontentloaded" });
        await fallbackResponse;
        const catalog = page.locator("section#catalog");
        await catalog.getByText("«farfor»", { exact: true }).waitFor({ state: "visible", timeout: 10000 });
        await catalog.locator("#coupon-99233301").waitFor({ state: "visible", timeout: 10000 });
        await catalog.getByText("Ищем среди всех предложений каталога...", { exact: true }).waitFor({ state: "hidden", timeout: 10000 });
        assert.equal(scopedRequests, 1, "Older browser must attempt scoped request without AbortSignal.any/timeout");
        assert.equal(fullRequests, 1, "Failed scoped request falls back to full catalog once");

        fullFails = true;
        await page.reload({ waitUntil: "domcontentloaded" });
        await catalog.getByRole("alert").filter({ hasText: "Не удалось загрузить результаты поиска" }).waitFor({ state: "visible", timeout: 10000 });
        assert.equal(await catalog.getByText("Ничего не нашлось", { exact: true }).count(), 0, "Transport failure is not an empty catalog search");
        scopedFails = false;
        const retryResponse = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/catalog/search" && response.ok());
        await catalog.getByRole("button", { name: "Повторить поиск" }).click();
        await retryResponse;
        await catalog.locator("#coupon-99233301").waitFor({ state: "visible", timeout: 10000 });
        await catalog.getByText("Ищем среди всех предложений каталога...", { exact: true }).waitFor({ state: "hidden", timeout: 10000 });
        assert.equal(fullRequests, 2, "Retry succeeds with scoped request and avoids a second full fallback");
        console.log("  ✓ Scoped failure/fallback/explicit retry and older AbortSignal API semantics");

        // The legacy event represents a submitted query, not each keystroke.
        // Hold one old request while the next selection is restored.
        let releaseOld;
        const held = new Promise((resolve) => { releaseOld = resolve; });
        const oldQuery = "zzzz-search-race-old-unique";
        await page.route((url) => new URL(url).pathname === "/api/catalog/search" && new URL(url).searchParams.get("q") === oldQuery, async (route) => {
          await held;
          await route.fulfill({ status: 200, json: { coupons: [] } }).catch(() => {});
        });
        try {
          const oldRequested = page.waitForRequest((request) => new URL(request.url()).searchParams.get("q") === oldQuery, { timeout: 10000 });
          await page.evaluate((q) => window.dispatchEvent(new CustomEvent("promo:search", { detail: q })), oldQuery);
          await oldRequested;
          await page.evaluate(() => window.dispatchEvent(new CustomEvent("promo:search", { detail: "farfor" })));
          await catalog.getByText("«farfor»", { exact: true }).waitFor({ state: "visible", timeout: 10000 });
          await catalog.locator("#coupon-99233301").waitFor({ state: "visible", timeout: 10000 });
          releaseOld();
          await page.waitForTimeout(300);
          assert.equal(await catalog.getByText("«farfor»", { exact: true }).count(), 1);
          assert.equal(await catalog.getByText("Ничего не нашлось", { exact: true }).count(), 0);
          assert.equal(await catalog.locator("#coupon-99233301").count(), 1);
          assert.equal(fullRequests, 2, "Aborted old request must not trigger full catalog fallback");
          console.log("  ✓ Late previous query cannot erase current catalog results");
        } finally { releaseOld(); }
      } finally {
        await context.close();
      }
    }

    // --- СЦЕНАРИЙ 2: Быстрый ввод нескольких запросов (AbortController & Race Conditions) ---
    console.log("\n[Тест 2] Сценарий: Защита от гонок запросов (AbortController) при быстром вводе");
    {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await context.newPage();
      await page.goto(`${BASE_URL}/`, { waitUntil: "domcontentloaded" });

      // Открываем модалку поиска по Cmd/Ctrl+K
      const searchModal = page.locator('div[role="dialog"][aria-label="Поиск по магазинам и купонам"]');
      for (let i = 0; i < 5; i++) {
        await page.keyboard.press("Control+K");
        try {
          await searchModal.waitFor({ state: "visible", timeout: 800 });
          break;
        } catch {}
      }
      await searchModal.waitFor({ state: "visible", timeout: 2000 });

      const searchInput = searchModal.locator('input[type="search"]');
      
      // Имитируем частую смену запросов
      await searchInput.fill("dod");
      await page.waitForTimeout(40);
      await searchInput.fill("dodo");
      await page.waitForTimeout(40);
      await searchInput.fill("");
      await page.waitForTimeout(40);
      await searchInput.fill("farfor");

      // Ждём результатов и убеждаемся, что устаревший ответ dodo не перезаписал farfor
      await page.waitForTimeout(400);
      const farforResult = searchModal.locator('a[href="/store/farfor"]').first();
      await farforResult.waitFor({ state: "visible", timeout: 4000 });

      const dodoResult = searchModal.locator('a[href="/store/dodo-pizza"]').first();
      const isDodoVisible = await dodoResult.isVisible().catch(() => false);
      if (isDodoVisible) {
        throw new Error("Устаревший асинхронный ответ от запроса 'dodo' перезаписал результаты актуального запроса 'farfor'!");
      }
      console.log("  ✓ AbortController предотвратил гонку запросов: отображаются только актуальные результаты");

      // Проверяем закрытие по Escape и возврат фокуса
      await page.keyboard.press("Escape");
      await searchModal.waitFor({ state: "hidden", timeout: 2000 });
      console.log("  ✓ Закрытие модального окна поиска по клавише Escape работает корректно");

      await context.close();
      passedTests++;
    }

    // --- СЦЕНАРИЙ 3: Безопасная аналитика (отсутствие raw query в Яндекс.Метрике) ---
    console.log("\n[Тест 3] Сценарий: Безопасность аналитики (отсутствие передачи поисковых строк и промокодов)");
    {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await context.newPage();

      // Мокируем window.ym для перехвата всех вызовов Метрики
      await page.addInitScript(() => {
        window.__ym_calls = [];
        window.ym = (id, method, goal, params) => {
          window.__ym_calls.push({ id, method, goal, params });
        };
      });

      await page.goto(`${BASE_URL}/`, { waitUntil: "domcontentloaded" });

      // Открываем поиск и вводим запрос с чувствительными словами
      const searchTrigger = page.locator('button[aria-label="Поиск по магазинам и купонам"]').first();
      await searchTrigger.waitFor({ state: "visible" });

      const searchModal = page.locator('div[role="dialog"][aria-label="Поиск по магазинам и купонам"]');
      for (let i = 0; i < 5; i++) {
        await searchTrigger.click();
        try {
          await searchModal.waitFor({ state: "visible", timeout: 800 });
          break;
        } catch {}
      }

      const searchInput = searchModal.locator('input[type="search"]');
      await searchInput.waitFor({ state: "visible", timeout: 2000 });
      const testSecretQuery = "секретный_запрос_12345";
      await searchInput.fill(testSecretQuery);
      // Ждём debounce 200ms и выполнения запроса
      await page.waitForFunction(
        () => (window.__ym_calls || []).some((c) => c.goal === "search_used"),
        { timeout: 4000 }
      );

      // Проверяем перехваченные вызовы Метрики
      const ymCalls = await page.evaluate(() => window.__ym_calls || []);
      const leakedCalls = ymCalls.filter((c) => {
        const json = JSON.stringify(c.params || {});
        return json.includes("секретный_запрос") || json.includes(testSecretQuery);
      });

      if (leakedCalls.length > 0) {
        throw new Error(`Обнаружена утечка сырой поисковой строки в Метрику: ${JSON.stringify(leakedCalls)}`);
      }

      const searchUsedEvents = ymCalls.filter((c) => c.goal === "search_used");
      if (searchUsedEvents.length === 0) {
        throw new Error("Событие search_used не было отправлено!");
      }
      console.log(`  ✓ Событие search_used отправлено безопасно (без raw query): ${JSON.stringify(searchUsedEvents[0].params)}`);

      await context.close();
      passedTests++;
    }

    // --- СЦЕНАРИЙ 4: Click-to-Reveal и достоверное копирование промокода ---
    console.log("\n[Тест 4] Сценарий: Click-to-Reveal и достоверное копирование промокода в буфер обмена");
    {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        permissions: ["clipboard-read", "clipboard-write"],
      });
      await context.route("**/*mc.yandex.ru/**", (route) => route.abort());
      await context.route("**/*prfl.me/**", (route) =>
        route.fulfill({ status: 200, contentType: "text/html", body: "<html><body>Partner</body></html>" })
      );
      const page = await context.newPage();
      await page.goto(`${BASE_URL}/store/farfor`, { waitUntil: "domcontentloaded" });

      // Находим детерминированную фикстуру с промокодом (FARFORTEST1)
      const firstCard = page.locator("#coupon-99233301");
      await firstCard.waitFor({ state: "visible" });

      // The SSR anchor can open a tab before React can reveal or copy the code.
      // The terms portal proves this ticket is interactive without opening a partner link.
      const conditions = firstCard.getByRole("button", { name: "Условия акции", exact: true });
      const termsDialog = page.getByRole("dialog").filter({
        has: page.getByText("Полные условия акции:", { exact: true }),
      });
      for (let attempt = 0; attempt < 5; attempt++) {
        if (await termsDialog.isVisible()) break;
        try {
          await conditions.click({ timeout: 1500 });
          await termsDialog.waitFor({ state: "visible", timeout: 1500 });
          break;
        } catch (error) {
          if (error?.name !== "TimeoutError" || attempt === 4) throw error;
        }
      }
      await termsDialog.getByRole("button", { name: "Закрыть", exact: true }).click();
      await termsDialog.waitFor({ state: "hidden" });

      // До клика промокод замаскирован и отображается ссылка «Показать промокод и перейти в магазин»
      const revealControl = firstCard.locator('a[aria-label="Показать промокод и перейти в магазин"]').first();
      await revealControl.waitFor({ state: "visible" });
      const revealHref = await revealControl.getAttribute("href");
      if (!revealHref || revealHref.startsWith("#")) throw new Error("Кнопка показа кода должна вести на партнёрскую ссылку");
      if ((await revealControl.getAttribute("target")) !== "_blank") throw new Error("Магазин должен открываться в новой вкладке");

      const [popup] = await Promise.all([
        context.waitForEvent("page", { timeout: 5000 }),
        revealControl.click(),
      ]);
      await popup.close().catch(() => {});

      // После Click-to-Reveal появляется открытый код и кнопка «Скопировать промокод ...»
      const copyBtn = firstCard.locator('button[aria-label^="Скопировать промокод "]').first();
      await copyBtn.waitFor({ state: "visible", timeout: 4000 });
      const label = await copyBtn.getAttribute("aria-label");
      const expectedCode = (label || "").replace(/^Скопировать промокод\s+/, "").trim();
      if (!expectedCode) throw new Error("Не найден раскрытый промокод в доступной кнопке");

      const clipboardAfterReveal = await page.evaluate(() => navigator.clipboard.readText());
      if (clipboardAfterReveal !== expectedCode) {
        throw new Error(`Буфер после Click-to-Reveal не совпадает: ожидался "${expectedCode}", получен "${clipboardAfterReveal}"`);
      }

      // Закрываем модальное окно купона, если оно открылось после Click-to-Reveal, чтобы оно не перекрывало карточку
      const modalDialog = page.locator('div[role="dialog"][aria-modal="true"]').first();
      if (await modalDialog.isVisible().catch(() => false)) {
        await page.keyboard.press("Escape");
        await modalDialog.waitFor({ state: "hidden", timeout: 3000 }).catch(() => {});
      }

      // Проверяем повторное копирование только кнопкой кода (без нового перехода)
      await page.evaluate(() => navigator.clipboard.writeText(""));
      await copyBtn.click();
      const copiedBadge = firstCard.getByText("Скопировано!", { exact: true });
      await copiedBadge.waitFor({ state: "visible", timeout: 3000 });

      const clipboardContent = await page.evaluate(() => navigator.clipboard.readText());
      if (clipboardContent !== expectedCode) {
        throw new Error(`Буфер обмена не совпадает: ожидался "${expectedCode}", получен "${clipboardContent}"`);
      }
      console.log(`  ✓ Click-to-Reveal и фактический буфер обмена подтверждены: "${clipboardContent}"`);

      // Проверяем, что Toast НЕ утверждает «Магазин открыт» при обычном копировании
      const toastStatus = page.locator('div[role="status"]');
      const toastText = await toastStatus.innerText();
      if (toastText.includes("Магазин открыт")) {
        throw new Error(`Тост ошибочно утверждает, что магазин открыт, хотя перехода не было: ${toastText}`);
      }
      console.log("  ✓ Уведомление честно сообщает о копировании без ложного утверждения об открытии магазина");

      await context.close();
      passedTests++;
    }

    // --- СЦЕНАРИЙ 5: Отказ доступа к Clipboard API (ручное выделение) ---
    console.log("\n[Тест 5] Сценарий: Обработка отказа доступа к Clipboard API (Fallback ручного копирования)");
    {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      await context.route("**/*prfl.me/**", (route) =>
        route.fulfill({ status: 200, contentType: "text/html", body: "<html><body>Partner</body></html>" })
      );
      const page = await context.newPage();

      // Имитируем отказ Clipboard API (браузер заблокировал доступ или ошибка прав)
      await page.addInitScript(() => {
        try {
          if (navigator.clipboard) {
            navigator.clipboard.writeText = () => Promise.reject(new Error("Permission denied by user"));
          } else {
            Object.defineProperty(navigator, "clipboard", {
              value: {
                writeText: () => Promise.reject(new Error("Permission denied by user")),
                readText: () => Promise.reject(new Error("Permission denied by user")),
              },
              configurable: true,
            });
          }
        } catch {}
      });

      await page.goto(`${BASE_URL}/store/farfor`, { waitUntil: "domcontentloaded" });

      const firstCard = page.locator("#coupon-99233301");
      await firstCard.waitFor({ state: "visible" });
      const revealControl = firstCard.locator('a[aria-label="Показать промокод и перейти в магазин"]').first();
      await revealControl.waitFor({ state: "visible" });

      // Нажимаем показать/скопировать и ожидаем блок ручного ввода (с повтором, если в CI гидратация ещё завершалась)
      const fallbackAlert = firstCard.locator('div[role="alert"]');
      let alertVisible = false;
      for (let attempt = 0; attempt < 3; attempt++) {
        await revealControl.click().catch(() => {});
        // После первого клика может появиться кнопка "Повторить копирование" / revealed copyBtn
        const details = page.locator('div[role="dialog"][aria-modal="true"]');
        if (await details.isVisible()) {
          await page.keyboard.press("Escape");
          await details.waitFor({ state: "hidden" });
        }
        const revealedCopyBtn = firstCard.locator('button[aria-label^="Скопировать промокод "]').first();
        if (await revealedCopyBtn.isVisible().catch(() => false)) {
          await revealedCopyBtn.click();
        }
        try {
          await fallbackAlert.waitFor({ state: "visible", timeout: 2500 });
          alertVisible = true;
          break;
        } catch {
          await page.waitForTimeout(500);
        }
      }

      if (!alertVisible) {
        throw new Error("Блок ручного выделения промокода (div[role='alert']) не появился при отказе Clipboard API");
      }

      // Убеждаемся, что фиктивный статус "скопировано!" НЕ отобразился
      const fakeSuccess = await firstCard.getByText("Скопировано!", { exact: true }).isVisible();
      if (fakeSuccess) {
        throw new Error("Отобразился статус успешного копирования при ошибке Clipboard API!");
      }
      
      const manualInput = fallbackAlert.locator('input[aria-label="Промокод для ручного копирования"]');
      await manualInput.waitFor({ state: "visible" });
      const val = await manualInput.inputValue();
      if (!val) {
        throw new Error("Поле ручного выделения промокода пустое!");
      }
      console.log(`  ✓ При отказе буфера успешно показан блок ручного копирования с кодом: "${val}"`);

      await context.close();
      passedTests++;
    }

    // --- СЦЕНАРИЙ 6: Расположение помощника и основных CTA без перекрытия ---
    console.log("\n[Тест 6] Сценарий: Проверка расположения помощника (ChatHelper) на 360 и 390 px");
    {
      const mobileResolutions = [
        { width: 360, height: 740, name: "360px" },
        { width: 390, height: 844, name: "390px" },
      ];

      for (const res of mobileResolutions) {
        const context = await browser.newContext({ viewport: { width: res.width, height: res.height } });
        const page = await context.newPage();
        await page.goto(`${BASE_URL}/store/farfor`, { waitUntil: "domcontentloaded" });

        const helperBtn = page.locator('button[aria-label="Открыть помощника"]');
        await helperBtn.waitFor({ state: "visible" });
        const helperBox = await helperBtn.boundingBox();

        const firstCopyBtn = page.locator("a:has-text('Показать промокод')").first(); // main CTA
        await firstCopyBtn.waitFor({ state: "visible" });
        const copyBox = await firstCopyBtn.boundingBox();

        // Проверяем, что кнопка помощника прижата к правому краю (right-0)
        if (helperBox.x + helperBox.width < res.width - 2) {
          throw new Error(`На ${res.name} кнопка помощника не прижата к правому краю экрана: x=${helperBox.x}, w=${helperBox.width}`);
        }

        // Проверяем, что горизонтально помощник не перекрывает центр CTA кнопки
        const copyBtnCenter = copyBox.x + copyBox.width / 2;
        if (helperBox.x <= copyBtnCenter) {
          throw new Error(`На ${res.name} помощник перекрывает центр интерактивной кнопки CTA: helper.x=${helperBox.x}, btnCenter=${copyBtnCenter}`);
        }

        // Проверяем поведение при открытой виртуальной клавиатуре / фокусе на поиске
        await page.evaluate(() => {
          // Имитируем фокус в поле ввода
          const input = document.createElement("input");
          document.body.appendChild(input);
          input.focus();
        });
        // Focus can precede hydration; assert the eventual state, not a fixed 150ms delay.
        try {
          await helperBtn.waitFor({ state: "hidden", timeout: 3000 });
        } catch {
          throw new Error(`На ${res.name} помощник не скрылся при активном поле ввода / виртуальной клавиатуре!`);
        }
        console.log(`  ✓ ${res.name}: Помощник прижат к краю (не перекрывает CTA) и корректно скрывается при открытии клавиатуры`);

        await context.close();
      }

      passedTests++;
    }

    // --- СЦЕНАРИЙ 7: Проверка партнёрских ссылок и условий без покупок ---
    console.log("\n[Тест 7] Сценарий: Проверка партнёрских ссылок, erid и предложений без промокодов");
    {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await context.newPage();
      await page.goto(`${BASE_URL}/store/farfor`, { waitUntil: "domcontentloaded" });

      const affiliateLink = page.locator("a:has-text('Перейти на сайт')").first();
      await affiliateLink.waitFor({ state: "visible" });

      const href = await affiliateLink.getAttribute("href");
      const target = await affiliateLink.getAttribute("target");
      const rel = await affiliateLink.getAttribute("rel");

      if (!href || !href.includes("prfl.me")) {
        throw new Error(`Некорректная партнёрская ссылка: ${href}`);
      }
      if (target !== "_blank") {
        throw new Error(`target="_blank" обязателен: ${target}`);
      }
      if (!rel || !rel.includes("noopener") || !rel.includes("nofollow")) {
        throw new Error(`rel="noopener nofollow" обязателен: ${rel}`);
      }
      console.log(`  ✓ Партнёрская ссылка проверена без совершения заказа: ${href.slice(0, 45)}...`);

      // Проверяем карточку с предложением без промокода на синтетической E2E-фикстуре
      const noCodeBadge = page.locator("#coupon-99233304").getByText("По ссылке", { exact: true });
      await noCodeBadge.waitFor({ state: "visible", timeout: 5000 });
      console.log("  ✓ Предложения без промокодов корректно маркированы бейджем без имитации кода");

      await context.close();
      passedTests++;
    }

    // --- СЦЕНАРИЙ 8: Совмещённое действие «Скопировать и перейти» (новая вкладка и буфер) ---
    console.log("\n[Тест 8] Сценарий: Совмещённое действие (копирование промокода и открытие в новой вкладке)");
    {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        permissions: ["clipboard-read", "clipboard-write"],
      });
      // Изолируем внешние партнерские сети и Метрику от реальных внешних сетевых задержек
      await context.route("**/*mc.yandex.ru/**", (route) => route.abort());
      await context.route("**/*prfl.me/**", (route) =>
        route.fulfill({ status: 200, contentType: "text/html", body: "<html><body>Partner Offer Landing</body></html>" })
      );
      await context.route("**/*farfor*/**", (route) => {
        if (route.request().url().includes("localhost")) {
          return route.continue();
        }
        return route.fulfill({ status: 200, contentType: "text/html", body: "<html><body>Farfor Partner Landing</body></html>" });
      });

      const page = await context.newPage();
      await page.addInitScript(() => {
        window.__ym_calls = [];
        let ymFn = (id, method, goal, params) => {
          window.__ym_calls.push({ id, method, goal, params });
        };
        try {
          Object.defineProperty(window, "ym", {
            get: () => ymFn,
            set: (newFn) => {
              ymFn = (id, method, goal, params) => {
                window.__ym_calls.push({ id, method, goal, params });
                if (typeof newFn === "function" && newFn !== ymFn) {
                  try { newFn(id, method, goal, params); } catch {}
                }
              };
            },
            configurable: true,
          });
        } catch {
          window.ym = ymFn;
        }
      });
      // A blocked window.open must not affect native target="_blank" links.
      await page.addInitScript(() => {
        window.open = () => { throw new Error("SIMULATED_POPUP_BLOCK"); };
      });
      await page.goto(`${BASE_URL}/store/farfor`, { waitUntil: "domcontentloaded" });

      // A deterministic fixture with a real coupon code. The first article may
      // be a code-free promotion and therefore has no copy-and-open control.
      const firstCard = page.locator("#coupon-99233301");
      await firstCard.waitFor({ state: "visible" });

      // Открываем модальное окно деталей/условий купона
      const detailsBtn = firstCard.locator("button:has-text('Условия акции')");
      // The card is visible in the server HTML before React attaches its handlers, so on a slow
      // CI machine the first click can be lost (and role=dialog also matches other dialogs, e.g.
      // the cookie banner). Retry until the terms dialog with its copy link really is open.
      const copyLinkInDialog = page
        .locator("div[role='dialog'] button:has-text('Скопировать'), div[role='dialog'] a:has-text('Скопировать')")
        .first();
      for (let attempt = 0; attempt < 5; attempt++) {
        await detailsBtn.click();
        try {
          await copyLinkInDialog.waitFor({ state: "visible", timeout: 2500 });
          break;
        } catch {
          await page.waitForTimeout(500);
        }
      }

      // Ожидаем появление модального окна деталей в DOM (через createPortal)
      const modal = page.locator("div[role='dialog']").last();
      await modal.waitFor({ state: "visible", timeout: 4000 });
      const copyAndOpenBtn = modal.locator("button:has-text('Скопировать'), a:has-text('Скопировать')").first();
      await copyAndOpenBtn.waitFor({ state: "visible", timeout: 9000 });

      // Ожидаем открытие новой вкладки непосредственно при клике (без блокировки браузером)
      const [newPage] = await Promise.all([
        context.waitForEvent("page", { timeout: 5000 }),
        copyAndOpenBtn.click(),
      ]);

      // Проверяем, что в новой вкладке открылся партнёрский URL
      const openedUrl = newPage.url();
      if (!openedUrl.includes("prfl.me") && !openedUrl.includes("farfor")) {
        throw new Error(`В новой вкладке открылся некорректный URL: ${openedUrl}`);
      }
      console.log(`  ✓ Партнёрская ссылка успешно открыта в новой вкладке: ${openedUrl.slice(0, 45)}...`);

      // Проверяем факт копирования промокода в системный буфер обмена
      await page.waitForTimeout(300);
      const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
      if (!clipboardText || clipboardText.length < 3) {
        throw new Error(`Промокод не был скопирован в буфер при совмещённом действии: "${clipboardText}"`);
      }
      console.log(`  ✓ Промокод успешно скопирован в буфер при совмещённом действии: "${clipboardText}"`);

      // Проверяем тост со статусом «Магазин открывается»
      const toastStatus = page.locator('div[role="status"]');
      await toastStatus.waitFor({ state: "visible", timeout: 3000 });
      const toastText = await toastStatus.innerText();
      if (!toastText.toLowerCase().includes("магазин открывается")) {
        throw new Error(`Ожидался статус 'Магазин открывается', получено: "${toastText}"`);
      }
      console.log(`  ✓ Тост честно подтвердил открытие магазина: "${toastText.split("\n")[0]}"`);

      // Проверяем фиксацию цели Яндекс.Метрики для совмещённого действия
      const ymCalls = await page.evaluate(() => window.__ym_calls || []);
      const copyAndOpenEvents = ymCalls.filter((c) => c.goal === "copy_and_open");
      if (copyAndOpenEvents.length === 0) {
        throw new Error("Цель copy_and_open не была отправлена в Яндекс.Метрику!");
      }
      const caoParams = copyAndOpenEvents[0].params;
      if (caoParams.store !== "farfor") {
        throw new Error(`copy_and_open: ожидался store "farfor", получено "${caoParams.store}"`);
      }
      if (!caoParams.coupon_id) {
        throw new Error(`copy_and_open: отсутствует coupon_id в параметрах!`);
      }
      if (caoParams.placement !== "store_coupon") {
        throw new Error(`copy_and_open: ожидался placement "store_coupon", получено "${caoParams.placement}"`);
      }
      if (caoParams.page_type !== "store") {
        throw new Error(`copy_and_open: ожидался page_type "store", получено "${caoParams.page_type}"`);
      }
      if (caoParams.page_path !== "/store/farfor") {
        throw new Error(`copy_and_open: ожидался page_path "/store/farfor", получено "${caoParams.page_path}"`);
      }
      if (caoParams.code !== undefined || caoParams.promocode !== undefined) {
        throw new Error("copy_and_open: обнаружена утечка сырого промокода в параметры Метрики!");
      }
      console.log(`  ✓ Метрика зафиксировала цель 'copy_and_open': ${JSON.stringify(caoParams)}`);

      const affEvents = ymCalls.filter((c) => c.goal === "affiliate_click");
      if (affEvents.length === 0) {
        throw new Error("Цель affiliate_click не была отправлена в Яндекс.Метрику!");
      }
      const affParams = affEvents[0].params;
      if (affParams.store !== "farfor" || !affParams.coupon_id || affParams.placement !== "store_coupon") {
        throw new Error(`affiliate_click: некорректный контекст атрибуции: ${JSON.stringify(affParams)}`);
      }
      if (affParams.code !== undefined || affParams.promocode !== undefined) {
        throw new Error("affiliate_click: обнаружена утечка сырого промокода в параметры Метрики!");
      }
      console.log(`  ✓ Метрика зафиксировала цель 'affiliate_click': ${JSON.stringify(affParams)}`);

      await newPage.close();
      await context.close();
      passedTests++;
    }

    // --- СЦЕНАРИЙ 9: Проверка отсутствия горизонтального скролла на всех разрешениях ---
    console.log("\n[Тест 9] Сценарий: Полный контроль отсутствия горизонтального скролла (360, 390, 768, 1440 px)");
    {
      const resolutions = [
        { width: 360, height: 740, name: "360px" },
        { width: 390, height: 844, name: "390px" },
        { width: 768, height: 1024, name: "768px" },
        { width: 1440, height: 900, name: "1440px" },
      ];

      const pagesToTest = [
        "/",
        "/promokody",
        "/catalog",
        "/catalog?q=farfor",
        "/category",
        "/calculator",
        "/guide",
        "/store/farfor",
        "/category/dostavka-produktov",
        "/category/kosmetika-i-parfyumeriya",
        "/store/hollyshop",
        "/store/magnit-dostavka",
        "/store/m-kosmetik",
        "/store/citydrive",
        "/store/yandeks-puteshestviya",
        "/store/ivi",
        "/store/podruzhka",
        "/store/winlab",
        "/collections/first-order",
        "/akcii/ulybatl-sber-185",
        "/akcii/detskaya-sberkarta-10000-500",
      ];

      const financeInventory = JSON.parse(fs.readFileSync("src/data/pampadu-offers.json", "utf8")).offers;
      for (const res of resolutions) {
        const context = await browser.newContext({
          viewport: { width: res.width, height: res.height },
          permissions: ["clipboard-read", "clipboard-write"],
        });
        await context.route("**/*prfl.me/**", (route) =>
          route.fulfill({ status: 200, contentType: "text/html", body: "<html><body>Partner</body></html>" })
        );
        const page = await context.newPage();
        const revealAllCards = async () => {
          const reveals = page.locator('article[id^="coupon-"] a[aria-label="Показать промокод и перейти в магазин"]');
          for (let attempt = 0; attempt < 20; attempt++) {
            if ((await reveals.count()) === 0) break;
            const [popup] = await Promise.all([
              context.waitForEvent("page", { timeout: 3000 }).catch(() => null),
              reveals.first().click(),
            ]);
            if (popup) await popup.close().catch(() => {});
            // Revealing a coupon opens the accessible details modal. Close it
            // as a visitor would before revealing the next card. Never use a
            // forced click through the overlay: that would hide a real UI bug.
            const dialog = page.locator('div[role="dialog"][aria-modal="true"]').first();
            if (await dialog.isVisible()) {
              await page.keyboard.press("Escape");
              await dialog.waitFor({ state: "hidden", timeout: 5000 });
            }
          }
        };

        for (const pathUrl of pagesToTest) {
          await page.goto(`${BASE_URL}${pathUrl}`, { waitUntil: "domcontentloaded" });
          await page.waitForTimeout(50);
          const scrollInfo = await page.evaluate(() => ({
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
            innerWidth: window.innerWidth,
          }));

          if (scrollInfo.scrollWidth > scrollInfo.innerWidth + 1) {
            throw new Error(`[ОШИБКА] На ${res.name} страница ${pathUrl} имеет горизонтальный скролл: scrollWidth=${scrollInfo.scrollWidth} > innerWidth=${scrollInfo.innerWidth}`);
          }
          // Layout checks protect actual readability, not only the absence
          // of page-level horizontal scrolling. Shared coupon cards render on
          // category, store, collection and catalogue pages.
          const textClipping = await page.locator('article[id^="coupon-"]').evaluateAll((cards) => {
            const failures = [];
            for (const card of cards.slice(0, 12)) {
              const rect = card.getBoundingClientRect();
              if (rect.width > 0 && (rect.left < -2 || rect.right > innerWidth + 2)) {
                failures.push("card beyond viewport: " + card.id);
              }
              // The restored historical card design intentionally uses short
              // two-line previews. Full terms remain available on the coupon.
            }
            return failures.slice(0, 8);
          });
          assert.deepEqual(textClipping, [], `No horizontally overflowing coupon cards on ${pathUrl} at ${res.name}: ${textClipping.join("; ")}`);

          if (pathUrl === "/category/kosmetika-i-parfyumeriya" && res.width <= 390) {
            const firstCard = page.locator('article[id^="coupon-"]').first();
            if (await firstCard.count()) {
              await firstCard.screenshot({
                path: path.join(afterScreenshotsDir, `polish-cosmetics-card-${res.width}.png`),
                animations: "disabled",
              });
            }
          }
          if (pathUrl === "/store/ivi") {
            await revealAllCards();
            const cards = page.locator('article[id^="coupon-"]');
            assert.equal(await cards.filter({ hasText: "FILM35" }).count(), 0,
              "Ivi must not resurrect its former October 2026 promo code");
            const activeIvi = await cards.filter({ hasText: "begrnta7swiz" }).count();
            if (activeIvi > 0) {
              assert.equal(activeIvi, 1,
                "Ivi must display begrnta7swiz at most once instead of old FILM35");
              const artwork = page.locator('img[src*="ivi-35-days-oct2026.webp"]');
              assert.equal(await artwork.count(), 1, "Show the exact uploaded Ivi promo artwork");
              const image = await artwork.evaluate(async (el) => {
                await el.decode();
                return { w: el.naturalWidth, h: el.naturalHeight };
              });
              assert.deepEqual(image, { w: 1100, h: 785 },
                "Ivi original creative must load as an optimized landscape image");
              const publisherLink = page.locator('a[href="https://ivi1.prfl.me/sites/xpmis8?erid=2RanynVXhiB"]');
              assert.ok(await publisherLink.count() >= 2,
                "Coupon and creative must use the new publisher URL");
              assert.ok((await page.getByText(/автоматическое продление подписки/i).count()) >= 1,
                "Ivi free trial must clearly disclose automatic subscription renewal");
            } else {
              for (let i = 0; i < await cards.count(); i++) {
                assert.match(await cards.nth(i).innerText(), /erid:\s*\w{8,}/i,
                  `Every Ivi card must show its advertising marking at ${res.width}px`);
              }
            }
          }
          if (pathUrl === "/store/yandeks-puteshestviya") {
            // The feed renews these codes' dates, links and ERIDs, so they are not pinned here.
            // Invariant kept: every card shown carries its advertising marking, and each code once.
            const cards = page.locator('article[id^="coupon-"]');
            const seen = new Set();
            for (let i = 0; i < await cards.count(); i++) {
              const text = await cards.nth(i).innerText();
              assert.match(text, /erid:\s*\w{8,}/i,
                `Every travel card must show its advertising marking at ${res.width}px`);
              const code = (await cards.nth(i).locator('button[aria-label^="Скопировать промокод "]').first().getAttribute("aria-label").catch(() => "")) || "";
              if (code) {
                assert.ok(!seen.has(code), `Travel code shown twice: ${code}`);
                seen.add(code);
              }
            }
          }
          if (pathUrl === "/store/citydrive") {
            await revealAllCards();
            // The feed renews the other codes' dates and ERIDs, so only the main code is pinned
            // (perfluenceRotatedOffers.ts, to 30 Nov). Any other card shown must carry its marking.
            const mainCard = page.locator('article[id^="coupon-"]').filter({ hasText: "PERFCITY107" }).first();
            const mainActive = Date.now() <= Date.parse("2026-11-30T23:59:59+03:00");
            assert.equal(await mainCard.count(), mainActive ? 1 : 0,
              `Citydrive PERFCITY107 visibility must match expiry at ${res.width}px`);
            if (mainActive) assert.ok((await mainCard.innerText()).includes("2RanymUeEjv"),
              "Incorrect Citydrive publishing ERID for PERFCITY107");
            const allCards = page.locator('article[id^="coupon-"]');
            for (let i = 0; i < await allCards.count(); i++) {
              assert.match(await allCards.nth(i).innerText(), /erid:\s*\w{8,}/i,
                `Every Citydrive card must show its advertising marking at ${res.width}px`);
            }
          }
          if (pathUrl === "/store/m-kosmetik") {
            await revealAllCards();
            // Codes rotate independently; never require an offer after its Moscow expiry.
            // Чай expired at the end of 22 October Moscow time, so later runs
            // must not demand it.
            const offers = [
              { code: "Чай", endsAt: "2026-10-22T23:59:59+03:00" },
              // Renewed in the 6 December placement (perfluenceMKosmetikDec06.ts).
              { code: "PK4GMWJUK", endsAt: "2026-12-31T23:59:59+03:00" },
              { code: "Декабрь", endsAt: "2026-12-08T23:59:59+03:00" },
              { code: "PF21K0T5LF", endsAt: "2026-10-31T23:59:59+03:00" },
            ];
            const cards = page.locator('article[id^="coupon-"]');
            const now = Date.now();
            const active = offers.filter(({ endsAt }) => now <= Date.parse(endsAt));
            const texts = await cards.allInnerTexts();
            for (const { code, endsAt } of offers) {
              const matches = texts.filter((content) => content.includes(code));
              assert.equal(matches.length, now <= Date.parse(endsAt) ? 1 : 0,
                `M.Kosmetik ${code} visibility must match expiry at ${res.width}px`);
            }
            assert.ok(await cards.count() >= active.length,
              "M.Kosmetik must keep its non-expired approved coupons");
            const dec31Review = Date.parse("2026-12-31T08:39:00+03:00");
            if (now >= dec31Review) {
              // Exact signed website post #17669106 renewed attribution for three
              // independent codes; verify card-specific ERID, dates and no duplicate.
              for (const [code, endsAt] of [["PK4GMWJUK", "2026-12-31T23:59:59.999+03:00"], ["MKDFPXX17", "2026-12-31T23:59:59.999+03:00"], ["Санта", "2027-01-05T23:59:59.999+03:00"]]) {
                const matches = texts.filter(content => content.includes(code));
                assert.equal(matches.length, now <= Date.parse(endsAt) ? 1 : 0, `M.Kosmetik ${code} current site expiry/uniqueness at ${res.width}px`);
                if (matches.length) assert.match(matches[0], /erid:\s*2Ranym1d3zt\b/, `M.Kosmetik ${code} exact renewed ERID`);
              }
            } else {
              const publisherDisclosure = page.getByText(/2Ranymz3211|2RanynNVHR5|2Ranynmu9Ba|2RanymwWofA/);
              assert.ok(await publisherDisclosure.count() >= active.length,
                "Active M.Kosmetik offers must display approved Perfluence ERID");
            }
          }
          if (pathUrl === "/store/podruzhka") {
            const retailCard = page.locator("#coupon-50042");
            const onlineCard = page.locator("#coupon-50041");
            // The online code ended on 15 October, while the separately
            // approved in-store barcode remains valid until 18 October.
            const onlineActive = Date.now() <= Date.parse("2026-10-15T23:59:59+03:00");
            const retailActive = Date.now() <= Date.parse("2026-10-18T23:59:59+03:00");
            assert.equal(await onlineCard.count(), onlineActive ? 1 : 0,
              "Podruzhka expired online code must disappear on time");
            assert.equal(await retailCard.count(), retailActive ? 1 : 0,
              "Podruzhka retail barcode must follow its separate expiry");

            if (retailActive) {
              assert.equal(await retailCard.getByRole("img", { name: "Штрихкод 2921098553491" }).count(), 1,
                "Podruzhka retail EAN-13 graphic must match the supplied barcode");
              assert.ok((await retailCard.innerText()).includes("2921098553491"),
                "Retail barcode number must be visible");
              assert.ok(!(await retailCard.innerText()).includes("Штрихкод ожидает загрузки"),
                "Retail barcode must not show a missing-barcode placeholder");
              assert.equal(await retailCard.getByRole("link", { name: /Перейти к предложению/ }).count(), 0,
                "Retail barcode must not appear as a generic code-free offer");
            }

            // Layout and copy controls apply while BOTH distinct offers are live.
            if (onlineActive && retailActive) {
              if (res.width >= 768) {
                const retailBounds = await retailCard.boundingBox();
                const onlineBounds = await onlineCard.boundingBox();
                assert.ok(retailBounds && onlineBounds &&
                  retailBounds.x > onlineBounds.x &&
                  Math.abs(retailBounds.y - onlineBounds.y) < 4,
                  "Podruzhka active cards must remain side by side");
                if (res.width >= 1200) {
                  assert.ok(onlineBounds.width > 400 && retailBounds.width > 400,
                    "Two active Podruzhka cards must each have a readable width");
                }
              }
              const conditionsButton = onlineCard.getByRole("button", { name: "Условия акции" });
              const copyCodeControl = onlineCard.locator('button[aria-label^="Скопировать промокод "]').first();
              const conditionsBounds = await conditionsButton.boundingBox();
              const copyBounds = await copyCodeControl.boundingBox();
              assert.ok(conditionsBounds && copyBounds &&
                copyBounds.y - (conditionsBounds.y + conditionsBounds.height) < 85,
                "Online code must follow terms without a tall blank gap");
              assert.ok((await onlineCard.innerText()).includes("2921098554627"),
                "Active online promo must remain copyable");
              assert.equal(await onlineCard.getByRole("button", { name: /Скопировать промокод/ }).count(), 1,
                "Online promo must retain its copy action");
            }
            assert.ok(await page.locator('img[src="/brands/podruzhka-mark.svg"]').count() > 0,
              "Podruzhka store mark must stay local");
            if (res.width === 390) {
              await page.screenshot({
                path: path.join(afterScreenshotsDir, "polish-podruzhka-390.png"),
                fullPage: true, animations: "disabled",
              });
            }
          }
          if (pathUrl === "/catalog?q=farfor") {
            await page.waitForFunction(
              () => document.querySelector("section#catalog")?.textContent?.includes("По выбранным фильтрам"),
              { timeout: 5000 },
            );
            assert.ok(await page.locator('section#catalog [id^="coupon-"]').count() > 0,
              "A searched catalog deep link must show real matching coupon cards");
          }
          if (pathUrl === "/catalog") {
            assert.ok(await page.getByRole("heading", { name: "Каталог купонов и промокодов" }).count(),
              "Full catalog needs its own H1");
            assert.ok(await page.locator('section#catalog').count(),
              "Full catalog must retain the working CouponGrid");
            assert.equal(await page.getByRole("button", { name: "Хиты", exact: true }).count(), 1,
              "Quick filters must not be duplicated");
          }
          if (pathUrl === "/guide") {
            assert.ok(await page.getByRole("heading", { name: "Как пользоваться промокодами" }).count(),
              "Dedicated help route must show an accessible H1");
            assert.ok(await page.locator('section#faq button[aria-expanded]').count() > 0,
              "FAQ accordion must remain functional on the guide page");
            assert.ok(await page.locator('script[type="application/ld+json"]').count() > 0,
              "Guide must expose FAQPage structured data");
          }
          if (pathUrl === "/calculator") {
            assert.ok(await page.getByRole("heading", { name: "Калькулятор скидок" }).count(),
              "Calculator must have its own H1");
            assert.ok(await page.locator('input[id="calculator-cart-amount"]').count(),
              "Honest arithmetic calculator must accept purchase amount");
          }
          if (pathUrl === "/category") {
            assert.ok(await page.getByRole("heading", { name: "Каталог скидок по категориям" }).count(),
              "Category hub must render its own H1");
            assert.ok(await page.locator('a[href^="/category/"]').count() > 0,
              "Category hub must link to real category pages");
          }
          if (pathUrl === "/") {
            assert.ok(await page.locator('section[aria-labelledby="home-offers-heading"] a[href="/catalog#catalog"]').count() > 0,
              "Home must preview actual offers and link to the full catalogue");
            assert.equal(await page.locator('section#catalog').count(), 0,
              "Home must no longer download the full interactive catalogue");
            assert.ok(await page.locator('section[aria-labelledby="home-resources-heading"] a[href="/guide"]').count(),
              "Home must link to the full instructions and FAQ");
            assert.equal(await page.locator('section#faq').count(), 0,
              "Long FAQ must not appear on home");
            assert.equal(await page.locator('section#subscribe').count(), 0,
              "Full-width subscribe panel must not repeat the footer Telegram CTA");
            assert.ok(await page.locator('a[href="/category"]').count() > 0,
              "Home category preview must link to the hub");
            assert.ok((await page.locator("h1").innerText()).includes("Найдите скидку."),
              "Brand headline must remain prominent");
            assert.ok(await page.getByPlaceholder("Магазин или промокод").count(),
              "Mobile-friendly search must remain available");
            // No empty finance placeholder when the signed inventory expires.
            // Assert actual source-driven presence, not merely DOM existence.
            const activeFinance = financeInventory.filter(c =>
              ["credit", "debit", "installment"].includes(c.productType) && isCouponActive(c.expires));
            const finance = page.locator('section[aria-labelledby="home-finance-heading"]');
            assert.equal(await finance.count(), activeFinance.length ? 1 : 0,
              "Finance showcase appears exactly when active card inventory exists");
            if (activeFinance.length) {
              const expectedCards = Math.min(4, new Set(activeFinance.map(c => c.storeSlug)).size);
              assert.equal(await finance.locator("article").count(), expectedCards);
              assert.equal(await finance.getByRole("link", { name: /Оформить карту/ }).count(), expectedCards,
                "Every active finance card keeps its partner CTA");
              assert.equal(await finance.locator('a[href="/category/finansy"]').count(), 1);
            }
            if (res.width <= 390) {
              const offerBounds = await page.locator('section[aria-labelledby="home-offers-heading"]').boundingBox();
              const shopBounds = await page.locator('section[aria-label="Популярные магазины"]').boundingBox();
              const expiringBounds = await page.locator('#expiring').boundingBox();
              const priorityBounds = await page.locator('section[aria-labelledby="priority-stores-heading"]').boundingBox();
              assert.ok(shopBounds && expiringBounds && offerBounds && priorityBounds &&
                offerBounds.y < shopBounds.y && shopBounds.y < priorityBounds.y && priorityBounds.y < expiringBounds.y,
                "Promotion-first home: offer preview, merchant shortcuts and expiring deals remain in order");
              if (activeFinance.length) {
                const financeBounds = await finance.boundingBox();
                assert.ok(financeBounds && priorityBounds.y < financeBounds.y && expiringBounds.y < financeBounds.y,
                  "Active finance showcase remains below priority and expiring promotions");
              }
            }
          }
          // Store visual references for a human mobile/design review; no Vercel Preview needed.
          if (pathUrl === "/") {
            const cards = page.locator('section[aria-label="Популярные магазины"] a[href^="/store/"]');
            const visibleCount = await cards.evaluateAll((nodes) =>
              nodes.filter((node) => getComputedStyle(node).display !== "none").length,
            );
            assert.equal(visibleCount, res.width < 640 ? 6 : 12,
              "Compact mobile store showcase should show 6 brands and 12 on larger displays");

            // Even when external logo CDNs stall, each brand must show an actual
            // letter placeholder instead of an empty white circle.
            const visibleCards = cards.filter({ visible: true });
            for (let i = 0; i < await visibleCards.count(); i++) {
              const logoState = await visibleCards.nth(i).evaluate((node) => {
                const image = node.querySelector("img");
                // StoreLogo draws the brand initial via ::before { content: attr(data-initial) }
                // so stray letters stay out of link text; textContent is always empty there.
                const letter = node.querySelector("[data-initial]");
                const drawn = letter && getComputedStyle(letter, "::before").content;
                return Boolean(
                  (image?.complete && image.naturalWidth > 0 && getComputedStyle(image).opacity === "1") ||
                  (letter?.getAttribute("data-initial")?.trim() && drawn && drawn !== "none" && drawn !== '""'),
                );
              });
              assert.ok(logoState, "No popular store should display a blank logo circle: " + (await visibleCards.nth(i).getAttribute("href")));
            }
            await page.screenshot({
              path: path.join(afterScreenshotsDir, `polish-home-${res.width}.png`),
              fullPage: true,
              animations: "disabled",
            });
            await page.screenshot({
              path: path.join(afterScreenshotsDir, `polish-viewport-${res.width}.png`),
              fullPage: false,
              animations: "disabled",
            });
          }


          if (pathUrl === "/") {
            const specials = page.locator('section[aria-labelledby="sber-specials-heading"]');
            if (await specials.count() && await specials.isVisible()) {
              const cards = specials.locator("article");
              const total = await cards.count();
              assert.ok(total > 0 && total <= 2, "Only currently active campaign teasers are present");
              for (let i = 0; i < total; i++) {
                const card = cards.nth(i);
                const details = card.locator('a[href^="/akcii/"]').first();
                assert.ok(await details.count(), "Campaign teaser must link to its own full page");
                const legal = card.locator("p").last();
                const metrics = await legal.evaluate((node) => ({
                  fontSize: Number.parseFloat(getComputedStyle(node).fontSize),
                  scrollWidth: node.scrollWidth,
                  clientWidth: node.clientWidth,
                  text: node.textContent,
                }));
                assert.ok(metrics.fontSize >= 12, "Full ad disclosure must not be tiny on " + res.name);
                assert.match(metrics.text || "", /erid:/, "Visible teaser must include real advertising ID");
                assert.ok(metrics.scrollWidth <= metrics.clientWidth + 1,
                  "Long ERID/advertiser address must wrap on " + res.name);
              }
              assert.equal(await specials.locator("img").count(), 0,
                "Huge sponsored creative must stay on the campaign landing, not home");
            }
          }
        }

        console.log(`  ✓ ${res.name}: Горизонтальный скролл отсутствует на всех страницах (scrollWidth === clientWidth)`);
        await context.close();
      }

      passedTests++;
    }

    // --- СЦЕНАРИЙ 10: Store Intent Filters (клиентская фильтрация и 308 редиректы) ---
    console.log("\n[Тест 10] Сценарий: Фильтры типов заказов (клиентский стейт) и 308 редиректы устаревших маршрутов");
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await context.newPage();

      // 1. Открываем /store/farfor
      await page.goto(`${BASE_URL}/store/farfor`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(500);

      // Проверяем начальный фильтр "Все акции"
      const allBtn = page.locator('nav[aria-label="Фильтр купонов по типу заказа"] button:has-text("Все акции")');
      await allBtn.waitFor({ state: "visible" });
      const isAllPressed = await allBtn.getAttribute("aria-pressed");
      if (isAllPressed !== "true") {
        throw new Error(`Начальный фильтр должен быть 'all' (aria-pressed=true), получено: ${isAllPressed}`);
      }

      // Считываем badge counts из кнопок (нулевые группы StoreIntentTabs не рендерит)
      const allCountText = await allBtn.locator("span:last-child").innerText();
      const allCount = parseInt(allCountText.trim(), 10);

      const readTabCount = async (btn) =>
        (await btn.count()) > 0
          ? parseInt((await btn.locator("span:last-child").innerText()).trim(), 10)
          : 0;

      const firstOrderBtn = page.locator('nav[aria-label="Фильтр купонов по типу заказа"] button:has-text("Только первый заказ")');
      const firstCount = await readTabCount(firstOrderBtn);

      const repeatOrderBtn = page.locator('nav[aria-label="Фильтр купонов по типу заказа"] button:has-text("Повторные заказы")');
      const repeatCount = await readTabCount(repeatOrderBtn);
      const universalBtn = page.locator('nav[aria-label="Фильтр купонов по типу заказа"] button:has-text("Для всех")');
      const universalCount = await readTabCount(universalBtn);
      const unknownBtn = page.locator('nav[aria-label="Фильтр купонов по типу заказа"] button:has-text("Условия уточняются")');
      const unknownCount = await readTabCount(unknownBtn);

      if (isNaN(allCount) || isNaN(firstCount) || isNaN(repeatCount) || isNaN(universalCount) || isNaN(unknownCount)) {
        throw new Error(`Не удалось распарсить бейджи счётчиков: all=${allCountText}, first=${firstCount}, repeat=${repeatCount}`);
      }

      // Все предложения разбиты на взаимоисключающие группы, включая неизвестную аудиторию.
      if (allCount !== firstCount + repeatCount + universalCount + unknownCount) {
        throw new Error(`Счётчики не сходятся: all=${allCount}, first=${firstCount}, repeat=${repeatCount}, universal=${universalCount}, unknown=${unknownCount}`);
      }

      // Карточки купонов в сетке (article с id^="coupon-")
      const cards = page.locator('article[id^="coupon-"]');
      const initialCardsCount = await cards.count();
      if (initialCardsCount !== allCount) {
        throw new Error(`Количество карточек (${initialCardsCount}) не совпадает со счётчиком 'Все акции' (${allCount})`);
      }
      console.log(`  ✓ Начальное состояние: all=${allCount} (first=${firstCount}, repeat=${repeatCount}, universal=${universalCount}, unknown=${unknownCount}), карточек в DOM: ${initialCardsCount}`);

      // 2. Клик "На первый заказ" (если кнопка отображена)
      if (firstCount > 0) {
        await firstOrderBtn.click();
        await page.waitForTimeout(300);

        const urlAfterFirst = new URL(page.url());
        if (urlAfterFirst.pathname !== "/store/farfor" || urlAfterFirst.search !== "") {
          throw new Error(`URL не должен меняться при клике на фильтр: ${page.url()}`);
        }

        const isFirstPressed = await firstOrderBtn.getAttribute("aria-pressed");
        if (isFirstPressed !== "true") {
          throw new Error("Кнопка 'На первый заказ' должна иметь aria-pressed=true");
        }

        const firstCardsCount = await cards.count();
        if (firstCardsCount !== firstCount) {
          throw new Error(`Ожидалось ${firstCount} купонов на первый заказ, отображается: ${firstCardsCount}`);
        }
        console.log(`  ✓ Фильтр 'На первый заказ': отображается ${firstCardsCount} карточек (ожидалось ${firstCount})`);
      }

      // 3. Клик "Повторные заказы" (если кнопка отображена)
      if (repeatCount > 0) {
        await repeatOrderBtn.click();
        await page.waitForTimeout(300);

        const urlAfterRepeat = new URL(page.url());
        if (urlAfterRepeat.pathname !== "/store/farfor" || urlAfterRepeat.search !== "") {
          throw new Error(`URL не должен меняться при клике на фильтр: ${page.url()}`);
        }

        const isRepeatPressed = await repeatOrderBtn.getAttribute("aria-pressed");
        if (isRepeatPressed !== "true") {
          throw new Error("Кнопка 'Повторные заказы' должна иметь aria-pressed=true");
        }

        const repeatCardsCount = await cards.count();
        if (repeatCardsCount !== repeatCount) {
          throw new Error(`Ожидалось ${repeatCount} купонов на повторный заказ, отображается: ${repeatCardsCount}`);
        }
        console.log(`  ✓ Фильтр 'Повторные заказы': отображается ${repeatCardsCount} карточек (ожидалось ${repeatCount})`);
      }

      // 3b. Универсальные предложения не относятся к повторным заказам.
      if (universalCount > 0) {
        await universalBtn.click();
        await page.waitForTimeout(300);
        if (await cards.count() !== universalCount) {
          throw new Error(`Ожидалось ${universalCount} универсальных купонов, получено ${await cards.count()}`);
        }
      }

      // 3c. Неизвестная аудитория показана отдельно, а не как "Для всех".
      if (unknownCount > 0) {
        await unknownBtn.click();
        await page.waitForTimeout(300);
        if (await cards.count() !== unknownCount) {
          throw new Error(`Ожидалось ${unknownCount} купонов с неподтверждённой аудиторией, получено ${await cards.count()}`);
        }
      }

      // 4. Клик "Все акции"
      await allBtn.click();
      await page.waitForTimeout(300);
      const allCountAgain = await cards.count();
      if (allCountAgain !== allCount) {
        throw new Error(`Ожидалось восстановление всех ${allCount} купонов, отображается: ${allCountAgain}`);
      }
      console.log(`  ✓ Сброс на 'Все акции': отображаются снова все ${allCountAgain} купонов`);

      // 5. Проверка 308 редиректа для /store/[slug]/first-order
      const firstOrderRes = await page.request.get(`${BASE_URL}/store/farfor/first-order`, { maxRedirects: 0 });
      if (firstOrderRes.status() !== 308) {
        throw new Error(`GET /store/farfor/first-order должен возвращать 308, получен: ${firstOrderRes.status()}`);
      }
      const locFirst = firstOrderRes.headers()["location"];
      if (!locFirst || !locFirst.endsWith("/store/farfor")) {
        throw new Error(`Location header для first-order должен вести на /store/farfor, получен: ${locFirst}`);
      }
      console.log(`  ✓ GET /store/farfor/first-order возвращает 308 -> ${locFirst}`);

      // 6. Проверка 308 редиректа для /store/[slug]/repeat-order
      const repeatOrderRes = await page.request.get(`${BASE_URL}/store/farfor/repeat-order`, { maxRedirects: 0 });
      if (repeatOrderRes.status() !== 308) {
        throw new Error(`GET /store/farfor/repeat-order должен возвращать 308, получен: ${repeatOrderRes.status()}`);
      }
      const locRepeat = repeatOrderRes.headers()["location"];
      if (!locRepeat || !locRepeat.endsWith("/store/farfor")) {
        throw new Error(`Location header для repeat-order должен вести на /store/farfor, получен: ${locRepeat}`);
      }
      console.log(`  ✓ GET /store/farfor/repeat-order возвращает 308 -> ${locRepeat}`);

      // 7. Проверка 1-hop редиректов для legacy stores (без chains)
      const ostinRes = await page.request.get(`${BASE_URL}/store/ostin/first-order`, { maxRedirects: 0 });
      if (ostinRes.status() !== 308) {
        throw new Error(`GET /store/ostin/first-order должен возвращать 308, получен: ${ostinRes.status()}`);
      }
      const locOstin = ostinRes.headers()["location"];
      if (!locOstin || !locOstin.endsWith("/category/marketpleysy")) {
        throw new Error(`GET /store/ostin/first-order должен вести в 1 hop на /category/marketpleysy, получен: ${locOstin}`);
      }
      console.log(`  ✓ GET /store/ostin/first-order возвращает 308 в 1 hop -> ${locOstin}`);

      const mvideoRes = await page.request.get(`${BASE_URL}/store/m-video/repeat-order`, { maxRedirects: 0 });
      if (mvideoRes.status() !== 308) {
        throw new Error(`GET /store/m-video/repeat-order должен возвращать 308, получен: ${mvideoRes.status()}`);
      }
      const locMvideo = mvideoRes.headers()["location"];
      if (!locMvideo || !locMvideo.endsWith("/category/elektronika-i-tehnika")) {
        throw new Error(`GET /store/m-video/repeat-order должен вести в 1 hop на /category/elektronika-i-tehnika, получен: ${locMvideo}`);
      }
      console.log(`  ✓ GET /store/m-video/repeat-order возвращает 308 в 1 hop -> ${locMvideo}`);

      await context.close();
      passedTests++;
    }

    // --- СЦЕНАРИЙ 11: Client Safety Expiry & Dynamic Freshness ---
    console.log("\n[Тест 11] Сценарий: Клиентская фильтрация истёкших промокодов после гидратации (без rebuild)");
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await context.newPage();

      // Открываем магазин farfor с нормальным временем
      await page.goto(`${BASE_URL}/store/farfor`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(500);

      const allBtn = page.locator('nav[aria-label="Фильтр купонов по типу заказа"] button:has-text("Все акции")');
      await allBtn.waitFor({ state: "visible" });
      const cards = page.locator('article[id^="coupon-"]');
      const initialCount = await cards.count();
      console.log(`  ✓ Исходное число купонов farfor в обычном режиме: ${initialCount}`);

      // Теперь эмулируем время в будущем (2030 год), когда все текущие купоны с фиксированной датой истекли
      // Используем client script до навигации
      const futureContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      await futureContext.addInitScript(() => {
        // Подменяем Date.now() на 2030 год
        const futureTime = new Date("2030-01-01T00:00:00Z").getTime();
        Date.now = () => futureTime;
      });

      const futurePage = await futureContext.newPage();
      await futurePage.goto(`${BASE_URL}/store/farfor`, { waitUntil: "domcontentloaded" });
      await futurePage.waitForTimeout(600);

      const futureCards = futurePage.locator('article[id^="coupon-"]');
      const futureCount = await futureCards.count();
      console.log(`  ✓ Число активных купонов в 2030 году (после клиентской фильтрации): ${futureCount}`);

      // В 2030 году купоны с expires должны исчезнуть
      if (futureCount >= initialCount && initialCount > 0) {
        throw new Error(`В 2030 году купоны с ограниченным сроком должны были исчезнуть. Было: ${initialCount}, стало: ${futureCount}`);
      }

      // Проверяем, что счётчик в табе "Все акции" синхронизирован. Если фильтрам
      // нечего сужать, StoreIntentTabs скрывает блок целиком — это ожидаемо.
      const futureNav = futurePage.locator('nav[aria-label="Фильтр купонов по типу заказа"]');
      if (await futureNav.count() > 0) {
        const allCountText = await futureNav.locator('button:has-text("Все акции") span.rounded-full').textContent();
        if (parseInt(allCountText || "0", 10) !== futureCount) {
          throw new Error(`Счётчик таба 'Все акции' (${allCountText}) не совпадает с числом карточек (${futureCount})`);
        }
        console.log(`  ✓ Счётчик таба 'Все акции' (${allCountText}) синхронизирован с карточками (${futureCount})`);
      } else {
        console.log(`  ✓ Фильтры скрыты: при ${futureCount} купонах им нечего сужать`);
      }

      await futureContext.close();
      await context.close();
      passedTests++;
    }


    // --- SCENARIO 12: Legacy store URLs have honest, noindex continuity pages ---
    console.log("\\n[Test 12] Askona and POLZAru: no 404, no fabricated coupons, noindex until real offers");
    {
      const cases = [
        { slug: "askona", merchant: "https://www.askona.ru/" },
        { slug: "polzaru", merchant: "https://polza.ru/" },
        { slug: "litres", merchant: "https://litres.ru" },
      ];
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await context.newPage();
      let emptyCasesVerified = 0;
      for (const item of cases) {
        const url = `${BASE_URL}/store/${item.slug}`;
        const response = await page.goto(url, { waitUntil: "domcontentloaded" });
        assert.equal(response?.status(), 200, item.slug + ": legacy URL must resolve without a 404");
        const robot = await page.locator('meta[name="robots"]').getAttribute("content");
        const offerCount = await page.locator('article[id^="coupon-"]').count();
        if (offerCount === 0) {
          emptyCasesVerified++;
          assert.match(robot || "", /noindex/i, item.slug + ": empty stores must not be indexed");
          const emptyHeading = page.getByRole("heading", { name: /Подтверждённых промокодов.*пока нет/ });
          await emptyHeading.waitFor({ state: "visible" });
          assert.equal(await page.locator('a[href="' + item.merchant + '"]').count() > 0, true,
            item.slug + ": official merchant destination must be present");
          const emptyCopy = await emptyHeading.locator("xpath=..").innerText();
          assert.ok(!/скидки действуют|акции каталога действуют|гарантирован/i.test(emptyCopy),
            "Do not imply an unverified promotion is live");
        } else {
          // Once a historic store receives real approved offers, indexing unlocks automatically.
          assert.match(robot || "", /^index/i, item.slug + ": store with real active offers may be indexed");
          const cardArticles = page.locator('article[id^="coupon-"]');
          for (let i = 0; i < offerCount; i++) {
            assert.match(await cardArticles.nth(i).innerText(), /erid:\s*\w{8,}/i,
              `${item.slug}: every active offer must carry advertising marking`);
          }
        }
        await page.screenshot({
          path: path.join(afterScreenshotsDir, `ui-seo-1-1-${item.slug}-390.png`),
          fullPage: false,
          animations: "disabled",
        });
      }
      assert.ok(emptyCasesVerified >= 1, "At least one empty legacy store must be verified noindex");
      await context.close();
      passedTests++;
    }

    // --- SCENARIO 13: FMART by flowwow and Flowwow are separate publishers ---
    console.log("\n[Test 13] FMART: actual store cards, approved ERID and discoverability");
    {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      await context.route("**/*prfl.me/**", (route) =>
        route.fulfill({ status: 200, contentType: "text/html", body: "<html><body>Partner</body></html>" })
      );
      const page = await context.newPage();
      const response = await page.goto(BASE_URL + "/store/fmart", { waitUntil: "domcontentloaded" });
      assert.equal(response?.status(), 200, "FMART store must resolve independently of Flowwow");
      assert.match(await page.locator("h1").innerText(), /FMART/i);
      const cards = page.locator('article[id^="coupon-"]');
      await page.waitForTimeout(550);
      // FMART's codes, dates and ERIDs are renewed by the feed every few days (flash offers),
      // so they are not pinned. Invariants: whatever is shown is marked as advertising, distinct IDs.
      const shownIds = [];
      for (let i = 0; i < await cards.count(); i++) {
        shownIds.push(await cards.nth(i).getAttribute("id"));
      }
      assert.equal(new Set(shownIds).size, shownIds.length, "FMART coupon card shown twice");
      const hasOffers = shownIds.length > 0;
      if (hasOffers) {
        const firstReveal = cards.first().locator('a[aria-label="Показать промокод и перейти в магазин"]').first();
        if (await firstReveal.count()) {
          const [fmartPopup] = await Promise.all([
            context.waitForEvent("page", { timeout: 5000 }).catch(() => null),
            firstReveal.click(),
          ]);
          await fmartPopup?.close().catch(() => {});
          const revealedCopy = page.locator('article[id^="coupon-"] button[aria-label^="Скопировать промокод "]');
          assert((await revealedCopy.count()) > 0, "Revealed FMART coupon must show copy button");
        }
        assert.match(await page.content(), /erid:\s*\w{8,}/i, "FMART must show its advertising marking");
        await page.screenshot({ path: path.resolve("./audit-screenshots/after/polish-fmart-390.png"), fullPage: true, animations: "disabled" });
        const home = await page.goto(BASE_URL + "/", { waitUntil: "domcontentloaded" });
        assert.equal(home?.status(), 200);
        const direct = page.locator('a[href="/store/fmart#offers"]').first();
        assert(await direct.count() > 0, "Homepage must expose FMART entry point");
        await direct.click();
        await page.waitForURL("**/store/fmart#offers", { timeout: 10000 });
      }
      const flowwow = await page.goto(BASE_URL + "/store/flowwow", { waitUntil: "domcontentloaded" });
      if (flowwow?.status() === 200 && hasOffers) {
        assert.equal(await page.locator('aside[aria-label="Отдельный проект FMART"] a[href="/store/fmart#offers"]').count(), 1,
          "Flowwow must link to FMART without blending their promo codes");
      }
      await context.close();
      passedTests++;
    }

    // --- SCENARIO 14: unapproved Admitad fixture stays out of public surfaces ---
    console.log("\n[Test 14] Admitad fixture is excluded from store, catalog and search");
    {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await context.newPage();
      const forbidden = /99233303|ADMITADE2E|TestERIDAdmitad2026/;

      const store = await page.goto(`${BASE_URL}/store/farfor`, { waitUntil: "domcontentloaded" });
      assert.equal(store?.status(), 200, "FARFOR store should remain available");
      assert.equal(await page.locator("#coupon-99233303").count(), 0,
        "Unapproved Admitad fixture must not render on the store page");
      assert.doesNotMatch(await page.content(), forbidden,
        "Unapproved Admitad code and ERID must not appear in store HTML");

      const searchResponse = await page.request.get(`${BASE_URL}/api/search?q=ADMITADE2E`);
      assert.equal(searchResponse.status(), 200, "Coupon search should remain available");
      const search = await searchResponse.json();
      assert.equal(search.coupons.some((coupon) => String(coupon.id) === "99233303" || coupon.code === "ADMITADE2E"), false,
        "Unapproved Admitad fixture must not appear in public coupon search");

      const catalog = await page.goto(`${BASE_URL}/catalog`, { waitUntil: "domcontentloaded" });
      assert.equal(catalog?.status(), 200, "Public catalog should remain available");
      assert.doesNotMatch(await page.content(), forbidden,
        "Unapproved Admitad code and ERID must not appear in catalog HTML");
      console.log("  ✓ Admitad fixture is absent from store, catalog and search; Perfluence fixture checks remain in scenario 4");

      await context.close();
      passedTests++;
    }

    // --- SCENARIO 15: approved VkusVill website attribution and screenshot ---
    console.log("\\n[Test 15] VkusVill: five 31 Oct codes, new site ERID, no Flor2u site promotion");
    {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      try {
        const page = await context.newPage();
        const response = await page.goto(BASE_URL + "/store/vkusvill-dostavka", { waitUntil: "domcontentloaded" });
        assert.equal(response?.status(), 200);
        // The feed renews VkusVill's codes, dates and ERIDs, so they are not pinned.
        // Invariants: every card is marked as advertising and each code appears once.
        const cardArticles = page.locator('article[id^="coupon-"]');
        const cardIds = [];
        for (let i = 0; i < await cardArticles.count(); i++) cardIds.push(await cardArticles.nth(i).getAttribute("id"));
        assert.equal(new Set(cardIds).size, cardIds.length, "VkusVill card shown twice");
        const html = await page.content();
        if (cardIds.length) assert.match(html, /erid:\s*\w{8,}/i, "VkusVill must show its advertising marking");
        assert(!html.includes("2RanynjH547"), "Never restore stale Telegram marker");
        assert(!html.includes("vksvl.prfl.me/smart_zakupka"), "Never route website clicks through Telegram");
        await page.screenshot({
          path: path.resolve("./audit-screenshots/after/polish-vkusvill-390.png"),
          fullPage: true, animations: "disabled",
        });
        const collection = await page.goto(BASE_URL + "/collections/tsvety-i-podarki", { waitUntil: "domcontentloaded" });
        if (collection?.status() === 200) {
          assert.equal(await page.locator('article[id^="coupon-"]').filter({ hasText: "Flor2u" }).count(), 0,
            "Flor2u awaiting website approval must not be publicly promoted");
        }
      } finally {
        await context.close();
      }
      passedTests++;
    }

    // --- SCENARIO 16: "Promo codes for today" is a real page, not swallowed by the /promokody/:slug redirect ---
    console.log("\n[Test 16] Today's promo codes: page resolves, dated heading, marked cards, internal links");
    {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await context.newPage();
      const response = await page.goto(BASE_URL + "/promokody/segodnya", { waitUntil: "domcontentloaded" });
      assert.equal(response?.status(), 200, "/promokody/segodnya must not redirect to a store page or 404");
      assert.equal(new URL(page.url()).pathname, "/promokody/segodnya");
      assert.match(await page.locator("h1").innerText(), /Промокоды на сегодня, \d{1,2} [а-я]+ 20\d\d/);
      const cards = page.locator('article[id^="coupon-"]');
      const shown = await cards.count();
      for (let i = 0; i < shown; i++) {
        assert.match(await cards.nth(i).innerText(), /erid:\s*(?:\w{8,}|test-farfor-e2e-2026)/i,
          `Every card on the daily page must show its advertising marking at ${i}`);
      }
      assert.ok(await page.locator('a[href="/catalog"]').count() > 0, "Daily page must link to the catalog");
      // A store slug must still redirect, and the footer must expose the page site-wide.
      const legacy = await page.goto(BASE_URL + "/promokody/farfor", { waitUntil: "domcontentloaded" });
      assert.equal(new URL(page.url()).pathname, "/store/farfor", "Legacy /promokody/<store> must still redirect");
      assert.ok(legacy && legacy.status() < 400);
      // Store pages render no footer, so check the pages that do.
      await page.goto(BASE_URL + "/", { waitUntil: "domcontentloaded" });
      await page.locator('footer a[href="/promokody/segodnya"]').first()
        .waitFor({ state: "attached", timeout: 10000 })
        .catch(() => assert.fail("Footer must link to the daily page"));
      await context.close();
      passedTests++;
    }

    // SCENARIO 17: real hydrated card, terms modal, table and coupon detail
    // must format the permanent date-only FARFOR fixture as Moscow Dec 31.
    // The modal opens only after React hydrates, avoiding an SSR-only false pass.
    // No partner links or copy buttons are activated by this scenario.
    console.log("\n[Test 17] Coupon deadline parity across Moscow and New York");
    for (const timezoneId of ["Europe/Moscow", "America/New_York"]) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId });
      try {
        const page = await context.newPage();
        // Keep all external navigation blocked: this is a display-only regression.
        await page.route(/https?:\/\//, async (route) =>
          new URL(route.request().url()).origin === BASE_URL ? route.continue() : route.abort());
        const response = await page.goto(BASE_URL + "/store/farfor", { waitUntil: "domcontentloaded" });
        assert.equal(response?.status(), 200);
        const card = page.locator("#coupon-99233301");
        await card.waitFor({ state: "visible", timeout: 10000 });
        const terms = card.getByRole("button", { name: "Условия акции", exact: true });
        const modal = page.locator('div[role="dialog"][aria-modal="true"]').filter({ hasText: "Действует:" });
        for (let attempt = 0; attempt < 5; attempt++) {
          await terms.click();
          try { await modal.waitFor({ state: "visible", timeout: 2500 }); break; }
          catch { await page.waitForTimeout(500); }
        }
        await modal.waitFor({ state: "visible", timeout: 5000 });
        const cardCopy = await card.innerText();
        const modalCopy = await modal.innerText();
        assert.match(cardCopy, /до 31 декабря/, `${timezoneId}: card`);
        assert.match(modalCopy, /Действует:\s*до 31 декабря/, `${timezoneId}: hydrated modal`);
        assert.doesNotMatch(cardCopy + modalCopy, /до 30 декабря/, timezoneId);
        await modal.getByRole("button", { name: "Закрыть", exact: true }).click();
        const row = page.locator('section[aria-label^="Сводная таблица"] tbody tr').filter({ hasText: "FA••••T1" });
        assert.equal(await row.count(), 1);
        assert.match(await row.locator("td").nth(4).innerText(), /^до 31 дек\.?$/, `${timezoneId}: summary table`);
        const detail = await page.goto(BASE_URL + "/store/farfor/FARFORTEST1", { waitUntil: "domcontentloaded" });
        assert.equal(detail?.status(), 200);
        assert.match(await page.getByText("Действует до 31.12.2028.", {exact:true}).innerText(), /31\.12\.2028/);
        // Structured dates remain the source's date-only value, not a local day.
        const structured = await page.locator('script[type="application/ld+json"]').allTextContents();
        assert.ok(structured.some((entry) => JSON.parse(entry).validThrough === "2028-12-31"), "Source cutoff unchanged");
      } finally {
        await context.close();
      }
    }
    passedTests++;

    // SCENARIO 18: exact homepage coupon anchors, real document navigation,
    // desktop/touch, history and normal modifier-click semantics.
    console.log("\n[Test 18] Native homepage quick-offer navigation");
    const quickSelector = 'section[aria-labelledby="home-offers-heading"] a[href^="/store/"][href*="#coupon-"]';
    const discovery = await browser.newContext();
    let quickHrefs;
    try {
      const page = await discovery.newPage();
      await page.goto(BASE_URL + "/", { waitUntil: "domcontentloaded" });
      quickHrefs = await page.locator(quickSelector).evaluateAll(links => links.map(link => link.getAttribute("href")));
      assert(quickHrefs.length > 0 && quickHrefs.length <= 4, "Expected real compact homepage offers");
      assert.equal(new Set(quickHrefs).size, quickHrefs.length);
    } finally {
      await discovery.close();
    }

    async function assertQuickTarget(page, href, sourceErid) {
      const url = new URL(href, BASE_URL);
      await page.waitForURL(url.href, { timeout: 15000 });
      const id = url.hash.slice(1);
      const target = page.locator("#" + id);
      assert.equal(await target.count(), 1, "Exact coupon anchor " + href);
      await target.waitFor({ state: "visible", timeout: 10000 });
      await page.waitForFunction(id => {
        const node = document.getElementById(id);
        const box = node?.getBoundingClientRect();
        return box && box.height > 0 && box.bottom > 0 && box.top < innerHeight;
      }, id, { timeout: 10000 });
      if (sourceErid) assert((await target.innerText()).includes(sourceErid), "Ad attribution kept for " + href);
    }

    for (let i = 0; i < quickHrefs.length; i++) {
      const href = quickHrefs[i];
      assert.match(href, /^\/store\/[a-z0-9-]+#coupon-\d+$/i);
      const touch = i % 2 === 1;
      const context = await browser.newContext({
        viewport: touch ? { width: 390, height: 844 } : { width: 1440, height: 900 },
        hasTouch: touch, isMobile: touch,
      });
      try {
        await context.route(/https?:\/\//, route =>
          new URL(route.request().url()).origin === BASE_URL ? route.continue() : route.abort());
        const page = await context.newPage();
        await page.goto(BASE_URL + "/", { waitUntil: "domcontentloaded" });
        const link = page.locator(quickSelector).and(page.locator('a[href="' + href + '"]'));
        assert.equal(await link.count(), 1);
        await link.scrollIntoViewIfNeeded();
        // Let ordinary hydration and viewport prefetch run; SSR-only links
        // would otherwise mask a regression back to Next Link.
        await page.waitForTimeout(700);
        const source = await link.locator("xpath=ancestor::article").innerText();
        const sourceErid = source.match(/erid\s*[:：]\s*([a-z0-9]+)/i)?.[1];
        const documentRequest = page.waitForRequest(request =>
          request.isNavigationRequest() && request.resourceType() === "document" &&
          new URL(request.url()).pathname === new URL(href, BASE_URL).pathname,
          { timeout: 15000 });
        await Promise.all([documentRequest, touch ? link.tap() : link.click()]);
        await assertQuickTarget(page, href, sourceErid);
        await page.goBack({ waitUntil: "domcontentloaded" });
        assert.equal(new URL(page.url()).pathname, "/");
        await link.waitFor({ state: "visible" });
        await page.goForward({ waitUntil: "domcontentloaded" });
        await assertQuickTarget(page, href, sourceErid);
        // A modified desktop click must open a new tab, not hijack the current one.
        if (i === 0) {
          await page.goBack({ waitUntil: "domcontentloaded" });
          const newTab = context.waitForEvent("page", { timeout: 15000 });
          await link.click({ modifiers: [process.platform === "darwin" ? "Meta" : "Control"] });
          const popup = await newTab;
          try {
            await assertQuickTarget(popup, href, sourceErid);
            assert.equal(new URL(page.url()).pathname, "/");
          } finally {
            await popup.close();
          }
        }
      } finally {
        await context.close();
      }
    }
    passedTests++;

    await browser.close();

    console.log("\n================================================================================");
    console.log(`🎉 ВСЕ ${passedTests}/${totalTests} РАСШИРЕННЫХ E2E СЦЕНАРИЕВ УСПЕШНО ВЫПОЛНЕНЫ!`);
    console.log("================================================================================");
  } finally {
    cleanup();
  }
}

run()
  .then(() => {
    cleanup();
    process.exit(0);
  })
  .catch((err) => {
    cleanup();
    console.error("❌ Тест E2E завершился с ошибкой:", err);
    process.exit(1);
  });
