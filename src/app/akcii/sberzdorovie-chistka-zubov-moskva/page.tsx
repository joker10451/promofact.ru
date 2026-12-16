import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { DENTAL_SITE_AFFILIATE, isDentalPlacementLive } from "@/lib/perfluenceDec16SitePlacements";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "СберЗдоровье: скидка на анализы при записи на чистку зубов в Москве",
  description: "Отдельная акция СберЗдоровья: скидка 1 000 ₽ на анализы после записи на профессиональную чистку зубов в Москве.",
  robots: { index: false, follow: false },
};

export default function SberZdorovieDentalOffer() {
  if (!isDentalPlacementLive()) notFound();
  return (
    <>
      <Header />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <p className="mb-3 text-sm text-ink/70">{DENTAL_SITE_AFFILIATE.ordText}</p>
        <h1 className="font-display text-2xl font-extrabold text-ink sm:text-4xl">
          Скидка 1 000 ₽ на анализы при записи на чистку зубов в Москве
        </h1>
        <div className="mt-6 grid items-start gap-6 sm:grid-cols-2">
          <Image
            src="https://s3sc.perfluence.net/screens/b/c/5/bc5febf1-5dd4-440e-8540-ef8eb3ef274b.jpg"
            width={1053}
            height={1248}
            alt="СберЗдоровье: скидка 1 000 ₽ на анализы при записи на профессиональную чистку зубов. 18+."
            unoptimized
            referrerPolicy="no-referrer"
            className="h-auto w-full rounded-xl"
          />
          <div className="space-y-4 text-ink/80">
            <h2 className="text-xl font-bold text-ink">Приятный подарок при записи на чистку зубов</h2>
            <p>Запишитесь на профессиональную чистку зубов и получите скидку 1 000 ₽ на любые анализы. Легко, удобно и с пользой для вашего здоровья!</p>
            <p>Промокод на анализы приходит в течение 48 часов после записи. Минимальной суммы заказа нет. Действует только в Москве.</p>
            <p className="text-sm font-bold text-ink">18+. Имеются противопоказания, необходима консультация специалиста.</p>
            <a href={DENTAL_SITE_AFFILIATE.link} rel="sponsored nofollow noopener noreferrer" target="_blank" className="inline-flex rounded-lg bg-ink px-5 py-3 font-semibold text-white">
              Перейти к записи в СберЗдоровье
            </a>
            <p className="text-sm">Поиск и запись к врачам на очный приём с помощью сервиса СберЗдоровье осуществляются посредством программного обеспечения ООО «ДокДок» (ОГРН 1167746446780). Подробнее на <a href="https://docdoc.ru/" className="underline">docdoc.ru</a>.</p>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
