# BrickMaster

Собирайте модели из блоков по инструкции или стройте свободно. Игра доступна на русском и английском языках.

**Играть без установки** можно прямо из [index.html](index.html). Скачайте проект целиком, распакуйте и откройте файл в браузере с WebGL. Папка `brickmaster2/` должна остаться рядом. Интернет не нужен. Прогресс хранится в браузере. Дисковая версия, локальный сервер и опубликованный сайт могут иметь разные сохранения.

## Добавить головоломку

Начните с [AGENTS.md](AGENTS.md) и [инструкции автора](docs/MODEL_GENERATION.md). Для JSON и генератора достаточно Node 18+ без установки пакетов. Для PNG нужен Chrome или Chromium с WebGL. Сохраняйте ID опубликованных моделей.

## Разработка

Из корня проекта с Node из [.nvmrc](.nvmrc) выполните

```sh
npm ci
npm run dev
```

Откройте адрес из терминала. Vite загружает `brickmaster2/js/main.ts`. При добавлении модуля обновите список файлов в `vite.config.mjs`.

### Обновить дисковую версию

После изменения игровых модулей, сборщика или зависимостей выполните

```sh
npm run disk:build
npm run disk:check
```

Проверьте изменения `brickmaster2/disk.js`, `brickmaster2/vendor/` и `index.html`. Включите изменённые файлы в тот же коммит, что и исходники. При изменении только моделей достаточно `node tools/build-models.js`. Если поменялись только подключённые CSS или классические скрипты, обновите версии через `node tools/stamp-version.js`.

### Проверить сборку для Pages

В POSIX shell после `npm ci` выполните

```sh
export BASE_URL=/brickmaster/
npm run models:check
npm test
npm run typecheck
npm run lint
npm run format:check
npm run build
npx playwright install --with-deps chromium --only-shell
npm run test:dist
```

Playwright сам запускает сервер на порту 4173. После тестов запустите `npm run preview -- --host 127.0.0.1 --port 4173 --strictPort` в той же оболочке. Проверьте [локальную сборку](http://127.0.0.1:4173/brickmaster/) по [сценариям G1–G8](docs/REGRESSION.md#повтор-g). Отдельно откройте корневой HTML без сети и проверьте оба языка. Подробнее о [сборке](docs/BUILD.md).

## Выпуск и откат

[Pages checks](.github/workflows/pages.yml) проверяет чистоту дерева и сохраняет `dist` с SHA и номером запуска. Контрольные суммы файлов находятся в сводке запуска. Для выпуска через GitHub Actions нужен источник Pages **GitHub Actions**. При push в main или ручном запуске на main процесс публикует проверенный `dist`, если SHA всё ещё соответствует вершине main. Проверяйте статус deploy и URL окружения. Локальная сборка ничего не публикует.

Для проверки отката укажите в `GOOD_SHA` идентификатор последней рабочей версии и выполните

```sh
git worktree add --detach ../brickmaster-rollback "${GOOD_SHA:?Set GOOD_SHA}"
cd ../brickmaster-rollback
npm ci
BASE_URL=/brickmaster/ npm run build
BASE_URL=/brickmaster/ npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

Проверьте дисковый запуск из восстановленного дерева и веб-версию на прежнем origin в тестовом профиле. Для возврата опубликованной версии отмените проблемные коммиты через `git revert` в отдельной ветке, проверьте сборку и проведите исправление через обычный выпуск. Сохраняйте вместе исходники, lock-файл, сгенерированные ресурсы и HTML. [Историческая проверка возврата на Alpha](docs/release/README.md) описывает отдельный переход со старой схемы публикации.
