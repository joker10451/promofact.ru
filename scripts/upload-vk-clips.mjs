// node scripts/upload-vk-clips.mjs [slug …] [--dry-run]
//
// Заливает готовые ролики в клипы сообщества ВК через API, чтобы не кликать
// каждый вручную: 18 роликов вручную — это час работы и пара сорванных
// загрузок. Описание берётся из coupon-video/out/<slug>-site.txt, поэтому
// текст в клипе, в описании к ролику и на сайте не расходится.
//
// Нужен VK_USER_TOKEN — токен администратора сообщества с правами video.
// Его можно положить в .env.local рядом с VK_GROUP_ID.
import fs from "node:fs";
import path from "node:path";

const API = "https://api.vk.com/method";
const VERSION = "5.199";
const OUT_DIRS = [
  path.join(process.cwd(), "coupon-video", "out"),
  path.resolve(process.cwd(), "..", "promofact-video", "out"),
];

function findOutFile(candidates) {
  for (const dir of OUT_DIRS) {
    for (const name of candidates) {
      const p = path.join(dir, name);
      if (fs.existsSync(p)) return p;
    }
  }
  return null;
}

function readEnv() {
  const env = { ...process.env };
  const file = path.join(process.cwd(), ".env.local");
  if (fs.existsSync(file)) {
    for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
      if (!m) continue;
      let val = (m[2] || "").trim().replace(/^["']|["']$/g, "");
      if (!env[m[1]]) env[m[1]] = val;
    }
  }
  return env;
}

async function api(method, token, params) {
  const body = new URLSearchParams({ ...params, access_token: token, v: VERSION });
  const res = await fetch(`${API}/${method}`, { method: "POST", body });
  const json = await res.json();
  if (json.error) throw new Error(`${method}: ${json.error.error_msg}`);
  return json.response;
}

/** Первая строка после «ОПИСАНИЕ:» плюс адрес страницы и теги. */
function descriptionFor(slug) {
  const file = findOutFile([`${slug}-site.txt`]);
  if (!file) return null;
  const text = fs.readFileSync(file, "utf8");
  const body = (text.split("ОПИСАНИЕ:")[1] || "").trim();
  const lines = body.split(/\r?\n/).filter(Boolean);
  const main = lines[0] || "";
  const link = lines.find((l) => l.includes("promofact.ru")) || "";
  const tags = lines.find((l) => l.trim().startsWith("#")) || "";
  const url = link.replace(/^[^h]*/, "").trim();
  return [main, url ? `Все коды и условия: ${url}` : "", tags].filter(Boolean).join("\n");
}

/**
 * Трек из каталога ВК. Клипы с музыкой попадают в ленты по звуку, без неё
 * ролик живёт только на странице сообщества. Идентификатор берётся из ссылки
 * на аудиозапись: vk.com/audio-2001234567_123456789 → «-2001234567_123456789».
 */
function parseAudio(value) {
  if (!value) return null;
  const m = String(value).match(/(-?\d+)_(\d+)/);
  if (!m) throw new Error(`не разобрал трек «${value}», нужен вид -2001234567_123456789`);
  return { audio_owner_id: m[1], audio_id: m[2] };
}

async function uploadClip(token, groupId, slug, dryRun, audio) {
  const video = findOutFile([`${slug}-site-final.mp4`, `${slug}.mp4`]);
  if (!video) throw new Error("нет файла ролика");
  const description = descriptionFor(slug);
  if (!description) throw new Error("нет описания в out/<slug>-site.txt");

  if (dryRun) {
    console.log(`\n[${slug}] ${(fs.statSync(video).size / 1024 / 1024).toFixed(1)} МБ`);
    console.log(description);
    if (audio) console.log(`трек: ${audio.audio_owner_id}_${audio.audio_id}`);
    return "dry-run";
  }

  // shortVideo.create отдаёт адрес для загрузки файла клипа
  const params = {
    group_id: String(groupId).replace("-", ""),
    description,
    ...(audio || {}),
  };
  let created;
  try {
    created = await api("shortVideo.create", token, params);
  } catch (e) {
    // Параметры аудио у метода недокументированы и могут не приниматься —
    // тогда клип публикуется без музыки, а не падает целиком.
    if (!audio) throw e;
    console.log(`  трек не принят (${e.message}), публикую без музыки`);
    created = await api("shortVideo.create", token, {
      group_id: String(groupId).replace("-", ""),
      description,
    });
  }
  const uploadUrl = created.upload_url;

  const form = new FormData();
  form.append("file", new Blob([fs.readFileSync(video)], { type: "video/mp4" }), `${slug}.mp4`);
  const upRes = await fetch(uploadUrl, { method: "POST", body: form });
  const upJson = await upRes.json();
  if (upJson.error) throw new Error(`загрузка: ${JSON.stringify(upJson.error).slice(0, 120)}`);

  return upJson.response?.video_id || upJson.video_id || "опубликован";
}

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const audioArg = args.find((a) => a.startsWith("--audio="))?.split("=")[1];
const slugs = args.filter((a) => !a.startsWith("--"));
if (!slugs.length) {
  console.error("укажи slug роликов, например: yandeks-lavka tutu");
  process.exit(1);
}

const env = readEnv();
const token = env.VK_USER_TOKEN;
const groupId = env.VK_GROUP_ID;
if (!dryRun && !token) {
  console.error(
    "нет VK_USER_TOKEN. Нужен токен администратора сообщества с правами video —\n" +
      "положите его в .env.local строкой VK_USER_TOKEN=…",
  );
  process.exit(1);
}
if (!groupId) {
  console.error("нет VK_GROUP_ID в окружении");
  process.exit(1);
}

const audio = parseAudio(audioArg || env.VK_CLIP_AUDIO);

let ok = 0;
for (const slug of slugs) {
  try {
    const id = await uploadClip(token, groupId, slug, dryRun, audio);
    ok += 1;
    console.log(`готово: ${slug} → ${id}`);
  } catch (e) {
    console.log(`ОШИБКА: ${slug} — ${e.message}`);
  }
}
console.log(`\nзалито: ${ok} из ${slugs.length}`);
