import { permanentRedirect } from "next/navigation";

/**
 * Легаси-адреса /promokody/<магазин> уводят на /store/<магазин>.
 *
 * Раньше здесь стоял generateStaticParams по всем магазинам: сборка создавала
 * 327 одинаковых HTML-заглушек, каждая с title, description и canonical
 * главной страницы. Для поисковика это 327 дублей под разными адресами.
 *
 * Сами редиректы живут в next.config.ts (/promokody/:slug -> /store/:slug) и
 * срабатывают до маршрутизации, поэтому статические параметры не нужны:
 * любой slug получает 308 на свой магазин, а /store отвечает 404, если
 * магазина нет.
 */
export const dynamic = "force-dynamic";
export const dynamicParams = true;
export const revalidate = false;

export default async function PromokodyArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  permanentRedirect(`/store/${slug}`);
}
