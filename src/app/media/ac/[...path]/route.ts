import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

const ADVCAKE_LOGOS_ORIGIN = "https://static.advcake.ru/upload/logos/";
const LOCAL_MIRROR_ROOT = path.resolve(process.cwd(), "public", "advcake-logos");

const CONTENT_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".avif": "image/avif",
};

const CACHE_HEADERS = {
  "Cache-Control": "public, max-age=2592000, s-maxage=2592000, stale-while-revalidate=86400, immutable",
  "X-Content-Type-Options": "nosniff",
};

function sanitizeSegments(segments: string[] | undefined): string[] | null {
  if (!Array.isArray(segments) || segments.length === 0 || segments.length > 4) return null;
  for (const seg of segments) {
    if (!seg || seg === "." || seg === ".." || !/^[a-zA-Z0-9._-]+$/.test(seg)) {
      return null;
    }
  }
  const ext = path.extname(segments[segments.length - 1]).toLowerCase();
  if (!CONTENT_TYPES[ext]) return null;
  return segments;
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path: rawSegments } = await context.params;
  const segments = sanitizeSegments(rawSegments);
  if (!segments) {
    return NextResponse.json({ error: "Invalid logo path" }, { status: 400 });
  }

  const ext = path.extname(segments[segments.length - 1]).toLowerCase();
  const contentType = CONTENT_TYPES[ext];
  const extraHeaders: Record<string, string> = {
    ...CACHE_HEADERS,
    "Content-Type": contentType,
    ...(ext === ".svg" ? { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'" } : {}),
  };

  const localPath = path.resolve(LOCAL_MIRROR_ROOT, ...segments);
  if (localPath.startsWith(LOCAL_MIRROR_ROOT + path.sep)) {
    try {
      const buf = await fs.readFile(localPath);
      return new NextResponse(buf, { status: 200, headers: extraHeaders });
    } catch {
      // Fall through to upstream fetch when a newly synced Adv.Cake logo is not mirrored yet
    }
  }

  const upstreamUrl = `${ADVCAKE_LOGOS_ORIGIN}${segments.join("/")}`;
  try {
    const upstream = await fetch(upstreamUrl, {
      headers: { "User-Agent": "PromoFactMediaProxy/1.0", Accept: "image/*,*/*;q=0.8" },
      signal: AbortSignal.timeout(5000),
      next: { revalidate: 86400 },
    });
    if (!upstream.ok) {
      return NextResponse.json({ error: "Logo not found" }, { status: 404 });
    }
    const upstreamType = (upstream.headers.get("content-type") || "").toLowerCase();
    if (upstreamType.includes("text/html")) {
      return NextResponse.json({ error: "Invalid upstream asset" }, { status: 502 });
    }
    const body = await upstream.arrayBuffer();
    return new NextResponse(body, { status: 200, headers: extraHeaders });
  } catch {
    return NextResponse.json({ error: "Upstream logo unavailable" }, { status: 504 });
  }
}
