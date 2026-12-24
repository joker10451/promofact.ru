const STEPS = [
  {
    n: "1",
    title: "Скопируй код",
    text: "Нажми «Копировать» — промокод попадёт в буфер обмена.",
  },
  {
    n: "2",
    title: "Перейди в магазин",
    text: "Открой сайт магазина по нашей ссылке и собери корзину.",
  },
  {
    n: "3",
    title: "Вставь код при оплате",
    text: "Вставь код в поле «Промокод» и проверь итоговую сумму до оплаты.",
  },
];

const SBER_MEDICAL_STEPS = [
  { n: "1", title: "Выбери медицинскую услугу", text: "Уточни, нужен ли промокод на анализы или онлайн-консультацию. У этих услуг разные предложения." },
  { n: "2", title: "Открой соответствующее предложение", text: "Скопируй код из карточки и перейди по её партнёрской ссылке в СберЗдоровье." },
  { n: "3", title: "Проверь применение кода", text: "Введи промокод при оформлении, если сервис предоставляет такое поле. Проверь применимость, стоимость и условия до подтверждения." },
];

const MAGNIT_STEPS = [
  { n: "1", title: "Скопируй код", text: "Скопируй выбранный промокод из карточки вместе с условиями." },
  { n: "2", title: "Открой приложение «Магнит»", text: "Перейди по ссылке и выбери нужный раздел: «Экспресс» или «Гипермаркет»." },
  { n: "3", title: "Проверь сумму заказа", text: "Собери корзину, введи код и убедись, что скидка отобразилась до оплаты." },
];

const AVITO_STEPS = [
  {
    n: "1",
    title: "Открой предложение",
    text: "Перейди по ссылке на нужную акцию Авито Путешествий: жильё или отель.",
  },
  {
    n: "2",
    title: "Проверь условия в Авито",
    text: "Войди в аккаунт. Если сервис выдаёт персональный код или требует активацию скидки, выполни эти условия.",
  },
  {
    n: "3",
    title: "Проверь цену до оплаты",
    text: "Сравни окончательную стоимость, сборы и правила отмены. Бронируй только если выгода подтверждена.",
  },
];

const SUBSCRIPTION_STEPS = [
  {
    n: "1",
    title: "Выбери вариант подписки",
    text: "Проверь, на какой пробный период и по какой цене ты подходишь.",
  },
  {
    n: "2",
    title: "Открой Яндекс Плюс",
    text: "Перейди по партнёрской ссылке из карточки и войди в свой аккаунт.",
  },
  {
    n: "3",
    title: "Проверь условия",
    text: "Введи промокод, если потребуется. До подтверждения проверь оплату и автопродление.",
  },
];

const SOKOLOV_STEPS = [
  { n: "1", title: "Сохраните штрихкод", text: "Скачайте изображение или сделайте скриншот карточки." },
  { n: "2", title: "Посетите магазин SOKOLOV", text: "Покажите штрихкод кассиру в розничном магазине." },
  { n: "3", title: "Получите подарок", text: "Одна подвеска на человека по условиям акции; не более одного подарка в день при участии в других акциях организатора." },
];
export default function HowToApply({ variant = "code" }: { variant?: "code" | "avito-links" | "subscription" | "magnit-app" | "sber-medical" | "sokolov-offline" }) {
  const isAvito = variant === "avito-links";
  const isSubscription = variant === "subscription";
  const steps = variant === "sokolov-offline" ? SOKOLOV_STEPS : variant === "sber-medical" ? SBER_MEDICAL_STEPS : variant === "magnit-app" ? MAGNIT_STEPS : isAvito ? AVITO_STEPS : isSubscription ? SUBSCRIPTION_STEPS : STEPS;
  return (
    <section className="mt-10 max-w-5xl" aria-labelledby="how-apply">
      <h2 id="how-apply" className="font-display text-lg font-extrabold">
        {variant === "sokolov-offline" ? "Как получить подвеску SOKOLOV" : variant === "sber-medical" ? "Как использовать промокод СберЗдоровья" : variant === "magnit-app" ? "Как применить промокод в приложении «Магнит»" : isAvito ? "Как получить скидку в Авито Путешествиях" : isSubscription ? "Как подключить Яндекс Плюс по промокоду" : "Как применить код"}
      </h2>
      <ol className="mt-3 grid gap-x-8 gap-y-3 border-t border-line pt-4 sm:grid-cols-3">
        {steps.map((step) => (
          <li key={step.n} className="text-sm leading-snug text-ink/65">
            <span className="font-bold text-ink">{step.n}. {step.title}.</span> {step.text}
          </li>
        ))}
      </ol>
    </section>
  );
}
