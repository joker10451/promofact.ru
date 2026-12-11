import assert from "node:assert/strict";
import fs from "node:fs";
import { getCityFaq, getCityCategoryFaq, buildFaqJsonLd } from "../src/lib/geoFaq.ts";

// Google treats FAQPage markup without matching visible text as spam markup.
// Every question in the schema must be rendered on the page from the same array.

const pages = [
  {
    file: "src/app/gorod/[slug]/page.tsx",
    items: getCityFaq("Москва", "в Москве"),
    label: "/gorod/[slug]",
  },
  {
    file: "src/app/gorod/[slug]/[category]/page.tsx",
    items: getCityCategoryFaq("Москва", "в Москве", "Доставка продуктов"),
    label: "/gorod/[slug]/[category]",
  },
];

for (const page of pages) {
  const source = fs.readFileSync(page.file, "utf-8");

  assert.ok(page.items.length > 0, `${page.label}: FAQ must not be empty`);

  // Schema is built from the shared list, not written by hand.
  assert.match(
    source,
    /buildFaqJsonLd\(/,
    `${page.label}: FAQPage schema must come from buildFaqJsonLd()`,
  );
  assert.doesNotMatch(
    source,
    /"@type":\s*"FAQPage"/,
    `${page.label}: no hand-written FAQPage literal — it drifts from the visible text`,
  );

  // Visible accordion renders the same array.
  assert.match(
    source,
    /<FaqList\s+items=\{faqItems\}/,
    `${page.label}: visible FaqList must receive the same faqItems array`,
  );

  // Every schema answer must exist verbatim in the shared source list.
  const jsonLd = buildFaqJsonLd(page.items);
  for (const question of jsonLd.mainEntity) {
    assert.ok(question.name.length > 10, `${page.label}: question too short: ${question.name}`);
    assert.ok(
      page.items.some((item) => item.q === question.name && item.a === question.acceptedAnswer.text),
      `${page.label}: schema question not backed by visible content: ${question.name}`,
    );
  }
}

// City and city+category must not reuse the same questions — thin duplication.
const cityQuestions = new Set(getCityFaq("Москва", "в Москве").map((i) => i.q));
const cityCatQuestions = getCityCategoryFaq("Москва", "в Москве", "Одежда").map((i) => i.q);
assert.ok(
  cityCatQuestions.every((q) => !cityQuestions.has(q)),
  "City and city+category pages must ask different questions",
);

// The FAQ must stay city-specific: a shared template without the city name
// produces hundreds of near-identical pages.
assert.ok(
  getCityFaq("Казань", "в Казани").every((i) => i.q.includes("Казани") || i.a.includes("Казани")),
  "Every city FAQ entry must mention the city",
);
assert.ok(
  getCityCategoryFaq("Казань", "в Казани", "Одежда").every((i) => i.q.includes("в Казани")),
  "Every city+category question must mention the city",
);
// The second answer is generic on purpose ("как применить код"), but it must
// never hardcode another city. The first one is city-scoped by design.
assert.ok(
  getCityCategoryFaq("Казань", "в Казани", "Одежда")[0].a.includes("в Казани"),
  "City+category FAQ answer must name the city",
);
assert.ok(
  getCityCategoryFaq("Казань", "в Казани", "Одежда").every(
    (i) => !/в Москве|в Санкт-Петербурге/.test(i.a + i.q),
  ),
  "City+category FAQ must not leak another city",
);

console.log("PASS: city FAQ schema matches visible content on /gorod/[slug] and /gorod/[slug]/[category]");
