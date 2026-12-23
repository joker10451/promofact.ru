import Image from "next/image";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { activeDzenItems, ORIGIN } from "@/lib/dzenCouponFeed";

export const dynamic = "force-dynamic";
const lookup = cache(async (slug: string) =>
  (await activeDzenItems()).find((i) => i.id === slug),
);
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const i = await lookup((await params).slug);
  return i
    ? {
        title: i.title,
        description: i.intro,
        alternates: { canonical: ORIGIN + i.path },
        openGraph: { images: [ORIGIN + i.coverPath] },
      }
    : {};
}
export default async function CouponSelection({ params }: Props) {
  const i = await lookup((await params).slug);
  if (!i) notFound();
  return (
    <main className="mx-auto max-w-3xl px-5 py-12">
      <article className="space-y-5">
        <a href={"/store/" + i.slug}>ПромоФакт · Промокоды магазина</a>
        <h1 className="text-3xl font-bold">{i.title}</h1>
        <Image
          unoptimized
          src={i.coverPath}
          width={i.coverWidth}
          height={i.coverHeight}
          alt={i.title}
        />
        <p>{i.siteLabel}</p>
        <p>{i.intro}</p>
        <ul className="space-y-4">
          {i.offers.map((o) => (
            <li key={o.code}>
              <strong>{o.code}</strong>: {o.details.join(" ")}
            </li>
          ))}
        </ul>
        <p>{i.note}</p>
        <p>
          <a href={i.siteLink} rel="sponsored nofollow">
            Перейти на сайт рекламодателя
          </a>
        </p>
      </article>
    </main>
  );
}
