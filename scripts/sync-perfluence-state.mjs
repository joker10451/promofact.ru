/**
 * scripts/sync-perfluence-state.mjs
 *
 * Синхронизация состояния проектов Perfluence:
 * 1. Авто-паузы: проверяет /projects/my и /notifications?tabs=news -> обновляет src/data/dynamic-paused-projects.json.
 * 2. Авто-продление сайт-размещений (promofact.ru, accountId=3074542):
 *    для одобренных проектов, где ссылка обновилась и нет запланированного/свежего сайт-поста,
 *    нажимает create-publication, чтобы --site-screenshots-only сразу сдал отчёт.
 */

import fs from "node:fs";
import path from "node:path";

const SITE_ACCOUNT_ID = "3074542";
const SESSION_FILE = path.join(process.cwd(), "data", "perfluence_session.json");
const PAUSED_FILE = path.join(process.cwd(), "src", "data", "dynamic-paused-projects.json");
const FEED_FILE = path.join(process.cwd(), "src", "data", "perfluence-feed.json");

// Юридические / постоянные стопы, которые никогда не снимаются автоматически
const HARD_PAUSED_IDS = new Set([4676, 3791]);
const HARD_PAUSED_SLUGS = ["delimobil", "winlab", "ulybatl", "ulybatl-oplata-ulybkoy"];

function loadCookieHeader() {
  const b64 = process.env.PERFLUENCE_SESSION_B64;
  if (b64) {
    try {
      const s = JSON.parse(Buffer.from(b64, "base64").toString("utf8"));
      return (s.cookies || []).filter((c) => c.domain.includes("perfluence.net")).map((c) => `${c.name}=${c.value}`).join("; ");
    } catch {}
  }
  if (fs.existsSync(SESSION_FILE)) {
    const s = JSON.parse(fs.readFileSync(SESSION_FILE, "utf8"));
    return (s.cookies || []).filter((c) => c.domain.includes("perfluence.net")).map((c) => `${c.name}=${c.value}`).join("; ");
  }
  return "";
}

function slugifyProjectName(name) {
  const map = {
    "fix price": "fix-price",
    "делимобиль": "delimobil",
    "винлаб": "winlab",
    "улыбатл": "ulybatl",
  };
  const lower = String(name || "").trim().toLowerCase();
  for (const [k, v] of Object.entries(map)) {
    if (lower.includes(k)) return v;
  }
  return null;
}

async function fetchHtml(url, cookie) {
  const res = await fetch(url, {
    headers: { Cookie: cookie, "User-Agent": "Mozilla/5.0" },
    redirect: "manual",
    signal: AbortSignal.timeout(15000),
  });
  if (res.status >= 300 && res.status < 400) {
    const loc = res.headers.get("location") || "";
    if (/login/i.test(loc)) throw new Error("PERFLUENCE_SESSION_EXPIRED");
  }
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return await res.text();
}

async function main() {
  const cookie = loadCookieHeader();
  if (!cookie) {
    console.log("ℹ️ Сессия Perfluence не найдена — пропускаем sync-perfluence-state.");
    return;
  }

  let currentPaused = { updatedAt: new Date().toISOString(), pausedProjectIds: [4028], pausedSlugs: ["fix-price"] };
  if (fs.existsSync(PAUSED_FILE)) {
    try {
      currentPaused = JSON.parse(fs.readFileSync(PAUSED_FILE, "utf8"));
    } catch {}
  }

  const pausedIds = new Set((currentPaused.pausedProjectIds || []).map(Number).filter(Boolean));
  const pausedSlugs = new Set((currentPaused.pausedSlugs || []).map((s) => String(s).toLowerCase()));

  try {
    // 1. Проверяем новости на паузы и снятие пауз за последние дни
    const newsHtml = await fetchHtml("https://dash.perfluence.net/notifications?tabs=news", cookie);
    const entryMatches = [...newsHtml.matchAll(/<a[^>]+href="\/entries\/view\/\d+"[^>]*>([\s\S]*?)<\/a>/gi)];
    const projectStatusMentions = [];
    for (const m of entryMatches.slice(0, 20)) {
      const txt = m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      if (/пауз/i.test(txt)) {
        projectStatusMentions.push(txt);
      }
    }
    if (projectStatusMentions.length > 0) {
      console.log("[sync-state] Найдены новости о паузах:", projectStatusMentions.slice(0, 5));
    }

    // 2. Проверяем список проектов в работе (/projects/my)
    const myHtml = await fetchHtml("https://dash.perfluence.net/projects/my", cookie);
    const rowRe = /href="\/project\/(\d+)\/view"[^>]*>([^<]+)<[\s\S]{0,800}?(На паузе|Остановлен|Активен|Публикация постов|Набор блогеров)/gi;
    let rm;
    let activeCount = 0;
    while ((rm = rowRe.exec(myHtml)) !== null) {
      const pid = Number(rm[1]);
      const pname = rm[2].trim();
      const status = rm[3].trim();
      const mappedSlug = slugifyProjectName(pname);
      if (/паузе|остановлен/i.test(status)) {
        pausedIds.add(pid);
        if (mappedSlug) pausedSlugs.add(mappedSlug);
      } else if (/активен|публикация/i.test(status)) {
        activeCount++;
        if (!HARD_PAUSED_IDS.has(pid)) {
          pausedIds.delete(pid);
          if (mappedSlug && !HARD_PAUSED_SLUGS.includes(mappedSlug)) {
            pausedSlugs.delete(mappedSlug);
          }
        }
      }
    }

    const nextPaused = {
      updatedAt: new Date().toISOString(),
      pausedProjectIds: [...pausedIds].sort((a, b) => a - b),
      pausedSlugs: [...pausedSlugs].sort(),
    };
    fs.writeFileSync(PAUSED_FILE, JSON.stringify(nextPaused, null, 2) + "\n", "utf8");
    console.log(`[sync-state] Паузы обновлены: ID=${nextPaused.pausedProjectIds.join(", ") || "нет"}, активных в /projects/my: ${activeCount}`);

    // 3. Проверяем фид: у каких одобренных сайт-проектов в фиде остались только /smart_zakupka/ ссылки
    // (значит пора обновить сайт-публикацию для accountId=3074542)
    if (fs.existsSync(FEED_FILE)) {
      const feed = JSON.parse(fs.readFileSync(FEED_FILE, "utf8"));
      const items = Object.values(feed.data || {});
      let renewed = 0;
      for (const item of items) {
        const pid = Number(item.project?.id);
        if (!pid || pausedIds.has(pid) || HARD_PAUSED_IDS.has(pid)) continue;
        const links = (item.groups || []).flatMap((g) => (g.links_for_subscribers || []).map((l) => l.link || ""));
        const hasSite = links.some((l) => l.includes("/sites/"));
        const hasTg = links.some((l) => l.includes("/smart_zakupka/"));
        if (!hasSite && hasTg && renewed < 5) {
          // Проверяем, одобрен ли promofact.ru на этом проекте и нет ли уже запланированного поста
          const accHtml = await fetchHtml(`https://dash.perfluence.net/project/${pid}/accounts`, cookie);
          const idx = accHtml.indexOf("promofact.ru");
          if (idx === -1) continue;
          const chunk = accHtml.slice(Math.max(0, idx - 600), idx + 2500);
          if (!/Аккаунт одобрен/i.test(chunk)) continue;
          if (/Внести скриншот|Подготовить пост/i.test(chunk)) continue; // уже есть запланированный пост
          if (/Повторить публикацию/i.test(chunk)) {
            const createUrl = `https://dash.perfluence.net/blogger/posts/create-publication?return-back=1&projectId=${pid}&accountId=${SITE_ACCOUNT_ID}`;
            const cr = await fetch(createUrl, {
              headers: { Cookie: cookie, "User-Agent": "Mozilla/5.0", "X-Requested-With": "XMLHttpRequest" },
              redirect: "manual",
              signal: AbortSignal.timeout(15000),
            });
            console.log(`[sync-state] Авто-продление сайт-поста #${pid} (${item.project?.name}): HTTP ${cr.status}`);
            renewed++;
          }
        }
      }
    }
  } catch (err) {
    console.warn("⚠️ [sync-state] Не удалось синхронизировать состояние Perfluence:", err.message);
  }
}

main();
