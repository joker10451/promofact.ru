import { inspectCatalogParity, catalogParitySummary } from "./catalog-parity-core.mjs";

const result = await inspectCatalogParity(process.env.CATALOG_PARITY_BASE_URL || "https://promofact.ru");
console.log(catalogParitySummary(result));
console.log(JSON.stringify(result, null, 2));
if (result.status !== "ok" && result.status !== "recovered") process.exitCode = 1;
