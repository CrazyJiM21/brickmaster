# BrickMaster · исходный срез 31.12.2026

База и точка возврата `91471edbe884cc81761c4be94ca086f4a10598a8`. Ветка main совпадала с локальной origin/main. Вне индекса были roadmap и .codex-attachments/. Последние коммиты по порядку от HEAD — 91471ed, 5a500bd, 815ba6c, e95ac40 (ориентация и прокрутка лотка), 3201e78 (модели). Локальных тегов, регламента релизов, CI, скриптов публикации, package.json и lock-файлов в дереве Git нет. Правила авторов в AGENTS.md и docs/MODEL_*.md. По `gh api repos/CrazyJiM21/brickmaster/pages --jq '{source,build_type}'` настроен legacy Pages из main, путь /. SHA фактической выдачи не установлен. При переходе на dist потребуется отдельно согласовать смену источника публикации.

## Запуск

Из корня в POSIX shell можно извлечь только отслеживаемые файлы в новую папку.

~~~sh
base=$(mktemp -d)
git archive 91471edbe884cc81761c4be94ca086f4a10598a8 | tar -x -C "$base"
cd "$base"
node tools/validate-model.js --json
node tools/build-models.js --check
node tools/test-models.js
node tools/preview-model.js models/easy/blooming-cactus.json
~~~

Открыть index.html напрямую в новом профиле Chrome с WebGL и сетью. brickmaster-old.html — отдельная старая игра, корень её не загружает. Для HTTP можно запустить `python3 -m http.server 8080 --bind 127.0.0.1` в извлечённой папке. Сохранения проверять на одном URL. M прошла без предупреждений. Два запуска build-models.js дали исходные байты index.html, schemes.js и обоих словарей (shasum). Preview создал 8 PNG после разрешения запуска Chrome с сетью. Он ищет HTTPS-тег three.min.js регулярным выражением в index.html и встраивает config и pieces. Учитывать уже в R02.

## Загрузка

Классические скрипты выполняются синхронно в порядке таблицы. Глобальные const доступны по имени. Обработчики назначаются из JS. В HTML нет inline-обработчиков, в style.css нет url(). Inter приходит через Google Fonts из head. window используется для размеров, DPR, ResizeObserver, resize и AudioContext. Общего объекта игры на window нет.

| Файл | Определяет | Читатели в игре | Момент использования |
|---|---|---|---|
| cdnjs + jsDelivr | THREE r128, THREE.OrbitControls | pieces, stage, fx, tray, booklet, drag, puzzle | с вычисления скриптов, controls в Stage.init |
| lang/en, ru | LANG_EN, LANG_RU | i18n | при переводе |
| i18n | I18n | booklet, ui, tray, freebuild | после Store.load |
| config | CFG, PALETTE, SHAPES, порядки деталей | pieces, stage, tray, booklet, puzzle, ui, store, freebuild | сразу и при игре |
| schemes | SCHEMES | store, puzzle, ui | каталог, звёзды и старт |
| tween | Tween, Ease | stage, tray, drag, puzzle, main | анимации и кадр |
| sfx | Sfx | ui, drag, tray, puzzle, freebuild | разблокировка первым pointerdown |
| store | Store | main, i18n, ui, puzzle, freebuild | загрузка и изменения |
| pieces | Pieces | stage, fx, tray, booklet, drag, puzzle, ui | геометрия, план, счётчики |
| stage | Stage | main, fx, tray, booklet, drag, puzzle, freebuild, ui | init, камера, кадр |
| fx | Fx | main, puzzle | победа и кадр |
| tray | Tray | main, stage, drag, puzzle, freebuild, ui | init, ввод и отрисовка |
| booklet | Booklet | main, puzzle, ui | init, шаги и кадр |
| drag | Drag | main, tray | init, жест и кадр |
| puzzle | Puzzle | tray, booklet, drag, ui | выбор, ввод и выход |
| freebuild | FreeBuild | main, tray, drag, puzzle, ui | старт и возврат |
| ui | UI | main, puzzle, freebuild | init и смена режима |
| main | немедленный запуск | браузер | Store.load → init Stage, Tray, Booklet, Drag, FreeBuild, UI → resize → FreeBuild.enter → цикл RAF |

tools/model.js через vm получает CFG, Pieces, SHAPES, PALETTE из config и pieces для CLI. test-models.js дополнительно читает схемы и словари через vm. build-models.js формирует схемы и имена, обновляет версии. В этой копии core.hooksPath=.githooks, pre-commit вызывает stamp-version.js --staged (8 знаков SHA-1 локальных CSS/JS) и добавляет index.html в индекс.

## Каталог в порядке игры

- easy (11) — e2-duck, e2-sailboat, e2-apple-tree, e2-heart, m2-lighthouse, m2-train, m2-car, m2-house, excavator, red-panda, blooming-cactus

- medium (12) — h2-robot, h2-castle, h2-rocket, helicopter, tractor, mushroom, school-bus, steamship, fire-truck, tyrannosaurus, arcade-machine, penguin

- hard (9) — airliner, greek-temple, pirate-ship, cathedral, fortress, tower-crane, space-station, watermill, pagoda

## Снимки и замеры

[Каталог](catalog.png) · [Кактус](simple.png) · [Пагода](pagoda.png) · [Свободный режим](free.png). Darwin arm64, Node 24.12.0, npm 11.6.2, Chrome 159.0.8154.113 headless с --enable-unsafe-swiftshader, file://, 1280×800, DPR 1, эмуляция touch. Штатный ракурс до вращения, Stage.home в мастерской и Stage.frame по радиусу каждой модели. Для снимков сборок нажать Start и дождаться Puzzle.canGrab(). Сравнивать одинаковые сцены между версиями.

Три новых контекста Chrome, CDP Network.setCacheDisabled(true). Суммы Network.loadingFinished.encodedDataLength по типам к load включают CDN, исключают шрифты. На file:// локальные файлы могут учитываться как 0. Для первой установки сразу после load перетащить мышью центр первого Tray.slots() в (640,400) за 4 движения, снять performance.now() после отпускания и проверить Stage.pieces().length === 1. Это верхняя оценка времени готовности с вводом. Для пагоды после Start тянуть мышь с (660,380) до (930,380) за 30 движений, брать медиану интервалов RAF во время жеста.

| Показатель | 1 | 2 | 3 | Медиана |
|---|---:|---:|---:|---:|
| JS, байт | 319920 | 319623 | 319909 | 319909 |
| CSS, байт | 19446 | 19446 | 19446 | 19446 |
| Установка, мс | 1202.4 | 770.2 | 831.9 | 831.9 |
| Кадр, мс | 16.7 | 16.7 | 16.7 | 16.7 |

Сеть, headless и частота RAF влияют на показатели. Для сравнения HTTP повторить базу по HTTP в тех же условиях.

## Наблюдения G на исходном SHA

- G1 — Duck → Утка → Duck, сцена и каталог отображаются. При быстрой перезагрузке в G6 Chrome прервал один запрос Inter (ERR_ABORTED), без сбоя игры.
- G2 — ошибка мышью, 15 деталей за 9 шагов, 1 промах, 3 звезды при времени до 90 с. На easy кнопка скрыта по booklet.js и CFG.SCENE_OUTLINES.
- G3 — penguin и pagoda, подсказка активировалась, мышь вращала камеру, колесо уменьшало дистанцию на 5%, размещено по детали, повторный вход успешен. В G2–G4 запуск через Puzzle.start, точные установки через Puzzle.findTarget и Puzzle.place с лучом через центр. Выбор заблокированных карточек и полное прохождение мышью этим прогоном не проверялись.
- G4 — копия кактуса выросла с 15 до 16 деталей, исходник открылся с 0 из 15 и прежними 3 звёздами.
- G5 — два новых черновика после переключения и reload сохранили 2 и 1 деталь, активен первый из них.
- G6 — sandbox перенесён в id 1, у текущего формата активен id 9, сохранены sourceId, детали, рекорды и все три переключателя. Сырая строка `{bad` после загрузки без ввода не изменилась.
- G7 — мышь и эмуляция касания через CDP, touchCancel без установки, следующий жест добавил одну деталь. После resize до 1150×750 камера доступна. Физический телефон не проверялся.
- G8 — 10 входов и отмен на обложке e2-duck, до и после 2 canvas, один Stage.render за измеренный кадр, последующие жесты без удвоения. Это выборочная проверка без профилирования утечек.
