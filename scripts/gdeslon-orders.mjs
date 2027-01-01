#!/usr/bin/env node
/**
 * scripts/gdeslon-orders.mjs
 *
 * Client for GdeSlon Orders JSON API (`POST https://gdeslon.ru/api/orders/`).
 * Uses Basic Auth (`GDESLON_PARTNER_ID:GDESLON_ORDERS_API_KEY`) strictly from
 * environment / `.env.local`. Never prints credentials.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const GDESLON_STORE_ID_OFFSET = 10_000_000;

function loadEnvLocal() {
  for (const name of [".env.local", ".env"]) {
    const p = path.resolve(name);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!m || process.env[m[1]] !== undefined) continue;
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

export async function fetchGdeSlonOrders({
  partnerId = process.env.GDESLON_PARTNER_ID,
  apiKey = process.env.GDESLON_ORDERS_API_KEY,
  periodDays = 30,
  states = [0, 2, 3, 4],
} = {}) {
  const pid = String(partnerId || "").trim();
  const key = String(apiKey || "").trim();
  if (!pid || !key) return { configured: false, orders: [] };

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const auth = Buffer.from(`${pid}:${key}`).toString("base64");
  const res = await fetch("https://www.gdeslon.ru/api/orders/", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      created_at: { date: today, period: periodDays },
      state: states,
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    throw new Error(`GdeSlon Orders API HTTP ${res.status}`);
  }
  const data = await res.json();
  const orders = Array.isArray(data)
    ? data
    : Array.isArray(data?.orders)
      ? data.orders
      : Array.isArray(data?.data)
        ? data.data
        : [];
  return { configured: true, orders };
}

export function aggregateGdeSlonEarnings(orders) {
  const byProject = new Map();
  let totalPayment = 0;
  let confirmedPayment = 0;
  const byState = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };

  for (const row of Array.isArray(orders) ? orders : []) {
    const state = Number(row?.state);
    if (state in byState) byState[state] += 1;
    if (state === 1) continue; // cancelled
    const pay = Number(row?.partner_payment || 0);
    if (!Number.isFinite(pay) || pay <= 0) continue;
    totalPayment += pay;
    if (state === 3 || state === 4) confirmedPayment += pay;

    const mid = Number(row?.merchant_id);
    if (Number.isSafeInteger(mid) && mid > 0) {
      const syntheticProjectId = GDESLON_STORE_ID_OFFSET + mid;
      byProject.set(syntheticProjectId, (byProject.get(syntheticProjectId) ?? 0) + pay);
    }
  }

  return {
    totalOrders: Array.isArray(orders) ? orders.length : 0,
    totalPayment: Number(totalPayment.toFixed(2)),
    confirmedPayment: Number(confirmedPayment.toFixed(2)),
    byState,
    byProject,
  };
}

async function main() {
  loadEnvLocal();
  const { configured, orders } = await fetchGdeSlonOrders({ periodDays: 30, states: [0, 1, 2, 3, 4] });
  if (!configured) {
    console.log("ℹ️ GDESLON_PARTNER_ID / GDESLON_ORDERS_API_KEY не заданы.");
    return;
  }
  const summary = aggregateGdeSlonEarnings(orders);
  console.log(
    `✓ GdeSlon Orders API OK (30д): заказов=${summary.totalOrders}, доход=${summary.totalPayment} ₽ (подтверждено=${summary.confirmedPayment} ₽), статусы=${JSON.stringify(summary.byState)}`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error("Ошибка GdeSlon Orders API:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
