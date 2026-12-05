import {
  categoryForStore,
  getCategoryDef,
  canonicalCategorySlug,
} from "@/lib/categoryTaxonomy";
/**
 * Модуль нормализации магазинов и категоризации
 * Превращает сырые технические данные сетей (Admitad, Saleads, Perfluence)
 * в чистый, премиальный продуктовый каталог.
 */

interface NormalizedStoreMeta {
  name: string;
  category: string;
  categorySlug: string;
}

const STORE_OVERRIDES: Record<string, NormalizedStoreMeta> = {
  "megamarket": {
    name: "Мегамаркет",
    category: "Маркетплейсы",
    categorySlug: "marketpleysy",
  },
  "tutu": {
    name: "Туту",
    category: "Путешествия и туризм",
    categorySlug: "puteshestviya-i-turizm",
  },
  "detskie-platezhnye-aksessuary-ot-sbera": {
    name: "Детские платёжные аксессуары от Сбера",
    category: "Банки и финансы",
    categorySlug: "finansy",
  },
  "rosgosstrakh": {
    name: "Росгосстрах",
    category: "Банки и финансы",
    categorySlug: "finansy",
  },
  "vklad-v-sbere": {
    name: "Вклад в Сбере",
    category: "Банки и финансы",
    categorySlug: "finansy",
  },
  "debetovaya-sberkarta": {
    name: "Дебетовая СберКарта",
    category: "Банки и финансы",
    categorySlug: "finansy",
  },
  "detskaya-sberkarta": {
    name: "Детская СберКарта",
    category: "Банки и финансы",
    categorySlug: "finansy",
  },
  "t-bank": {
    name: "Т-Банк",
    category: "Банки и финансы",
    categorySlug: "finansy",
  },
  "t-bank-junior": {
    name: "Т-Банк Джуниор",
    category: "Банки и финансы",
    categorySlug: "finansy",
  },
  "alfa-bank": {
    name: "Альфа-Банк",
    category: "Банки и финансы",
    categorySlug: "finansy",
  },
  "yandex-pay": {
    name: "Яндекс Пэй",
    category: "Банки и финансы",
    categorySlug: "finansy",
  },
  "zenit": {
    name: "Банк Зенит",
    category: "Банки и финансы",
    categorySlug: "finansy",
  },
  "yandeks-lavka": {
    name: "Яндекс Лавка",
    category: "Доставка продуктов",
    categorySlug: "dostavka-produktov",
  },
  "iv-roshe": {
    name: "Ив Роше",
    category: "Косметика и парфюмерия",
    categorySlug: "kosmetika-i-parfyumeriya",
  },
  "patch-and-go": {
    name: "Patch & Go",
    category: "Косметика и парфюмерия",
    categorySlug: "kosmetika-i-parfyumeriya",
  },
  "pro32-com": {
    name: "PRO32",
    category: "Сервисы и подписки",
    categorySlug: "servisy-i-podpiski",
  },
  "itab-ru": {
    name: "iTab",
    category: "Здоровье и витамины",
    categorySlug: "zdorove-i-vitaminy",
  },
  "polzaru": {
    name: "Польза.ru",
    category: "Аптека и здоровье",
    categorySlug: "zdorove-i-vitaminy",
  },
  "sinergiya-angliyskiy": {
    name: "Синергия Английский",
    category: "Онлайн-образование",
    categorySlug: "onlayn-obrazovanie",
  },
  "applicantally-ww": {
    name: "ApplicantAlly",
    category: "Сервисы и подписки",
    categorySlug: "servisy-i-podpiski",
  },
  "davines": {
    name: "Davines",
    category: "Косметика и парфюмерия",
    categorySlug: "kosmetika-i-parfyumeriya",
  },
  "indiwd": {
    name: "Indiwd",
    category: "Одежда и обувь",
    categorySlug: "odezhda-i-obuv",
  },
  "irnby": {
    name: "IRNBY",
    category: "Одежда и обувь",
    categorySlug: "odezhda-i-obuv",
  },
  "yamdiet": {
    name: "YamDiet",
    category: "Доставка продуктов",
    categorySlug: "dostavka-produktov",
  },
  "yandeks-prokat-ru": {
    name: "Яндекс Прокат",
    category: "Путешествия и туризм",
    categorySlug: "puteshestviya-i-turizm",
  },
  "aliexpress-ww": {
    name: "AliExpress",
    category: "Маркетплейсы",
    categorySlug: "marketpleysy",
  },
  "alibaba-ww": {
    name: "Alibaba",
    category: "Маркетплейсы",
    categorySlug: "marketpleysy",
  },
  "noon-ae-sa-eg-offline-codes": {
    name: "Noon",
    category: "Все для дома",
    categorySlug: "vse-dlya-doma",
  },
  "sitpack-ww": {
    name: "Sitpack",
    category: "Спорт и отдых",
    categorySlug: "sport-i-otdyh",
  },
  "openhagen-ww": {
    name: "OpenHagen",
    category: "Все для дома",
    categorySlug: "vse-dlya-doma",
  },
  "fmart-by-flowwow": {
    name: "FMART",
    category: "Цветы",
    categorySlug: "tsvety",
  },
  "yandeks-tsvety": {
    name: "Яндекс Цветы",
    category: "Цветы",
    categorySlug: "tsvety",
  },
  "sberdevaysy": {
    name: "СберДевайсы",
    category: "Электроника и техника",
    categorySlug: "elektronika-i-tehnika",
  },
  "yandex-eda": {
    name: "Яндекс Еда",
    category: "Доставка из ресторанов",
    categorySlug: "dostavka-iz-restoranov",
  },
  "yandex-knigi": {
    name: "Яндекс Книги",
    category: "Книги",
    categorySlug: "knigi",
  },
  "yandex-music": {
    name: "Яндекс Музыка",
    category: "Подписки и сервисы",
    categorySlug: "podpiski-i-servisy",
  },
  "otello": {
    name: "Отелло",
    category: "Путешествия и туризм",
    categorySlug: "puteshestviya-i-turizm",
  },
  "kinopoisk": {
    name: "Кинопоиск",
    category: "Онлайн-кинотеатры",
    categorySlug: "onlayn-kinoteatry",
  },
  "ivi": {
    name: "Иви",
    category: "Онлайн-кинотеатры",
    categorySlug: "onlayn-kinoteatry",
  },
  "pyaterochka": {
    name: "Пятёрочка",
    category: "Доставка продуктов",
    categorySlug: "dostavka-produktov",
  },
  "vazhnaya-ryba": {
    name: "Важная Рыба",
    category: "Доставка из ресторанов",
    categorySlug: "dostavka-iz-restoranov",
  },
  "fix-price": {
    name: "Fix Price",
    category: "Все для дома",
    categorySlug: "vse-dlya-doma",
  },
  "plati-po-miru": {
    name: "Плати по миру",
    category: "Банки и финансы",
    categorySlug: "finansy",
  },
  "otp-bank": {
    name: "ОТП Банк",
    category: "Банки и финансы",
    categorySlug: "finansy",
  },
  "fmart": {
    name: "FMART",
    category: "Цветы",
    categorySlug: "tsvety",
  },
  "yandex-practicum": {
    name: "Яндекс Практикум",
    category: "Онлайн-образование",
    categorySlug: "onlayn-obrazovanie",
  },
  "yandeks-puteshestviya": {
    name: "Яндекс Путешествия",
    category: "Путешествия и туризм",
    categorySlug: "puteshestviya-i-turizm",
  },
  "yandex-travel": {
    name: "Яндекс Путешествия",
    category: "Путешествия и туризм",
    categorySlug: "puteshestviya-i-turizm",
  },
  "sberprime": {
    name: "СберПрайм",
    category: "Сервисы и подписки",
    categorySlug: "servisy-i-podpiski",
  },
  // Магазины Perfluence, которые по названию не распознаются и падали
  // в «Разное»: у «Т-Мобайл», «Ситидрайв», «Бетховен» и Cozy Home нет ни
  // одного ключевого слова рубрикатора.
  "t-mobayl": {
    name: "Т-Мобайл",
    category: "Связь и интернет",
    categorySlug: "svyaz-i-internet",
  },
  "citydrive": {
    name: "Ситидрайв",
    category: "Сервисы и подписки",
    categorySlug: "servisy-i-podpiski",
  },
  "bethowen": {
    name: "Бетховен",
    category: "Всё для дома",
    categorySlug: "vse-dlya-doma",
  },
  "cozy-home": {
    name: "Cozy Home",
    category: "Всё для дома",
    categorySlug: "vse-dlya-doma",
  },
  "yandeks-afisha": {
    name: "Яндекс Афиша",
    category: "Развлечения и события",
    categorySlug: "razvlecheniya",
  },
  "kassir-ru": {
    name: "KASSIR.RU",
    category: "Развлечения и события",
    categorySlug: "razvlecheniya",
  },
  "kreditnaya-sberkarta": {
    name: "Кредитная СберКарта",
    category: "Банки и финансы",
    categorySlug: "finansy",
  },
  "agni": {
    name: "Agni",
    category: "Все для дома",
    categorySlug: "vse-dlya-doma",
  },
  // Clean brand names and categories for Adv.Cake & Admitad domain stores
  "befree-ru": { name: "Befree", category: "Одежда и обувь", categorySlug: "odezhda-i-obuv" },
  "ostin-com": { name: "O'STIN", category: "Одежда и обувь", categorySlug: "odezhda-i-obuv" },
  "z51-ru": { name: "Z51", category: "Всё для дома", categorySlug: "vse-dlya-doma" },
  "shoppinglive-ru": { name: "Shopping Live", category: "Маркетплейсы", categorySlug: "marketpleysy" },
  "lu-ru": { name: "LU", category: "Всё для дома", categorySlug: "vse-dlya-doma" },
  "priem-menu": { name: "Приём", category: "Доставка из ресторанов", categorySlug: "dostavka-iz-restoranov" },
  "more-on-ru": { name: "Мореон", category: "Спорт и отдых", categorySlug: "sport-i-otdyh" },
  "prostoeda-pro": { name: "ПростоЕда", category: "Доставка из ресторанов", categorySlug: "dostavka-iz-restoranov" },
  "iherb-group": { name: "iHerb Group", category: "Аптека и здоровье", categorySlug: "zdorove-i-vitaminy" },
  "afisha-ru": { name: "Афиша", category: "Развлечения и события", categorySlug: "razvlecheniya" },
  "nadpo-ru": { name: "НАДПО", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "kata-academy": { name: "Kata Academy", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "incanto-eu": { name: "INCANTO", category: "Одежда и обувь", categorySlug: "odezhda-i-obuv" },
  "skillfactory-ru": { name: "SkillFactory", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "contented-ru": { name: "Contented", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "donplafon-ru": { name: "DonPlafon", category: "Всё для дома", categorySlug: "vse-dlya-doma" },
  "letbefit-ru": { name: "BeFit", category: "Доставка из ресторанов", categorySlug: "dostavka-iz-restoranov" },
  "smg-kitchen-ru": { name: "Smeg", category: "Электроника и техника", categorySlug: "elektronika-i-tehnika" },
  "distant-college-ru": { name: "НСПК", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "alpinabook-ru": { name: "Альпина", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "bvdshop-ru": { name: "Bvdshop", category: "Детские товары", categorySlug: "detskie-tovary" },
  "intimshop-ru": { name: "IntimShop", category: "Разное", categorySlug: "raznoe" },
  "alter-ru": { name: "Alter", category: "Сервисы и подписки", categorySlug: "servisy-i-podpiski" },
  "litnet-com": { name: "Литнет", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "pentaschool-ru": { name: "Pentaschool", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "ippss-ru": { name: "ИППСС", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "ncpo-ru": { name: "НЦПО", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "sbermobayl-cpa-influence": { name: "СберМобайл", category: "Связь и интернет", categorySlug: "svyaz-i-internet" },
  "docdoc-ru": { name: "DocDoc (СберЗдоровье)", category: "Аптека и здоровье", categorySlug: "zdorove-i-vitaminy" },
  "academy-dpomipk-ru": { name: "МАСХ", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "happylook-ru": { name: "Счастливый взгляд", category: "Аптека и здоровье", categorySlug: "zdorove-i-vitaminy" },
  "fitomarket-ru": { name: "Фитомаркет", category: "Аптека и здоровье", categorySlug: "zdorove-i-vitaminy" },
  "tvoydom-ru": { name: "Твой Дом", category: "Всё для дома", categorySlug: "vse-dlya-doma" },
  "williams-oliver-ru": { name: "Williams Oliver", category: "Всё для дома", categorySlug: "vse-dlya-doma" },
  "lubimchik-ru": { name: "Любимчик", category: "Разное", categorySlug: "raznoe" },
  "ourgold-ru": { name: "НАШЕ ЗОЛОТО", category: "Украшения и часы", categorySlug: "ukrasheniya" },
  "karpov-courses": { name: "Karpov.Courses", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "maed-ru": { name: "MAED", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "anecole-com": { name: "Anecole", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "yasno-live": { name: "Ясно", category: "Сервисы и подписки", categorySlug: "servisy-i-podpiski" },
  "myalfaschool-ru": { name: "Онлайн-школа Альфа", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "bungly-ru": { name: "BUNGLY", category: "Одежда и обувь", categorySlug: "odezhda-i-obuv" },
  "pompa-ru": { name: "POMPA", category: "Одежда и обувь", categorySlug: "odezhda-i-obuv" },
  "genotek-ru": { name: "Genotek", category: "Аптека и здоровье", categorySlug: "zdorove-i-vitaminy" },
  "talentsy-ru": { name: "Talentsy", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "mircli-ru": { name: "MirCli", category: "Электроника и техника", categorySlug: "elektronika-i-tehnika" },
  "xpresent-ru": { name: "Xpresent", category: "Развлечения и события", categorySlug: "razvlecheniya" },
  "tvoe-live": { name: "TVOЁ", category: "Онлайн-кинотеатры", categorySlug: "onlayn-kinoteatry" },
  "shinsale-ru": { name: "ShinSale", category: "Разное", categorySlug: "raznoe" },
  "dogeat-ru": { name: "Старая ферма", category: "Разное", categorySlug: "raznoe" },
  "groupprice-ru": { name: "GroupPrice", category: "Одежда и обувь", categorySlug: "odezhda-i-obuv" },
  "gipfel-ru": { name: "GIPFEL", category: "Всё для дома", categorySlug: "vse-dlya-doma" },
  "euro-diski-ru": { name: "Euro-Diski", category: "Разное", categorySlug: "raznoe" },
  "bigam-ru": { name: "Бигам", category: "Всё для дома", categorySlug: "vse-dlya-doma" },
  "naos-ru": { name: "NAOS", category: "Косметика и парфюмерия", categorySlug: "kosmetika-i-parfyumeriya" },
  "school-xyz-com": { name: "Школа XYZ", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "emkashop-ru": { name: "Emka", category: "Одежда и обувь", categorySlug: "odezhda-i-obuv" },
  "braun-russia-ru": { name: "Braun", category: "Электроника и техника", categorySlug: "elektronika-i-tehnika" },
  "siberina-ru": { name: "SIBERINA", category: "Косметика и парфюмерия", categorySlug: "kosmetika-i-parfyumeriya" },
  "vseinstrumenti-ru": { name: "ВсеИнструменты", category: "Всё для дома", categorySlug: "vse-dlya-doma" },
  "divanboss-ru": { name: "Диван BOSS", category: "Всё для дома", categorySlug: "vse-dlya-doma" },
  "miin-ru": { name: "МИИН", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "aquanet-ru": { name: "Акванет", category: "Всё для дома", categorySlug: "vse-dlya-doma" },
  "reg-ru": { name: "РЕГ.РУ", category: "Сервисы и подписки", categorySlug: "servisy-i-podpiski" },
  "kolesa-darom-ru": { name: "Колёса Даром", category: "Разное", categorySlug: "raznoe" },
  "leomax-ru": { name: "LEOMAX", category: "Маркетплейсы", categorySlug: "marketpleysy" },
  "kids-skillbox-ru": { name: "Skillbox Kids", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "levelvan-ru": { name: "Level One", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "eduson-academy": { name: "Академия Эдюсон", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "videoforme-ru": { name: "Международная школа профессий", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "fashionfactoryschool-com": { name: "Fashion Factory School", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "tochkalubvi-ru": { name: "Точка Любви", category: "Разное", categorySlug: "raznoe" },
  "lex1-ru": { name: "LEX", category: "Электроника и техника", categorySlug: "elektronika-i-tehnika" },
  "bangbangeducation-ru": { name: "Bang Bang Education", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "finntrail-ru": { name: "FINNTRAIL", category: "Одежда и обувь", categorySlug: "odezhda-i-obuv" },
  "skillbox-ru": { name: "Skillbox", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "spo-skillbox-ru": { name: "Колледж Skillbox", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "health-genotek-ru": { name: "Genotek Здоровье", category: "Аптека и здоровье", categorySlug: "zdorove-i-vitaminy" },
  "viju-ru": { name: "Viju", category: "Онлайн-кинотеатры", categorySlug: "onlayn-kinoteatry" },
  "printio-ru": { name: "Printio", category: "Всё для дома", categorySlug: "vse-dlya-doma" },
  "kitchentrade-ru": { name: "KitchenAid", category: "Электроника и техника", categorySlug: "elektronika-i-tehnika" },
  "brunoyam-com": { name: "Бруноям", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "komus-ru": { name: "Комус", category: "Разное", categorySlug: "raznoe" },
  "godege-ru": { name: "Годограф", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "sf-education": { name: "SF Education", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "mann-ivanov-ferber-ru": { name: "МИФ", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "baon-ru": { name: "BAON", category: "Одежда и обувь", categorySlug: "odezhda-i-obuv" },
  "dip-center": { name: "ИДП", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "366-ru": { name: "Аптека 36,6", category: "Аптека и здоровье", categorySlug: "zdorove-i-vitaminy" },
  "gorzdrav-org": { name: "Горздрав", category: "Аптека и здоровье", categorySlug: "zdorove-i-vitaminy" },
  "apokdpo-ru": { name: "АПОК", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "ecodpo-ru": { name: "ЭКОДПО", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "orteka-ru": { name: "ОРТЕКА", category: "Аптека и здоровье", categorySlug: "zdorove-i-vitaminy" },
  "hexlet-io": { name: "Хекслет", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "autoteka-ru": { name: "Автотека", category: "Сервисы и подписки", categorySlug: "servisy-i-podpiski" },
  "sektaschool-ru": { name: "#SEKTA", category: "Спорт и отдых", categorySlug: "sport-i-otdyh" },
  "synergyacademy-ru": { name: "Академия «Синергия»", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "kontur-ru": { name: "Контур", category: "Сервисы и подписки", categorySlug: "servisy-i-podpiski" },
  "ege-hub-ru": { name: "ЕГЭХАБ", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "smitup-ru": { name: "SmitUp", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "dewalt-store": { name: "DeWALT", category: "Всё для дома", categorySlug: "vse-dlya-doma" },
  "nebojump-ru": { name: "НЕБО", category: "Развлечения и события", categorySlug: "razvlecheniya" },
  "moscow-mba": { name: "Moscow Business Academy", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "mnogomebeli-com": { name: "Много Мебели", category: "Всё для дома", categorySlug: "vse-dlya-doma" },
  "ogo1-ru": { name: "ОГО!", category: "Электроника и техника", categorySlug: "elektronika-i-tehnika" },
  "gb-ru": { name: "GeekBrains", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "profi-ru": { name: "Профи", category: "Сервисы и подписки", categorySlug: "servisy-i-podpiski" },
  "e-mba-ru": { name: "City Business School", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "budzdorov-ru": { name: "Будь здоров!", category: "Аптека и здоровье", categorySlug: "zdorove-i-vitaminy" },
  "edprodpo-com": { name: "Академия EDPRO", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "ecolespb-ru": { name: "Эколь", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "slurm-io": { name: "Слёрм", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "onona-ru": { name: "Он и Она", category: "Разное", categorySlug: "raznoe" },
  "logomachine-ru": { name: "Логомашина", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "ncrdo-ru": { name: "НЦРДО", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "appkk-ru": { name: "АППКК", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "pk-i-spo-ru": { name: "ОСЭК", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "corp-narhsi-ru": { name: "НАРХСИ", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "cdek-ru": { name: "СДЭК", category: "Сервисы и подписки", categorySlug: "servisy-i-podpiski" },
  "avidangler-ru": { name: "AvidAngler", category: "Спорт и отдых", categorySlug: "sport-i-otdyh" },
  "webium-ru": { name: "Вебиум", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "coddyschool-com": { name: "CODDY", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "eng-skillbox-ru": { name: "Skillbox English", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "nic-ru": { name: "RU-CENTER", category: "Сервисы и подписки", categorySlug: "servisy-i-podpiski" },
  "grohe-russia-shop": { name: "GROHE", category: "Всё для дома", categorySlug: "vse-dlya-doma" },
  "easycode-tech": { name: "EasyCode", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "snowqueen-ru": { name: "Снежная Королева", category: "Одежда и обувь", categorySlug: "odezhda-i-obuv" },
  "mycomcon-ru": { name: "iSay", category: "Сервисы и подписки", categorySlug: "servisy-i-podpiski" },
  "pecom-ru": { name: "ПЭК", category: "Сервисы и подписки", categorySlug: "servisy-i-podpiski" },
  "sotkaonline-ru": { name: "Сотка", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "zarina-ru": { name: "ZARINA", category: "Одежда и обувь", categorySlug: "odezhda-i-obuv" },
  "niidpo-ru": { name: "НИИДПО", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "shop-wmfrussia-com": { name: "WMF", category: "Всё для дома", categorySlug: "vse-dlya-doma" },
  "blacktyres-ru": { name: "BlackTyres", category: "Разное", categorySlug: "raznoe" },
  "arnypraht-com": { name: "ARNY PRAHT", category: "Одежда и обувь", categorySlug: "odezhda-i-obuv" },
  "samson-pharma-ru": { name: "Самсон-Фарма", category: "Аптека и здоровье", categorySlug: "zdorove-i-vitaminy" },
  "stoletov-ru": { name: "Доктор Столетов", category: "Аптека и здоровье", categorySlug: "zdorove-i-vitaminy" },
  "superapteka-ru": { name: "Супераптека", category: "Аптека и здоровье", categorySlug: "zdorove-i-vitaminy" },
  "ozerki-ru": { name: "Аптека Озерки", category: "Аптека и здоровье", categorySlug: "zdorove-i-vitaminy" },
  "mvideo-ru": { name: "М.Видео", category: "Электроника и техника", categorySlug: "elektronika-i-tehnika" },
  "kotofoto-ru": { name: "Котофото", category: "Электроника и техника", categorySlug: "elektronika-i-tehnika" },
  "sela-ru": { name: "SELA", category: "Одежда и обувь", categorySlug: "odezhda-i-obuv" },
  "x5paket-ru": { name: "Пакет X5", category: "Сервисы и подписки", categorySlug: "servisy-i-podpiski" },
  "zerocoder-ru": { name: "Zerocoder", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
  "tvoe-ru": { name: "ТВОЕ", category: "Одежда и обувь", categorySlug: "odezhda-i-obuv" },
  "4kolesa-online": { name: "4 колеса", category: "Разное", categorySlug: "raznoe" },
  "synergetic-ru-influence": { name: "SYNERGETIC", category: "Всё для дома", categorySlug: "vse-dlya-doma" },
  "hwschool-online": { name: "Hello World", category: "Онлайн-образование", categorySlug: "onlayn-obrazovanie" },
};

/**
 * Определение категории по смысловым ключевым словам
 */
export function inferCategory(text: string): { name: string; slug: string } {
  const t = text.toLowerCase();

  // Порядок важен: специфичное раньше общего. «Красота и здоровье» должна
  // уйти в косметику, а не в аптеку (обе содержат «здоров»), поэтому красота
  // проверяется до аптеки.
  if (/косметик|парфюм|крем|уход|волос|макияж|красот|космет|beauty|skin|care|davines|patch/i.test(t)) {
    return { name: "Косметика и парфюмерия", slug: "kosmetika-i-parfyumeriya" };
  }
  if (/аптек|витамин|\bбад\b|здоров|таблетк|лекарств|аптеч|farm|pharm|zdorov/i.test(t)) {
    return { name: "Аптека и здоровье", slug: "zdorove-i-vitaminy" };
  }
  if (/урок|курс|английск|образован|обучен|школ|репетитор|вебинар|тренинг|study|english|course|synergy/i.test(t)) {
    return { name: "Онлайн-образование", slug: "onlayn-obrazovanie" };
  }
  if (/ресторан|ролл|пицц|суши|бургер|блюд|вкусн|доставка\s+еды|food/i.test(t)) {
    return { name: "Доставка из ресторанов", slug: "dostavka-iz-restoranov" };
  }
  if (/продукт|супермаркет|пятёрочк|перекрест|магнит|\bлент|диет|бакалея|grocery|diet/i.test(t)) {
    return { name: "Доставка продуктов", slug: "dostavka-produktov" };
  }
  if (/дет(ск|и)|игрушк|малыш|коляск|памперс|подгузник|baby|kids/i.test(t)) {
    return { name: "Детские товары", slug: "detskie-tovary" };
  }
  if (/одежд|обув|вещ|мод(а|н)|плать|кроссовк|бель[её]|аксессуар|fashion|wear|clothes|shoes|irnby/i.test(t)) {
    return { name: "Одежда и обувь", slug: "odezhda-i-obuv" };
  }
  if (/книг|литератур|учебник|book/i.test(t)) {
    return { name: "Книги", slug: "knigi" };
  }
  if (/электрон|техник|гаджет|смартфон|ноутбук|телефон|компьютер|бытов|electronics|tech|gadget/i.test(t)) {
    return { name: "Электроника и техника", slug: "elektronika-i-tehnika" };
  }
  if (/авто(мобил|товар|запчаст|\b)|шин[аы]|запчаст|моторное|auto|\bcar\b/i.test(t)) {
    return { name: "Автотовары", slug: "avtotovary" };
  }
  if (/отел|гостиниц|билет|\bтур(изм|ы|\b)|поездк|путешеств|прокат|аренд|авиа|travel|hotel|otello/i.test(t)) {
    return { name: "Путешествия и туризм", slug: "puteshestviya-i-turizm" };
  }
  if (/фильм|сериал|кино|кинопоиск|cinema|movie/i.test(t)) {
    return { name: "Онлайн-кинотеатры", slug: "onlayn-kinoteatry" };
  }
  if (/цвет(ы|очн)|букет|флорист|flowers/i.test(t)) {
    return { name: "Цветы", slug: "tsvety" };
  }
  if (/мебел|уют|посуд|ремонт|интерьер|товары\s+для\s+дома|для\s+дома|home\s+goods|furniture/i.test(t)) {
    return { name: "Все для дома", slug: "vse-dlya-doma" };
  }
  if (/спорт|фитнес|тренировк|велосипед|sport|fitness/i.test(t)) {
    return { name: "Спорт и отдых", slug: "sport-i-otdyh" };
  }
  if (
    !/сбердевайс|сберздоров|сберпрайм|т-путешеств/i.test(t) &&
    /финанс|банк|банковск|кредит|дебетов|вклад|сберкарт|ипотек|страхов|rgs\b|\bbank\b/i.test(t)
  ) {
    return { name: "Банки и финансы", slug: "finansy" };
  }
  if (/впн|vpn|антивирус|\bсофт|подписк|стриминг|сервис|pro32|service/i.test(t)) {
    return { name: "Сервисы и подписки", slug: "servisy-i-podpiski" };
  }

  // Раньше здесь возвращались «Маркетплейсы», и туда падало всё неопознанное —
  // две трети каталога. Настоящие площадки теперь перечислены в BRAND_CATEGORY,
  // а дефолтом служит честная нейтральная корзина.
  return { name: "Разное", slug: "raznoe" };
}

/**
 * Нормализация мета-данных магазина
 */
export function normalizeStore(rawName: string, rawSlug: string, rawCat?: string): NormalizedStoreMeta {
  const slug = rawSlug.toLowerCase().trim();
  if (STORE_OVERRIDES[slug]) {
    // Ручные переопределения тоже приводим к каноническому слагу, иначе
    // исторические дубли категорий продолжат жить отдельными разделами.
    const o = STORE_OVERRIDES[slug];
    const canonical = canonicalCategorySlug(o.categorySlug);
    return {
      ...o,
      categorySlug: canonical,
      category: getCategoryDef(canonical)?.label ?? o.category,
    };
  }

  // Очистка названия магазина от мусора (.com, RU, WW, campaign tags, etc.)
  let cleanName = rawName
    .replace(/[​-‍﻿]/g, "")
    .trim()
    .replace(/\s*\((?:CPA\s*\+\s*Influence|Influence|middleschool)\)\s*$/i, "")
    .replace(/[\s_]+(WW|RU|BY|KZ|AE|SA|EG|offline\s+codes)(?=\s+old$|$)/i, "")
    .replace(/\.(com|ru|io|by|net|store|online|shop|pro|org|eu|academy|courses|live|tech|education|center|mba|menu|group|club|su|kz)$/i, "")
    .replace(/^fmart\s+by\s+flowwow$/i, "FMART")
    .replace(/^patch\s+and\s+go$/i, "Patch & Go")
    .replace(/^itab$/i, "iTab")
    .trim();

  // Приведение первой буквы к верхнему регистру
  if (cleanName.length > 0 && cleanName[0] === cleanName[0].toLowerCase()) {
    cleanName = cleanName[0].toUpperCase() + cleanName.slice(1);
  }

  const inferred = inferCategory(`${cleanName} ${rawCat || ""}`);

  // Ключевые слова бессильны против брендовых имён: «Befree», «SUNLIGHT»,
  // «Foxford» не содержат ни одной зацепки, поэтому такие магазины годами
  // падали в дефолт. Сначала спрашиваем явный справочник брендов и лишь
  // затем опираемся на результат по ключевым словам.
  const categorySlug = categoryForStore(cleanName, inferred.slug);

  return {
    name: cleanName || rawName,
    category: getCategoryDef(categorySlug)?.label ?? inferred.name,
    categorySlug,
  };
}
