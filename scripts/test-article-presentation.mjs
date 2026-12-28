import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { getArticles } from "../src/lib/articles.ts";
import {
  articlePublicationDate, formatArticlePublicationDate, articleReadingMinutes, articleSections,
} from "../src/lib/articlePresentation.ts";

assert.equal(articlePublicationDate(undefined), undefined);
for (const date of ["", "2026-02-29", "2026-02-30", "2026-13-01", "2026-9-01", "2026-10-01T10:15:00Z"]) {
  assert.equal(articlePublicationDate(date), undefined, date);
}
assert.equal(articlePublicationDate("2024-02-29"), "2024-02-29");
assert.equal(articlePublicationDate("2026-12-11"), "2026-12-11");
assert.match(formatArticlePublicationDate("2026-12-11"), /11 декабря 2026/);
assert.equal(articleReadingMinutes([]), 1);
assert.equal(articleReadingMinutes(["экономия ".repeat(180)]), 1);
assert.equal(articleReadingMinutes(["экономия ".repeat(181)]), 2);
assert.equal(articleReadingMinutes(["экономия ".repeat(541)]), 4);

const body = ["Введение", "## Условия", "Текст", "## Условия", "## Условия 2", "##  ", "## Скидка 35%"];
const sections = articleSections(body);
assert.deepEqual(sections.map(s => s.index), [1, 3, 4, 6]);
assert.deepEqual(sections.map(s => s.id), ["article-section-условия", "article-section-условия-2", "article-section-условия-2-2", "article-section-скидка-35"]);
assert.deepEqual(articleSections(["Ещё абзац", ...body]).map(s=>s.id), sections.map(s=>s.id), "IDs do not depend on paragraph position");

const articles = getArticles();
let dated = 0;
let indexedContents = 0;
for (const article of articles) {
  const headings = articleSections(article.body);
  assert.equal(new Set(headings.map(s=>s.id)).size, headings.length, `${article.slug}: unique headings`);
  for (const section of headings) {
    assert.equal(article.body[section.index].slice(3).trim(), section.title);
    assert.match(section.id, /^article-section-/u);
  }
  if (articlePublicationDate(article.published)) dated++;
  if (headings.length >= 3) indexedContents++;
  assert.ok(articleReadingMinutes([article.description, ...article.body]) >= 1);
}

const source = fs.readFileSync("src/app/sovety/[slug]/page.tsx", "utf8");
assert.ok(!source.includes('article.published || "2026-'));
assert.equal(source.includes("dateModified:"), false, "No verified update field in article records");
assert.match(source, /published \? \{ datePublished: published \}/u);
assert.match(source, /<time dateTime=\{published\}>/u);
assert.match(source, /id=\{sectionByIndex\.get\(i\)\?\.id\}/u);
assert.match(source, /href=\{`#\$\{section\.id\}`\}/u);
assert.ok(!source.includes("3–4 мин чтения"));
assert.ok(!source.includes('"Актуально"'));

if (process.argv.includes("--html")) {
  // Check real Next static documents, not snapshots of a manually constructed component.
  for (const article of articles) {
    const file = path.join(".next/server/app/sovety", `${article.slug}.html`);
    const html = fs.readFileSync(file, "utf8");
    const schema = [...html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gu)]
      .map(m => JSON.parse(m[1])).filter(o=>o["@type"] === "Article");
    assert.equal(schema.length, 1, `${article.slug}: one Article JSON-LD`);
    const date = articlePublicationDate(article.published);
    assert.equal(schema[0].datePublished, date, `${article.slug}: truthful schema`);
    assert.equal("dateModified" in schema[0], false, `${article.slug}: no unverified modification date`);
    assert.equal(html.includes(`dateTime="${date}"`), Boolean(date), `${article.slug}: matched visible date`);
    assert.equal(html.includes("aria-label=\"Оглавление статьи\""), articleSections(article.body).length >= 3, `${article.slug}: navigation only with sections`);
    for (const section of articleSections(article.body)) {
      assert.equal(html.split(`id="${section.id}"`).length, 2, `${article.slug}: exactly one heading target`);
      if (articleSections(article.body).length >= 3) assert.ok(html.includes(`href="#${section.id}"`), `${article.slug}: matching anchor`);
    }
    assert.ok(html.includes(`rel="canonical" href="https://promofact.ru/sovety/${article.slug}"`), `${article.slug}: canonical retained`);
  }
  console.log(`SSR HTML ${articles.length}/${articles.length} PASS`);
}
console.log(`Article content audit PASS: ${articles.length} articles, ${dated} recorded dates, ${articles.length - dated} missing dates omitted, ${indexedContents} TOCs`);
