<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ko.md">한국어</a> ·
  <strong>Русский</strong>
</p>

<p align="center">
  <img src="src-tauri/icons/folddeck/128x128@2x.png" width="88" height="88" alt="Значок FoldDeck с папкой и символом терминала">
</p>

<h1 align="center">FoldDeck</h1>

<p align="center">Запускайте локальные проекты и следите за их работой в одном окне.</p>

<p align="center">
  <a href="#разработка"><img src="https://img.shields.io/badge/platform-Windows-0078D7?style=flat" alt="Инструкции по разработке в Windows"></a>
  <a href="src-tauri/"><img src="https://img.shields.io/badge/Tauri-2-FFC131?style=flat&amp;logo=tauri&amp;logoColor=black" alt="Бэкенд на Tauri 2"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue?style=flat" alt="Лицензия MIT"></a>
</p>

## Работа с FoldDeck

Перетащите папку проекта в окно FoldDeck или выберите **Проекты → Добавить папку…**. FoldDeck ищет команду запуска по содержимому папки. Выберите проект и нажмите **Запустить**. Так можно запустить веб-приложение, бота Discord, сервер Minecraft или набор сервисов Docker Compose. Папку со статическими HTML-файлами можно открыть через встроенный файловый сервер.

Вывод проекта доступен на вкладке **Журнал**. На вкладке **Терминал** открывается командная оболочка в папке проекта. Оболочку и шрифт можно выбрать в разделе **Настройки → Терминал**. Чтобы посмотреть нагрузку на процессор, расход памяти и время работы запущенных проектов, откройте **Вид → Монитор**.

Если проект не запускается, на вкладке **Диагностика** можно проверить наличие нужных инструментов и выяснить, свободен ли порт. Файлы переменных среды можно править на вкладке **Переменные среды**. Для установки зависимостей и их проверки на уязвимости служит вкладка **Пакеты**.

Язык интерфейса меняется в разделе **Настройки → Общие → Язык**. При первом запуске интерфейс на английском. Откройте **Settings → General → Language** и выберите **Русский**.

## Скриншоты

FoldDeck 0.2.0 с демонстрационными проектами.

### Обзор

![Список проектов, их состояние и занятые порты](.github/assets/dashboard.png)

### Монитор

![Нагрузка на процессор, расход памяти и время работы запущенных проектов](.github/assets/monitor.png)

### Настройки

![В общих настройках для кнопки закрытия выбрано сворачивание в область уведомлений](.github/assets/settings.png)

## Разработка

Среда разработки проверена в Windows с Node.js 22.23 и pnpm 11. Установите Rust и всё, что перечислено в [требованиях Tauri для Windows](https://v2.tauri.app/start/prerequisites/#windows), включая инструменты сборки C++ и WebView2.

```powershell
pnpm install --frozen-lockfile
pnpm tauri dev
```

После запуска откроется окно FoldDeck и заработает сервер разработки на порту 1420. Если порт занят, освободите его перед запуском команды разработки.

| Команда | Назначение |
| --- | --- |
| `pnpm build` | Проверка типов и сборка [интерфейса](src/) |
| `cargo test --manifest-path src-tauri/Cargo.toml --locked` | Запуск тестов Rust для [бэкенда Tauri](src-tauri/) |
| `pnpm tauri build` | Сборка настольного приложения и установщиков |

## Свои правила обнаружения

Добавьте файлы YAML в папку, указанную в поле **Папка с правилами** в разделе **Настройки → Проекты → Правила обнаружения**. Если проект соответствует правилу, FoldDeck присвоит ему указанный в правиле тип. Менеджер пакетов, скрипты и файлы переменных среды приложение определяет как обычно.

```yaml
id: my-bot
name: My Bot Framework
kind: bot            # web-app | static-site | backend-server | bot | worker | game-server
subtype: discord
runtime: node
priority: 90         # чем больше число, тем выше приоритет
detect:
  any:
    - packageDependency: my-bot-lib
    - file: mybot.config.js
    - envKey: MY_BOT_TOKEN
run:
  fallback:
    - node mybot.js  # выполняется, если в package.json нет подходящего скрипта
defaultPort: 9000
```

## Лицензия

FoldDeck распространяется по лицензии [MIT](LICENSE). У [компонентов shadcn](src/components/ui/LICENSE) и [значков Lucide animated](src/components/icons/LICENSE) есть отдельные уведомления о лицензиях.
