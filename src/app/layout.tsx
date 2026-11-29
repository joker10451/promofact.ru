import type { Metadata, Viewport } from "next";
import { Golos_Text, Unbounded } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import YandexMetrika from "@/components/YandexMetrika";
import YandexAds from "@/components/YandexAds";
import ChatHelper from "@/components/ChatHelper";
import TelegramFloatingPill from "@/components/TelegramFloatingPill";
import PwaInstallBanner from "@/components/PwaInstallBanner";
import TelegramWebAppInit from "@/components/TelegramWebAppInit";
import CookieBanner from "@/components/CookieBanner";
import ScrollProgress from "@/components/ScrollProgress";
import MobileBottomNav from "@/components/MobileBottomNav";
import GlobalSearchModal from "@/components/GlobalSearchModal";
import { SITE_NAME, SITE_TAGLINE, SITE_URL } from "@/lib/site";

// Шрифты раздаём со своего домена через next/font. Раньше они шли <link> с
// Google Fonts и display=swap: сначала текст рисовался системным шрифтом,
// затем подменялся более широким Unbounded, заголовки переносились на лишнюю
// строку, и страница прыгала (CLS до 0.38). next/font подбирает запасной шрифт
// с теми же метриками, так что подмена почти не сдвигает вёрстку.
const unbounded = Unbounded({
  subsets: ["cyrillic", "latin"],
  weight: "variable",
  display: "swap",
  variable: "--font-unbounded-src",
});
const golos = Golos_Text({
  subsets: ["cyrillic", "latin"],
  weight: "variable",
  display: "swap",
  variable: "--font-golos-src",
});

export const viewport: Viewport = {
  themeColor: "#FFE600",
  colorScheme: "light",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_TAGLINE} — ${SITE_NAME}`,
    template: `%s — ${SITE_NAME}`,
  },
  description:
    "Промокоды и акции магазинов: доставка продуктов и еды, подписки, покупки и путешествия. Сравните условия, сроки действия и скидки на ПромоФакте. GB",
  alternates: { canonical: SITE_URL },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [
      { url: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  verification: {
    yandex: process.env.YANDEX_VERIFICATION || undefined,
    google: process.env.GOOGLE_VERIFICATION || undefined,
    other: {
      "mitgo-verification": ["65f662ae-8b60-472f-bb3c-d5c04488f5ce"],
    },
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large" },
  },
  openGraph: {
    type: "website",
    locale: "ru_RU",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: `${SITE_TAGLINE} — ${SITE_NAME}`,
    description:
      "Промокоды и акции магазинов: доставка продуктов и еды, подписки, покупки и путешествия. Смотрите условия и сроки действия.",
    images: [
      {
        url: `${SITE_URL}/og-image.png`,
        width: 1200,
        height: 630,
        alt: `${SITE_NAME} — ${SITE_TAGLINE}`,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_TAGLINE} — ${SITE_NAME}`,
    description:
      "Промокоды и акции магазинов: доставка продуктов и еды, подписки, покупки и путешествия. Смотрите условия и сроки действия.",
    images: [`${SITE_URL}/og-image.png`],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ru"
      className={`${unbounded.variable} ${golos.variable} h-full antialiased font-sans`}
      suppressHydrationWarning
    >
      <head>
        <link rel="preconnect" href="https://mc.yandex.ru" />
        <link rel="dns-prefetch" href="https://mc.yandex.ru" />
        <link rel="preconnect" href="https://widget.perfluence.net" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://widget.perfluence.net" />
        <link rel="preconnect" href="https://promofact.perfluence.net" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://promofact.perfluence.net" />
        <script
          dangerouslySetInnerHTML={{
            __html: "document.documentElement.classList.add('js');",
          }}
        />
        <meta
          name="perfluence-verification"
          content={process.env.PERFLUENCE_VERIFICATION || "9be70c96a175"}
        />
        <meta
          name="msvalidate.01"
          content={process.env.BING_VERIFICATION || "09EEE6E2B1C92C9DC90FAA19E59A7574"}
        />
        <meta
          name="mitgo-verification"
          content="65f662ae-8b60-472f-bb3c-d5c04488f5ce"
        />
        <meta
          name="yandex-verification"
          content="8d1qy6ygiotilnuj"
        />
        <meta
          name="yandex-distribution-verification"
          content="8d1qy6ygiotilnuj"
        />
        {/* Очередь колбэков РСЯ объявляем сразу — это просто массив.
            Сам context.js грузит <YandexAds /> и только после согласия. */}
        <script dangerouslySetInnerHTML={{ __html: "window.yaContextCb=window.yaContextCb||[]" }} />
      </head>
      <body className="min-h-full flex flex-col bg-paper text-ink font-sans pb-14 md:pb-0">
        {/* Yandex Distribution verification token. Only valid in <body>: a <div> in <head>
            is moved by the parser and breaks hydration of the whole page. */}
        <div style={{ display: "none" }} aria-hidden="true">8d1qy6ygiotilnuj</div>
        <Script
          src="https://telegram.org/js/telegram-web-app.js"
          strategy="lazyOnload"
        />
        <ScrollProgress />
        <TelegramWebAppInit />
        <YandexMetrika />
        <YandexAds />
        <ChatHelper />
        <TelegramFloatingPill />
        {children}
        <CookieBanner />
        <PwaInstallBanner />
        <MobileBottomNav />
        <GlobalSearchModal />
      </body>
    </html>
  );
}
