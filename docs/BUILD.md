# BrickMaster · запуск и сборка R03

## С диска

В чистой копии открыть корневой index.html напрямую. Достаточно браузера с WebGL. Сервер, npm и интернет для игры не нужны. Сохранять структуру каталога brickmaster2 рядом с index.html. Сохранения file:// и HTTP могут различаться.

## Веб-версия

Из корня репозитория с Node 24.12.0 (.nvmrc для разработки и будущего CI) и npm 11.6.2. Vite 8.4.6 требует Node ^20.19.0 или >=22.12.0. Для существующих CommonJS-инструментов моделей по-прежнему достаточно Node 18+ без npm-пакетов.

~~~sh
npm ci
npm run models:check
npm test
npm run build
npm run preview
~~~

Открыть URL из терминала. Для разработки запустить `npm run dev`. Preview обслуживает уже собранный dist, после изменения источников сборку нужно повторить. Для проверки игры пройти [G1, G2, G5](REGRESSION.md) на каждом сервере. Они используют разные порты и отдельные сохранения.

Сборка сначала выполняет models:check и disk:check. Если устарели схемы или переводы, проверить исходные JSON и выполнить `node tools/build-models.js`. Если изменились только версии ресурсов, выполнить `node tools/stamp-version.js`. Проверить diff и повторить тесты. Сборка не обновляет исходники. При ошибке проверки предыдущий dist может остаться на диске.

## Размещение в подкаталоге

По умолчанию Vite использует корень сайта `/`. Для проверки пути проекта на GitHub Pages передать одинаковый BASE_URL при сборке и запуске preview (POSIX shell).

~~~sh
BASE_URL=/brickmaster/ npm run build
BASE_URL=/brickmaster/ npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
~~~

Открыть http://127.0.0.1:4173/brickmaster/. В Network проверить, что локальные скрипты и CSS загружены из /brickmaster/. Для возврата к корню пересобрать dist командой `npm run build` без BASE_URL.

## Когда обновлять файлы для диска

После изменения main.js, tween.js или версий зависимостей выполнить следующие команды из корня с установленными пакетами.

~~~sh
npm run disk:build
npm run disk:check
npm test
npm run build
~~~

tools/build-disk.mjs собирает brickmaster2/disk.js в формате IIFE, копирует Three r128, OrbitControls, Inter (латиница и кириллица) и лицензии в brickmaster2/vendor/. Команда disk:build затем обновляет штампы index.html. Включать изменённые выходы в тот же коммит, что и исходники. disk:check сравнивает байты без записи. Git-хук отвечает только за штампы.

Для новой модели действуют [инструкции авторов](MODEL_GENERATION.md). Схемы и оба словаря остаются классическими файлами. node tools/build-models.js обновляет их и версии ресурсов без npm и пересборки disk.js. Генератор PNG использует тот же локальный three.min.js.

## Как связаны два запуска

- Разметка одна, в index.html. При запуске с диска классические скрипты выполняются в порядке HTML, последним запускается disk.js.
- Для веба vite.config.mjs готовит .vite-game, заменяет тег disk.js модульной точкой входа js/main.js и убирает параметры версии. Vite собирает точку входа, CSS и шрифты. Оставшиеся классические скрипты в production получают хеш содержимого в имени. Веб-артефакт — только dist/.
- main.js запускает игру один раз и ведёт цикл кадров. Он импортирует Ease и Tween из tween.js, Sfx из sfx.js, I18n из i18n.js, Store из store.js, Stage из stage.js и Fx из fx.js. Отдельных тегов для этих модулей в HTML нет. Обработчик первого pointerdown в UI активирует звук.
- data.js предоставляет модулям классические SCHEMES и LANG_EN/RU и реэкспортирует model-core.mjs. store.js импортирует оттуда CFG, SHAPES и SCHEMES и один раз вызывает createStore из store-core.mjs. main и i18n импортируют этот экземпляр напрямую. Чтение localStorage остаётся внутри защищённых блоков load и save.
- engine.js предоставляет Stage и Fx доступ к классическим THREE r128 и Pieces. OrbitControls подключён после three.min.js и расширяет тот же экземпляр THREE. Эти скрипты нужны и оставшимся классическим потребителям. Не подключать второй экземпляр движка. Stage импортирует Tween и Ease, Fx импортирует Stage. Для сохранения порядка сцена → лоток → переносимая деталь main передаёт Tray.render в Stage.render на каждом кадре.
- Временные имена в globalThis удалять по мере перехода последнего потребителя на импорты. Ease и Tween используют tray, drag и puzzle. Stage используют tray, booklet, drag, puzzle, freebuild и ui. Fx использует puzzle. I18n используют tray, booklet, freebuild и ui. Sfx используют tray, drag, puzzle, freebuild и ui. Store используют puzzle, freebuild и ui до их перехода в R05e–f. До запуска main классические скрипты должны откладывать обращение к этим именам до вызова функций.
- При изменении списка модулей или ресурсов сверить staging в vite.config.mjs. В Network проверить единственную игровую точку входа, отсутствие внешних запросов и загрузку обоих шрифтов после смены языка. Клиент Vite в dev загружается отдельно.

Команды сборки не меняют GitHub Pages. Публикация из main / остаётся отдельным процессом.

## Контракт моделей после R04

- В index.html сохранить порядок классических config.js → pieces.js до точки входа. Для будущих импортов R05 адаптер js/model-core.mjs читает их лексические переменные. Он экспортирует CFG (включая GRID_CELLS, MAX_HEIGHT и STEP_SIZE), SHAPES, PALETTE и функции dims, cellsOf, studLinks, fromLayers, planSteps. Пока игровые потребители классические. Рендер остаётся в Pieces.
- tools/model-runtime.js читает те же два файла целиком относительно brickmaster2 и запускает их в пустом контексте vm. В Node доступны только перечисленные операции Pieces. tools/model.js использует их для анализа и каталога, от которых зависят validate-model, convert-model, build-models и тесты. test-saves импортирует store-core.mjs и создаёт изолированное хранилище для каждой фикстуры с реальными CFG, SHAPES и SCHEMES. Запуск node tools/test-model-core.mjs проверяет оба адаптера без установки пакетов.
- preview-model проверяет JSON в Node, затем передаёт те же исходники и vendor/three.min.js браузеру. Только этому этапу нужны WebGL и Chrome (путь можно задать через CHROME_BIN).
- build-models читает models по уровням CFG.STEP_SIZE и UI-префиксы lang/en.js и lang/ru.js до строки с четырьмя пробелами и // Generated model names. Сохранить JSON с двойными кавычками и запятой перед маркером. Затем генератор пишет js/schemes.js и оба блока имён. test-models и test-catalog вызывают generatedData() для сверки выходов, test-saves использует схемы для подсчёта звёзд. В игре их читают UI, Puzzle и I18n.
- Штампы требуют уже имеющихся локальных ресурсов, включая отслеживаемый disk.js. Генератор не запускает сборщик и не исполняет бандл. Если менялись также модули, после генерации выполнить npm run disk:build для окончательных штампов, затем проверки и веб-сборку. В index.html сохранить двойные кавычки href/src и один тег disk.js. Регулярные выражения staging ожидают пути brickmaster2/css/style.css и brickmaster2/{js,lang,vendor}/имя.js с необязательным ?v= и строчными hex-цифрами. BASE_URL задаёт только базовый путь Vite.
