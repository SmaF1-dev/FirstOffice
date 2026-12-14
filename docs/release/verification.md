# Проверка релиза «Первого офиса»

База сравнения — c103ba7. На ней прошли lint, 64 модульных теста и основной браузерный сценарий. Изменения проверялись в Chrome 159 с временными профилями. Для замеров и сопоставимых кадров использованы отдельные копии исходников и одинаковые сохранения. Браузерный сценарий начинается с чистого титула. В финале прошли lint, 70 модульных тестов, сборка и браузерные сценарии основной, классической и упрощённой версий. Через npm run preview проверены стартовый URL и оба новых модуля.

| № | Исходный симптом | Изменение и проверка | Доказательство |
| --- | --- | --- | --- |
| 1 | При открытии сразу появлялся гараж или вступление | index.html, bootstrap.js, studio-game.js, studio-style.css, scene.js. Независимая титульная сцена полной студии. Проверены двойной клик, отмена замены, сохранение во время смены и расчёт просроченной смены при продолжении. | [1366 × 768](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/title.webp), [390 × 844](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/title-mobile.webp), [браузерный сценарий](../../scripts/studio-browser.mjs) |
| 2 | Точки разделяли подписи офиса, смены, ТЗ и аналитики | studio-game.js, studio-analysis.js, studio-planning.js, studio-style.css. Группы и переносы для составных подписей. Браузерный тест проверяет оба символа в отрисованных окнах. | [Офис и свободные места](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/labels-mobile.webp), [ТЗ](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/brief.webp), [план](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/shift-plans.webp), [итог при масштабе 200%](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/summary-200.webp) |
| 3 | Можно было выбрать только готового героя | studio-hero.js, studio-campaign.js, studio-game.js, portrait.js, scene.js. Отдельный черновик, проверка имени, общее описание внешности. Проверены четыре формы, пустое имя, ввод угловых скобок, позиция курсора, сохранение и оба прежних профиля. | [Миша](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/hero-misha.webp), [Лера](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/hero-lera.webp), [тесты](../../tests/studio.test.js) |
| 5 | Все смены использовали одну хореографию | scene.js. Совещание, проверка у монитора и работа у доски чередуются по номеру смены. Маршруты учитывают свободное место между сотрудниками и смещение мебели. | [До 1](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/shift-1-before.mp4), [2](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/shift-2-before.mp4), [3](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/shift-3-before.mp4). [После 1](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/shift-1-after.mp4), [2](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/shift-2-after.mp4), [3](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/shift-3-after.mp4) |
| 7 | Переезд и стенд находились во «Вложениях» | studio-game.js, studio-guide.js, README.md. «Улучшения офиса» с отдельным значком, вместимостью, арендой и ценами. Проверены обучение, покупка стенда, переезд и отложенные изменения. | [Обзор офиса](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/office-upgrades.webp), [тесты](../../tests/studio.test.js) |
| 8 | «Заказы» и «Заявки» показывали разные предложения | studio-campaign.js, studio-game.js, studio-guide.js. Один список с отдельными правилами просмотра, подписи и отказа. Пройдены ярмарка, клиентские проекты, демо и выбор выпуска. | [Демо и клиенты в одном списке](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/orders.webp), [тесты](../../tests/studio.test.js) |
| 11 | Монитор назывался «Сборка», обучение зависело от текста | studio-game.js, studio-guide.js, README.md. Монитор «Игра» открывает «Островную почту». Подсказка привязана к элементу. Проверено появление монитора при первом блоке в текущей смене. | [Игра](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/postal.webp), [браузерный сценарий](../../scripts/studio-browser.mjs) |
| 12 | Возврат «К списку» зависел от прежнего экрана | studio-game.js. «К заказам» возвращает прокрутку и фокус на карточке. Демо пользуется тем же возвратом, отказ доступен клиентским заказам. Проверены изменение условий и возврат при другом активном ТЗ. | [Просмотр заказа](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/inspect-order.webp), [проверка фокуса](../../scripts/studio-browser.mjs) |
| 17 | Смена пропускала кадры из-за отсечки 40 мс, геометрия комнаты пересобиралась | scene.js. Один цикл кадров, буфер неподвижной комнаты и переиспользуемый буфер движущихся моделей. Профиль показывает время расчёта смены и время работы со сценой. | [Замеры и выводы](#кадры-и-нагрузка) |
| 19 | О событии сообщал только цвет ноутбука | studio-game.js, studio-style.css, scene.js. Одно уведомление после старта смены, значок доступного события остаётся. Проверены восстановление сигнала без повторного уведомления и отложенное начисление. | [Уведомление](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/event.webp), [браузерный сценарий](../../scripts/studio-browser.mjs) |
| 21 | Игрок видел только число доставок и остаток ходов | studio-postal.js, studio-game.js. Разворачиваемый разбор после попытки, минимум по поиску в ширину и отдельный учёт столкновений. Проверены минимумы всех восьми карт, проигрыш и победа на последнем ходу. | [Разбор](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/postal-review.webp), [тесты](../../tests/studio.test.js) |
| 22 | В смене можно было только ходить и открывать окна интерфейса | scene.js, studio-game.js, studio-style.css. Отдельные точки окна и цветка, действия можно прервать маршрутом или меню. Проверены полив с движением и без него, запрет повтора и одинаковая касса. | [Оба действия за смену](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/shift-2-after.mp4), [полито](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/flower.webp), [окно](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/window.webp) |
| 23 | Иллюстрация и итоговая панель резко сменяли предыдущий кадр | endings.js, endings.css, scene-transition.js, studio-game.js. Декодирование заранее, запасной кадр офиса, затемнение с удержанием кадра при открытии итогов. Проверены автоматический и ручной показ, пропуск, Escape и недоступное изображение. | [Стыки и пять финалов](#финальные-сцены) |
| 24 | На каре Кати виден стык макушки с прядями и полоска кожи | scene.js, portrait.js. Единый контур каре движется вместе с головой при ходьбе и печати. Проверены материалы и крепления остальных форм. | [Ракурсы и позы](#модели-сотрудников) |

## Кадры и нагрузка

Windows 11 Pro, Ryzen 7 7840HS, Chrome 159.0.8154.58, 1366 × 768, DPR 1. В основном прогоне браузер использовал ANGLE D3D11 на Radeon 780M. У headless-прогона интервал кадра на свободной сцене был около 8,3 мс. Частоту физического дисплея в этом окружении не определяли.

Три прогона для каждого офиса, 10 секунд на смену. Для устойчивой части брали интервалы фактических вызовов отрисовки после первых 350 мс и до последних 400 мс. Медиана и p95 в таблице показывают диапазон трёх прогонов. Максимум и число длинных задач взяты по всем трём прогонам.

| Режим | Сценарий | Медиана, мс | p95, мс | Максимум, мс | Задачи ≥ 50 мс |
| --- | --- | ---: | ---: | ---: | ---: |
| Исходный | Гараж | 41,7–41,8 | 42,2–42,5 | 50,4 | 0 |
| Исходный | Полная студия | 41,7–41,8 | 42,1–42,5 | 50,3 | 0 |
| Только снята отсечка | Гараж | 8,3–8,4 | 9,1–9,4 | 28,4 | 0 |
| Только снята отсечка | Полная студия | 10,5–10,8 | 13,6–14,2 | 45,6 | 0 |
| Финал | Гараж | 8,3–8,4 | 8,9 | 13,3 | 0 |
| Финал | Полная студия | 8,3–8,4 | 8,8 | 12,8 | 0 |

Аппаратные данные [исходной версии](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/frames-baseline-hardware.json), [изолированной правки](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/frames-uncapped-hardware.json) и [финала](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/frames-final-hardware.json). На SwiftShader финальный p95 полной студии составил 64,9–67,2 мс. [Исходная версия](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/frames-baseline-swiftshader.json), [без отсечки](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/frames-uncapped-swiftshader.json), [финал](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/frames-final-swiftshader.json).

Дополнительный прогон с временными метками включал прогулку, запуск, работу, прогулку в смене, открытие заказов с событием и переход к итогам. В полной студии исходная геометрия комнаты занимала медианно 8,5 мс на вызов. В финале комната собрана один раз за 2,5 мс, движущиеся модели занимали медианно 1,8 мс на кадр. Медиана CPU-вызова отправки геометрии снизилась с 10,4 до 0,5 мс. Работа GPU этой меткой не измерялась. Опрашиваемый расчёт завершения занимал до 0,2 мс в полной исходной студии. [Исходные фазы и метки CPU](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/cpu-baseline.json), [финальные фазы и метки CPU](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/cpu-final.json).

| Офис | Самый длинный интервал при старте, мс | Самый длинный интервал около итогов, мс |
| --- | ---: | ---: |
| Гараж, исходный → финал | 51,2 → 29,0 | 107,5 → 54,3 |
| Полная студия, исходный → финал | 61,1 → 14,4 | 102,1 → 22,7 |

Десять последовательных смен в полной студии прошли в реальном времени в одной вкладке. Для каждой смены проверено отсутствие двух вызовов цикла на один кадр. Касса и отчёт совпали с прямым расчётом во всех десяти сменах, включая смену с поливом и осмотром окна. [Результаты десяти смен](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/ten-shifts.json).

## Финальные сцены

Самостоятельный выпуск записан от последних секунд смены при одинаковых сохранениях. В исходной трассе примерно на 4695 мс по performance.now() зафиксирован первый кадр с data-shot=illustration и нулевой непрозрачностью картинки. CSS сразу включал непрозрачный тёмный фон, и офис исчезал до проявления изображения. На отметке около 5971 мс сценарий одним шагом снимал data-ending, закрывал сцену, удалял src и открывал итог. Это резкий стык. Отдельный пустой кадр на выходе в записи не подтверждён.

В финале картинка проявляется поверх сохранённого офиса. В новой трассе итоговое окно уже открыто на отметке около 6097 мс при ещё открытой сцене с готовой иллюстрацией. К 6392 мс старый слой закрыт. В обоих случаях это отсчёт браузера с начала конкретной загрузки. [Релиз до](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/release-before.mp4), [релиз после](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/release-after.mp4), [трасса до](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/release-before-trace.json), [трасса после](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/release-after-trace.json).

Остальные исходы записаны из воспроизводимых сохранений в последние секунды смены. [Издатель](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/ending-publisher.mp4), [отложенный выпуск](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/ending-delayed.mp4), [издатель ждёт сборку](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/ending-awaits-build.mp4), [банкротство](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/ending-bankrupt.mp4). Путь от титула до самостоятельного релиза и кассовый разрыв пройдены в браузерном сценарии. В отдельном тесте загрузка иллюстрации заблокирована, игра сохраняет кадр офиса и один раз открывает итог даже при пропуске и Escape. Последовательность вступления проверена с репликой, покупкой гаража и узким экраном.

С отключённым кэшем ответ для иллюстрации задерживался на 2350 мс. До её готовности оставался кадр офиса, а при пропуске запоздавший ответ не переоткрывал сцену. Для всех пяти финалов проверен возврат из скрытой вкладки. После возвращения и завершения сцены фокус оставался на заголовке итогов. [Запись медленной загрузки](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/cold-slow-release.mp4), [результаты проверки](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/ending-resilience.json).

## Модели сотрудников

У Кати с seed 16 исходные задняя часть и боковые пряди оставляли светлый стык с макушкой. Он лучше всего виден сбоку и при повороте. Контур каре после исправления закрывает эту щель и оставляет лицо открытым. Ракурсы и позы используют ту же геометрию, проекцию и свет, что и игра. [Кадры до](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/katya-before.png), [кадры после](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/katya-after.png), [движение до](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/katya-before.mp4), [движение после](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/katya-after.mp4), [четыре занятых места](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/full-studio.webp).

| Форма | Проверка |
| --- | --- |
| Короткие | Контур и прилегание к голове |
| Каре | Линия лба, боковой и задний контуры, положение в восьми ракурсах и позах |
| Хвост | Контур и крепление резинкой |
| Пучок | Стык пучка с макушкой |

[Четыре формы в одной сцене](https://github.com/SmaF1-dev/FirstOffice/blob/0826df5cda8c/docs/release/evidence/hairstyles.png).

## Ограничения проверки

- Узкий экран и касание проверены эмуляцией Chrome, физический телефон не использовался.
- Сопоставимые записи сценариев сотрудников сделаны при одном составе на сменах с разными номерами из отдельных воспроизводимых сохранений. В сценарии от титула до выпуска часы переводились для части смен. Серия из десяти последовательных смен прошла с реальным таймером.
- Медленная загрузка проверена задержкой ответа на WebP. Отдельный сетевой профиль с ограничением пропускной способности не снимали.
- Трассы фиксируют интервалы кадра, длинные задачи и время участков JavaScript. Детализацию GC, layout и paint по каждой из трёх повторностей не снимали.
