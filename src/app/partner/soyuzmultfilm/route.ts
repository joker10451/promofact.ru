/**
 * Isolated SITE placement — Perfluence project 4835, approved post #17669109.
 * This campaign explicitly prohibits combining it with other projects.
 * A native HTML route deliberately does not render the app root layout,
 * third-party advertising, global coupon search, or related offers.
 */
export const dynamic = "force-dynamic";

const expiresAt = Date.parse("2027-01-11T00:00:00+03:00");
const href = "https://sberbank1.prfl.me/sites/487xge?erid=2Ranym651qv";
const canonical = "https://promofact.ru/partner/soyuzmultfilm";

export function GET() {
  const active = Date.now() < expiresAt;
  const title = active ? "Чем заняться на новогодних каникулах?" : "Акция завершена";
  const body = active ? `
    <div class="label">Новогоднее шоу · Москва · 0+</div>
    <h1>${title}</h1>
    <p>Новогодние каникулы — время впечатлений, семейных прогулок и праздника ✨</p>
    <p>Добавьте в планы новогоднее шоу «Тайна Вселенной „Союзмультфильм“». Чебурашка, Волк и Заяц, Карлсон и другие герои детства впервые встретятся на одной сцене, чтобы вместе разгадать Тайну и спасти Вселенную «Союзмультфильм».</p>
    <p>1 час 20 минут музыки, воздушной акробатики, балета и мультимедийных спецэффектов.</p>
    <p><strong>С 25 декабря по 10 января, Москва, Дворец Ирины Винер. 0+</strong></p>
    <div class="offer">
      <strong class="discount">−20%</strong>
      <p>Покупайте билеты со скидкой 20% по промокоду</p>
      <span class="code">MULT20</span>
      <p class="terms">Действует до 10 января 2027 г., 23:59 МСК.</p>
      <a class="action" href="${href}" rel="sponsored nofollow noopener">Выберите удобную дату заранее</a>
    </div>
    <p class="marker">Реклама. Рекламодатель ООО «СМФ Интертеймент», ИНН 9715471340 erid: 2Ranym651qv</p>`
  : `<h1>${title}</h1><p>Срок действия предложения на новогоднее шоу «Тайна Вселенной „Союзмультфильм“» истёк 10 января 2027 года.</p>`;

  const html = `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="${active ? "index,nofollow" : "noindex,nofollow"}">
  <link rel="canonical" href="${canonical}">
  <link rel="icon" href="/favicon.ico">
  <title>${title} — ПромоФакт</title>
  <style>
    *{box-sizing:border-box}
    body{margin:0;background:#f2f4fa;color:#0b102b;font:16px/1.6 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
    header{max-width:1060px;margin:auto;padding:20px 24px;font-weight:800;font-size:23px}
    header span{background:#ffd02f;padding:.25em .42em;border-radius:6px}
    main{max-width:1060px;margin:0 auto 32px;padding:24px;display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);align-items:start;gap:32px;background:#fff;border:1px solid #d9deec;border-radius:20px}
    main.expired{display:block;max-width:760px}
    h1{font-size:clamp(28px,4vw,48px);line-height:1.13;letter-spacing:-.03em;margin:10px 0 20px}
    p{margin:0 0 16px}
    .label{font-weight:700;color:#374366}
    .offer{border:1px solid #d9deec;border-radius:14px;padding:20px;background:#f2f4fa}
    .offer p{margin:6px 0 10px}
    .discount{font-size:36px;color:#0b102b}
    .code{display:inline-block;font-size:25px;font-weight:800;letter-spacing:.04em;background:white;border:2px dashed #8390a9;border-radius:8px;padding:6px 16px;user-select:all}
    .terms{font-size:14px;color:#374366}
    .action{display:block;text-align:center;background:#ffd02f;color:#0b102b;font-weight:800;padding:12px 16px;border-radius:10px;text-decoration:none}
    .action:hover{text-decoration:underline}
    .action:focus-visible{outline:3px solid #0b102b;outline-offset:3px}
    .marker{font-size:13px;color:#374366;margin:14px 0 0;overflow-wrap:anywhere}
    .poster{width:100%;height:auto;border-radius:12px;display:block}
    @media(max-width:700px){header{padding:16px}main{display:flex;flex-direction:column;margin:0 12px 24px;padding:18px;gap:24px}main>div{width:100%}}
  </style>
</head>
<body>
  <header><span>ПромоФакт</span></header>
  <main class="${active ? "active" : "expired"}">
    <div>${body}</div>
    ${active ? '<img class="poster" src="/partner/soyuzmultfilm/approved-mult20.png" width="1813" height="2551" alt="Афиша шоу «Тайна Вселенной Союзмультфильм»: скидка 20% по промокоду MULT20, с 25 декабря по 10 января, Дворец Ирины Винер.">' : ""}
  </main>
</body>
</html>`;
  return new Response(html, {
    status: active ? 200 : 410,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, max-age=0, must-revalidate",
      "CDN-Cache-Control": "no-store",
      "Cloudflare-CDN-Cache-Control": "no-store",
      "X-Robots-Tag": active ? "index, nofollow" : "noindex, nofollow",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    },
  });
}
