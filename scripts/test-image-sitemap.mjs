import assert from "node:assert/strict";
import fs from "node:fs";

// Both routes must apply the same store eligibility rules and refresh policy.
const primary = fs.readFileSync("src/app/sitemap.ts", "utf8");
const images = fs.readFileSync("src/app/sitemap-images.xml/route.ts", "utf8");
for (const source of [primary, images]) {
  assert.match(source, /isStoreIndexable\(store\.slug, store\.coupons\.length\)/);
  assert.match(source, /isStoreCatalogIndexable\(store\)/);
  assert.match(source, /export const revalidate = 21600;/);
}

// Inspect actual build output rather than merely trusting source patterns.
if (process.argv.includes("--xml")) {
  const pageLocations = file => [...fs.readFileSync(file, "utf8").matchAll(/<loc>(.*?)<\/loc>/gs)].map(m=>m[1]);
  const main = new Set(pageLocations(".next/server/app/sitemap.xml.body"));
  const image = pageLocations(".next/server/app/sitemap-images.xml.body");
  assert.ok(main.size > 0 && image.length > 0);
  assert.equal(new Set(image).size, image.length, "Duplicate image page URL");
  const excluded = image.filter(url=>!main.has(url));
  assert.deepEqual(excluded, [], "Image sitemap includes non-indexable page(s)");
  console.log(`Generated sitemap subset PASS: ${image.length} image pages within ${main.size} canonical pages`);
}
console.log("Image sitemap indexability policy PASS");
