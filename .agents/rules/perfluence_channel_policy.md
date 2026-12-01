---
trigger: always_on
description: Perfluence placement policy — site (promofact.ru) only, Telegram (@smart_zakupka) only when site is rejected
---

# Perfluence & Telegram Placement Policy

1. **Только сайт по умолчанию:** Новые заявки, повторы публикаций (`Повторить публикацию`) и отчёты в Perfluence оформляем **только на сайт (`promofact.ru`)**. В Telegram-канал `@smart_zakupka` посты не оформляем и не заливаем без прямой просьбы пользователя.
2. **Единственное исключение:** Если для сайта `promofact.ru` проект **не одобрен / отклонён**, а для Telegram-канала `@smart_zakupka` **одобрен** (например, `Fix Price`) — берём заявку на ТГ, выкладываем оффер на сайт и публикуем пост в `@smart_zakupka` только чтобы сдать отчёт в Perfluence.
3. **Проверка перед отчётом сайта:** Перед отправкой отчёта по `promofact.ru` убедиться, что `/store/<slug>` отдаёт HTTP 200 и содержит актуальные промокоды (не 404 и не пустая страница). Проекты на паузе (`Netprint`, `Poizon`, `Улыбатл` и т.д.) скрывать через `src/lib/publisherPauses.ts`.
