<p align="center">
  <strong>English</strong> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.ru.md">Русский</a>
</p>

<p align="center">
  <img src="src-tauri/icons/folddeck/128x128@2x.png" width="88" height="88" alt="FoldDeck folder and terminal icon">
</p>

<h1 align="center">FoldDeck</h1>

<p align="center">Start local projects and see what's running.</p>

<p align="center">
  <a href="#development"><img src="https://img.shields.io/badge/platform-Windows-0078D7?style=flat" alt="Platform: Windows"></a>
  <a href="src-tauri/"><img src="https://img.shields.io/badge/Tauri-2-FFC131?style=flat&amp;logo=tauri&amp;logoColor=black" alt="Tauri 2 backend"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue?style=flat" alt="MIT license"></a>
</p>

## Use FoldDeck

Drop a project folder into FoldDeck or choose **Projects → Add folder…**. FoldDeck looks for a start command based on what's in the folder. Select the project and press **Start**. It can run a web app, a Discord bot, a Minecraft server, or a Docker Compose stack. For plain HTML, use the built-in file server.

**Logs** shows the project's output. **Terminal** opens a shell in its folder, with shell and font options under **Settings → Terminal**. Open **View → Monitor** to check CPU, memory, and uptime across running projects.

If a project won't start, check **Doctor** for missing tools or an occupied port. Use **Env** to edit environment files and **Packages** to install or audit dependencies.

Change the interface language under **Settings → General → Language**.

## Screenshots

FoldDeck 0.2.0 with sample projects.

### Dashboard

![Project cards, running status, and ports in use](.github/assets/dashboard.png)

### Monitor

![CPU, memory, and uptime for running projects](.github/assets/monitor.png)

### Settings

![General settings with the close button set to minimize to the system tray](.github/assets/settings.png)

## Development

The development setup is verified on Windows with Node.js 22.23 and pnpm 11. Install Rust and the [Tauri Windows prerequisites](https://v2.tauri.app/start/prerequisites/#windows), including the C++ build tools and WebView2.

```powershell
pnpm install --frozen-lockfile
pnpm tauri dev
```

This opens FoldDeck and starts the development server on port 1420. If that port is busy, free it before running the development command.

| Command | Purpose |
| --- | --- |
| `pnpm build` | Type-check and build the React, TypeScript, and Vite renderer in [`src/`](src/) |
| `cargo test --manifest-path src-tauri/Cargo.toml --locked` | Run the Rust tests for the Tauri backend in [`src-tauri/`](src-tauri/) |
| `pnpm tauri build` | Build the desktop app and its installer bundles |

## Custom Recipes

Add YAML files to the **Recipes folder** shown in **Settings → Projects → Detection recipes**.
A matching recipe sets the project type. FoldDeck still looks for the package manager, scripts, and environment files.

```yaml
id: my-bot
name: My Bot Framework
kind: bot            # web-app | static-site | backend-server | bot | worker | game-server
subtype: discord
runtime: node
priority: 90         # higher wins
detect:
  any:
    - packageDependency: my-bot-lib
    - file: mybot.config.js
    - envKey: MY_BOT_TOKEN
run:
  fallback:
    - node mybot.js  # used when no package.json script applies
defaultPort: 9000
```

## License

[MIT](LICENSE). The vendored [shadcn components](src/components/ui/LICENSE) and [Lucide animated icons](src/components/icons/LICENSE) retain their own notices.
