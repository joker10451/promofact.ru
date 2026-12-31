import type { NextConfig } from "next";
import { LOGO_PROXIES } from "./src/lib/logoProxy";
import { LEGACY_STORE_REDIRECTS } from "./src/lib/legacyRedirects";

/**
 * Основное зеркало — апекс без www: именно он указан в canonical и в sitemap.
 * До этого www.promofact.ru отвечал 200 и отдавал тот же контент, то есть для
 * поисковиков существовали два самостоятельных сайта с полностью совпадающими
 * страницами. Это делит накопленный вес между зеркалами и создаёт дубли.
 *
 * Редирект постоянный (308): временный 307 не передал бы вес апексу.
 */
const WWW_HOST = "www.promofact.ru";
const CANONICAL_ORIGIN = "https://promofact.ru";

const SHORT_LINKS: Record<string, string> = {
  dodo: "/store/dodo-pizza",
  sber: "/store/sberprime",
  city: "/store/citydrive",
  beth: "/store/bethowen",
  // Адреса для новой серии роликов. Их набирают вручную с экрана, поэтому
  // держим их короткими и без дефисов.
  lavka: "/store/yandeks-lavka",
  perekrestok: "/store/perekrestok-dostavka",
  vkusvill: "/store/vkusvill-dostavka",
  tutu: "/store/tutu",
  travel: "/store/yandeks-puteshestviya",
  afisha: "/store/yandeks-afisha",
  flowers: "/store/yandeks-tsvety",
  ivroshe: "/store/iv-roshe",
  letual: "/store/letual",
  randewoo: "/store/randewoo",
  mkosmetik: "/store/m-kosmetik",
  librederm: "/store/librederm",
  netprint: "/store/netprint",
  farfor: "/store/farfor",
  ryba: "/store/vazhnaya-ryba",
  kinopoisk: "/store/kinopoisk",
  start: "/store/start-ru",
  cozy: "/store/cozy-home",
  premier: "/store/premier",
  practicum: "/store/yandex-practicum",
  magnit: "/store/magnit-dostavka",
};

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    agentUpgrade: "security",
  },
  // Логотипы партнёрских сетей через свой домен — см. src/lib/logoProxy.ts.
  // /media/ac/ обслуживается App Router route handler (src/app/media/ac/[...path]/route.ts),
  // т.к. nginx на static.advcake.ru отклоняет HTTP Host: promofact.ru при rewrite.
  async rewrites() {
    return LOGO_PROXIES.filter(({ prefix }) => prefix !== "/media/ac/").map(({ prefix, origin }) => ({
      source: `${prefix}:path*`,
      destination: `${origin}:path*`,
    }));
  },
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: WWW_HOST }],
        destination: `${CANONICAL_ORIGIN}/:path*`,
        permanent: true,
      },
      // Короткие адреса для роликов (Дзен, YouTube Shorts): ссылки в описаниях
      // там часто не кликаются, адрес набирают вручную с экрана. Постоянный
      // 308-редирект консолидирует поисковый вес (включая /dodo -> /store/dodo-pizza)
      // на канонические страницы магазинов.
      ...Object.entries(SHORT_LINKS).map(([from, to]) => ({
        source: `/${from}`,
        destination: to,
        permanent: true,
      })),
      {
        source: "/actions/:slug",
        destination: "/akcii/:slug",
        permanent: true,
      },
      // Indexed legacy /promokody/:slug URLs must redirect even when the
      // dynamic route's build-time generateStaticParams omitted that store.
      // A Next config redirect runs before route matching and avoids 404s.
      {
        source: "/promokody/:slug((?!segodnya$)[^/]+)", // segodnya is a real page, not a store slug
        destination: "/store/:slug",
        permanent: true,
      },
      // Старые адреса магазинов из отчёта Search Console.
      {
        source: "/store/admitad-185231-maksavit",
        destination: "/store/maksavit-ru",
        permanent: true,
      },
      {
        source: "/store/admitad-34245-netology",
        destination: "/store/netology",
        permanent: true,
      },
      // Статья держалась на одном промокоде, который Пятёрочка сняла, а
      // аккаунт сайта в этом проекте не одобрен — рекламировать нечего.
      // Постоянный редирект сохраняет вес адреса в поиске.
      // Страница магазина исчезает, когда у него не остаётся купонов, и Google
      // видит 404. Эти две приносили клики из поиска — ведём на ближайшую живую.
      {
        source: "/store/m-kosmetik-novoe-prilozhenie/:path*",
        destination: "/store/m-kosmetik",
        permanent: true,
      },
      {
        source: "/store/sunlight/:path*",
        destination: "/store/sunlight-ru",
        permanent: true,
      },
      {
        source: "/store/sunlight",
        destination: "/store/sunlight-ru",
        permanent: true,
      },
      {
        source: "/store/podrygka/:path*",
        destination: "/store/podruzhka",
        permanent: true,
      },
      {
        source: "/store/podrygka",
        destination: "/store/podruzhka",
        permanent: true,
      },
      {
        source: "/store/yandeks-plyus/:path*",
        destination: "/store/yandex-plus",
        permanent: true,
      },
      {
        source: "/store/yandeks-plyus",
        destination: "/store/yandex-plus",
        permanent: true,
      },
      {
        source: "/store/geltek-ai/:path*",
        destination: "/store/geltek",
        permanent: true,
      },
      {
        source: "/store/geltek-ai",
        destination: "/store/geltek",
        permanent: true,
      },
      {
        source: "/store/sberanalizy/:path*",
        destination: "/store/sberzdorovie",
        permanent: true,
      },
      {
        source: "/store/sberanalizy",
        destination: "/store/sberzdorovie",
        permanent: true,
      },
      {
        source: "/store/sber-analizy/:path*",
        destination: "/store/sberzdorovie",
        permanent: true,
      },
      {
        source: "/store/sber-analizy",
        destination: "/store/sberzdorovie",
        permanent: true,
      },
      {
        source: "/store/sberzdorovie-analizy/:path*",
        destination: "/store/sberzdorovie",
        permanent: true,
      },
      {
        source: "/store/sberzdorovie-analizy",
        destination: "/store/sberzdorovie",
        permanent: true,
      },
      {
        source: "/store/geltek-diagnostika-kozhi/:path*",
        destination: "/store/geltek",
        permanent: true,
      },
      {
        source: "/store/geltek-diagnostika-kozhi",
        destination: "/store/geltek",
        permanent: true,
      },
      {
        source: "/store/carely-na-ozon/:path*",
        destination: "/store/carely",
        permanent: true,
      },
      {
        source: "/store/carely-na-ozon",
        destination: "/store/carely",
        permanent: true,
      },
      {
        source: "/store/poizon-devu/:path*",
        destination: "/store/poizon",
        permanent: true,
      },
      {
        source: "/store/poizon-devu",
        destination: "/store/poizon",
        permanent: true,
      },
      {
        source: "/store/yandeks-eda-gipermarkety/:path*",
        destination: "/store/yandex-eda-gipermarkety",
        permanent: true,
      },
      {
        source: "/store/yandeks-eda-gipermarkety",
        destination: "/store/yandex-eda-gipermarkety",
        permanent: true,
      },
      {
        source: "/store/yandex-eda-magaziny/:path*",
        destination: "/store/yandex-eda-gipermarkety",
        permanent: true,
      },
      {
        source: "/store/yandex-eda-magaziny",
        destination: "/store/yandex-eda-gipermarkety",
        permanent: true,
      },
      {
        source: "/store/delimobil-karshering/:path*",
        destination: "/store/delimobil",
        permanent: true,
      },
      {
        source: "/store/delimobil-karshering",
        destination: "/store/delimobil",
        permanent: true,
      },
      {
        source: "/store/delimobil-ru/:path*",
        destination: "/store/delimobil",
        permanent: true,
      },
      {
        source: "/store/delimobil-ru",
        destination: "/store/delimobil",
        permanent: true,
      },
      {
        source: "/store/avito-travel/:path*",
        destination: "/store/avito-puteshestviya",
        permanent: true,
      },
      {
        source: "/store/avito-travel",
        destination: "/store/avito-puteshestviya",
        permanent: true,
      },
      {
        source: "/store/avito-puteshestviya-arenda/:path*",
        destination: "/store/avito-puteshestviya",
        permanent: true,
      },
      {
        source: "/store/avito-puteshestviya-arenda",
        destination: "/store/avito-puteshestviya",
        permanent: true,
      },
      {
        source: "/store/vinlab/:path*",
        destination: "/store/winlab",
        permanent: true,
      },
      {
        source: "/store/vinlab",
        destination: "/store/winlab",
        permanent: true,
      },
      {
        source: "/store/winelab/:path*",
        destination: "/store/winlab",
        permanent: true,
      },
      {
        source: "/store/winelab",
        destination: "/store/winlab",
        permanent: true,
      },
      {
        source: "/store/rutube-ru/:path*",
        destination: "/store/rutube",
        permanent: true,
      },
      {
        source: "/store/rutube-ru",
        destination: "/store/rutube",
        permanent: true,
      },
      {
        source: "/store/tinkoff-travel/:path*",
        destination: "/store/t-puteshestviya-oteli",
        permanent: true,
      },
      {
        source: "/store/tinkoff-travel",
        destination: "/store/t-puteshestviya-oteli",
        permanent: true,
      },
      {
        source: "/store/t-bank-travel/:path*",
        destination: "/store/t-puteshestviya-oteli",
        permanent: true,
      },
      {
        source: "/store/t-bank-travel",
        destination: "/store/t-puteshestviya-oteli",
        permanent: true,
      },
      {
        source: "/store/t-puteshestviya/:path*",
        destination: "/store/t-puteshestviya-oteli",
        permanent: true,
      },
      {
        source: "/store/t-puteshestviya",
        destination: "/store/t-puteshestviya-oteli",
        permanent: true,
      },
      {
        source: "/store/tinkoff-puteshestviya/:path*",
        destination: "/store/t-puteshestviya-oteli",
        permanent: true,
      },
      {
        source: "/store/tinkoff-puteshestviya",
        destination: "/store/t-puteshestviya-oteli",
        permanent: true,
      },
      {
        source: "/store/sberhealth/:path*",
        destination: "/store/sberzdorovie",
        permanent: true,
      },
      {
        source: "/store/sberhealth",
        destination: "/store/sberzdorovie",
        permanent: true,
      },
      {
        source: "/store/sber-zdorovie/:path*",
        destination: "/store/sberzdorovie",
        permanent: true,
      },
      {
        source: "/store/sber-zdorovie",
        destination: "/store/sberzdorovie",
        permanent: true,
      },
      {
        source: "/store/sberzdorovye/:path*",
        destination: "/store/sberzdorovie",
        permanent: true,
      },
      {
        source: "/store/sberzdorovye",
        destination: "/store/sberzdorovie",
        permanent: true,
      },
      {
        source: "/store/ostrovok-ru/:path*",
        destination: "/store/ostrovok",
        permanent: true,
      },
      {
        source: "/store/ostrovok-ru",
        destination: "/store/ostrovok",
        permanent: true,
      },
      {
        source: "/sovety/pyaterochka-dostavka-55",
        destination: "/store/pyaterochka",
        permanent: true,
      },
      // Исторические категории (P2.4 Wave 1A: Safe Index Hygiene)
      // Робот Яндекса помнит старые слаги категорий до внедрения таксономии.
      {
        source: "/category/krasota-i-kosmetika",
        destination: "/category/kosmetika-i-parfyumeriya",
        permanent: true,
      },
      {
        source: "/category/krasota-i-uhod",
        destination: "/category/kosmetika-i-parfyumeriya",
        permanent: true,
      },
      {
        source: "/category/kino-i-teatr",
        destination: "/category/onlayn-kinoteatry",
        permanent: true,
      },
      {
        source: "/category/yuvelirnye-izdeliya",
        destination: "/category/ukrasheniya",
        permanent: true,
      },
      {
        source: "/category/marketplejsy",
        destination: "/category/marketpleysy",
        permanent: true,
      },
      {
        source: "/category/knigi",
        destination: "/category/onlayn-obrazovanie",
        permanent: true,
      },
      {
        source: "/category/knigi-i-obuchenie",
        destination: "/category/onlayn-obrazovanie",
        permanent: true,
      },
      {
        source: "/category/produkty-i-dostavka",
        destination: "/category/dostavka-produktov",
        permanent: true,
      },
      {
        source: "/category/eda-i-dostavka",
        destination: "/category/dostavka-produktov",
        permanent: true,
      },
      {
        source: "/category/elektronika",
        destination: "/category/elektronika-i-tehnika",
        permanent: true,
      },
      {
        source: "/category/zdorove-i-krasota",
        destination: "/category/kosmetika-i-parfyumeriya",
        permanent: true,
      },
      {
        source: "/category/avtotovary",
        destination: "/category/raznoe",
        permanent: true,
      },
      // Wave 2: Legacy store intent redirects — для устаревших магазинов сразу ведем
      // на конечную каноническую категорию в 1 hop (без цепочки /store/ostin/first-order -> /store/ostin -> /category/...).
      ...Object.entries(LEGACY_STORE_REDIRECTS).flatMap(([slug, destination]) => [
        {
          source: `/store/${slug}/first-order`,
          destination,
          permanent: true,
        },
        {
          source: `/store/${slug}/repeat-order`,
          destination,
          permanent: true,
        },
      ]),
      // Wave 2: Intent filter redirects — клиентский фильтр заменил серверные страницы.
      // Используем :slug (не :path*) чтобы не перехватывать /store/alias/first-order
      // раньше alias-редиректов выше.
      {
        source: "/store/:slug/first-order",
        destination: "/store/:slug",
        permanent: true,
      },
      {
        source: "/store/:slug/repeat-order",
        destination: "/store/:slug",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      // 1. Проксированные логотипы сетей и бренды — кэшируем на Cloudflare на 30 дней (immutable)
      {
        source: "/media/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=2592000, s-maxage=2592000, stale-while-revalidate=86400, immutable",
          },
          {
            key: "CDN-Cache-Control",
            value: "public, s-maxage=2592000, stale-while-revalidate=86400",
          },
          {
            key: "Cloudflare-CDN-Cache-Control",
            value: "public, s-maxage=2592000, stale-while-revalidate=86400",
          },
        ],
      },
      {
        source: "/brands/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=2592000, s-maxage=2592000, stale-while-revalidate=86400, immutable",
          },
          {
            key: "CDN-Cache-Control",
            value: "public, s-maxage=2592000, stale-while-revalidate=86400",
          },
          {
            key: "Cloudflare-CDN-Cache-Control",
            value: "public, s-maxage=2592000, stale-while-revalidate=86400",
          },
        ],
      },
      // 2. Статические файлы Next.js (js/css/шрифты) — кэшируем на 1 год
      {
        source: "/_next/static/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, s-maxage=31536000, immutable",
          },
        ],
      },
      // 3. API и админка — строго dynamic, без кэширования (кроме публичного /api/catalog)
      {
        source: "/api/catalog",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=60, s-maxage=300, stale-while-revalidate=600",
          },
          {
            key: "CDN-Cache-Control",
            value: "public, s-maxage=300, stale-while-revalidate=600",
          },
          {
            key: "Cloudflare-CDN-Cache-Control",
            value: "public, s-maxage=300, stale-while-revalidate=600",
          },
        ],
      },
      {
        source: "/api/((?!catalog$).*)",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, no-cache, must-revalidate",
          },
        ],
      },
      {
        source: "/admin/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, no-cache, must-revalidate",
          },
        ],
      },
      // 3.5. HTML-страницы не кэшируем в nginx proxy_cache поверх Next.js ISR:
      // иначе после деплоя nginx продолжает отдавать старый HTML со ссылками на
      // удалённые чанки /_next/static/chunks/* (ChunkLoadError).
      {
        source: "/((?!_next/|media/|brands/|api/|admin/|favicon|icon|apple-icon|manifest\\.webmanifest).*)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=0, s-maxage=0, must-revalidate",
          },
        ],
      },
      // Одобренная отдельная рекламная страница имеет точный срок действия.
      // Общий HTML Cache-Control выше перезаписывает заголовок Route Handler.
      {
        source: "/partner/soyuzmultfilm",
        headers: [
          { key: "Cache-Control", value: "no-store, max-age=0, must-revalidate" },
          { key: "CDN-Cache-Control", value: "no-store" },
          { key: "Cloudflare-CDN-Cache-Control", value: "no-store" },
        ],
      },
      {
        source: "/partner/soyuzmultfilm/approved-mult20.png",
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
      // 4. Базовые security-заголовки для всех маршрутов
      {
        source: "/:path*",
        headers: [
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "SAMEORIGIN",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
      // HTML намеренно без CDN-Cache-Control: сутки на CDN Vercel перекрывали
      // ISR (revalidate 600–1800), и страницы с кодами жили до следующего деплоя.
    ];
  },
};

export default nextConfig;
