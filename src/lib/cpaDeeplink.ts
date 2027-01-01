/**
 * src/lib/cpaDeeplink.ts
 *
 * Fail-closed CPA deeplink builder for wrapping public/direct merchant offers
 * (e.g., seasonal sales or universal merchant promo codes) into verified CPA
 * attribution links with mandatory ERID marking.
 */

const VALID_ERID_RE = /^[a-z0-9]{8,40}$/i;

export type CpaDeeplinkSpec =
  | {
      network: "gdeslon";
      affiliateHash: string;
      merchantId: string | number;
      erid: string;
      targetUrl: string;
      subId?: string;
    }
  | {
      network: "advcake";
      offerHash: string;
      erid: string;
      targetUrl: string;
      host?: "go.redav.online" | "go.avck.ws";
    }
  | {
      network: "admitad";
      host: string;
      campaignHash: string;
      erid: string;
      targetUrl: string;
      subId?: string;
    };

function sanitizeTargetUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
    return u.href;
  } catch {
    return null;
  }
}

function sanitizeErid(raw: string): string | null {
  const erid = String(raw || "").trim();
  return VALID_ERID_RE.test(erid) ? erid : null;
}

export function buildCpaDeeplink(spec: CpaDeeplinkSpec): string | null {
  const target = sanitizeTargetUrl(spec.targetUrl);
  const erid = sanitizeErid(spec.erid);
  if (!target || !erid) return null;

  if (spec.network === "gdeslon") {
    const hash = String(spec.affiliateHash || "").trim();
    const mid = String(spec.merchantId || "").trim();
    if (!/^[a-z0-9]{8,64}$/i.test(hash) || !/^\d{1,12}$/.test(mid)) return null;
    const u = new URL(`https://xf.gdeslon.ru/ck/${hash}/${mid}`);
    u.searchParams.set("erid", erid);
    u.searchParams.set("goto", target);
    if (spec.subId && /^[a-z0-9_-]{1,64}$/i.test(spec.subId)) {
      u.searchParams.set("sub_id", spec.subId);
    }
    return u.href;
  }

  if (spec.network === "advcake") {
    const hash = String(spec.offerHash || "").trim();
    const host = spec.host || "go.redav.online";
    if (!/^[a-z0-9]{8,64}$/i.test(hash)) return null;
    const u = new URL(`https://${host}/${hash}`);
    u.searchParams.set("erid", erid);
    u.searchParams.set("dl", target);
    return u.href;
  }

  if (spec.network === "admitad") {
    const host = String(spec.host || "").trim().toLowerCase();
    const hash = String(spec.campaignHash || "").trim();
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host) || !/^[a-z0-9]{8,64}$/i.test(hash)) return null;
    const u = new URL(`https://${host}/g/${hash}/`);
    u.searchParams.set("erid", erid);
    u.searchParams.set("ulp", target);
    if (spec.subId && /^[a-z0-9_-]{1,64}$/i.test(spec.subId)) {
      u.searchParams.set("subid", spec.subId);
    }
    return u.href;
  }

  return null;
}
