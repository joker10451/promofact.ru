import StoreLogo from "@/components/StoreLogo";
import { getBrandMeta, getLocalBrandLogo } from "@/lib/brandLogos";

interface StoreLogoStaticProps {
  slug: string;
  name: string;
  logo?: string | null;
  site?: string;
  size?: number;
  className?: string;
  priority?: boolean;
}

/**
 * Серверная версия логотипа для плотных каталогов (напр. /promokody).
 * Локальные логотипы (/brands/, /media/ac/) и fallback-инициалы рендерятся
 * без клиентских островов в RSC; клиентский <StoreLogo> используется только для
 * внешних CDN-URL, где нужен runtime onError-fallback.
 */
export default function StoreLogoStatic({
  slug,
  name,
  logo,
  site,
  size = 36,
  className = "max-h-full max-w-full object-contain",
  priority = false,
}: StoreLogoStaticProps) {
  const brandMeta = getBrandMeta(slug, name, site);
  const localLogo = getLocalBrandLogo(slug);
  const initialUrl =
    slug === "podruzhka"
      ? "/brands/podruzhka-mark.svg"
      : localLogo ||
        (logo &&
        !logo.includes("favicon.yandex.net") &&
        !logo.includes("cdn.aliitems.com")
          ? logo
          : null) ||
        brandMeta.logoUrl;

  if (!initialUrl) {
    const letter = name.replace(/[^\p{L}\p{N}]/gu, "").charAt(0).toUpperCase() || "•";
    return (
      <span
        className="inline-flex shrink-0 items-center justify-center"
        style={{ width: size, height: size }}
      >
        <span
          className={`flex h-full w-full items-center justify-center rounded-lg bg-gradient-to-br ${brandMeta.bgGradient} ${brandMeta.textColor} font-display text-base font-black shadow-2xs select-none`}
          title={name}
          aria-label={name}
          role="img"
        >
          <span
            aria-hidden="true"
            data-initial={letter}
            className="before:content-[attr(data-initial)]"
          />
        </span>
      </span>
    );
  }

  if (initialUrl.startsWith("/")) {
    return (
      <span
        className="relative inline-flex shrink-0 items-center justify-center"
        style={{ width: size, height: size }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={initialUrl}
          alt={name}
          width={size}
          height={size}
          loading={priority ? "eager" : "lazy"}
          className={`h-full w-full object-contain ${className}`}
        />
      </span>
    );
  }

  return (
    <StoreLogo
      slug={slug}
      name={name}
      logo={logo}
      site={site}
      size={size}
      className={className}
      priority={priority}
    />
  );
}
