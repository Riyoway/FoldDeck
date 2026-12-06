<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.ja.md">日本語</a> ·
  <strong>简体中文</strong> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.ru.md">Русский</a>
</p>

<p align="center">
  <img src="src-tauri/icons/folddeck/128x128@2x.png" width="88" height="88" alt="由文件夹和终端组成的 FoldDeck 图标">
</p>

<h1 align="center">FoldDeck</h1>

<p align="center">启动本地项目，随时查看运行状态。</p>

<p align="center">
  <a href="#开发"><img src="https://img.shields.io/badge/platform-Windows-0078D7?style=flat" alt="Windows 开发说明"></a>
  <a href="src-tauri/"><img src="https://img.shields.io/badge/Tauri-2-FFC131?style=flat&amp;logo=tauri&amp;logoColor=black" alt="Tauri 2 后端"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue?style=flat" alt="MIT 许可证"></a>
</p>

## 使用 FoldDeck

将项目文件夹拖到 FoldDeck 窗口中，或选择 **项目 → 添加文件夹…**。FoldDeck 会根据文件夹里的内容查找启动命令。选中项目后，点击 **启动**。FoldDeck 可以运行 Web 应用、Discord 机器人、Minecraft 服务器和 Docker Compose 服务。普通 HTML 文件可以通过内置文件服务器访问。

项目的输出会显示在 **日志** 中。打开 **终端** 会在项目目录中启动 Shell。Shell 和字体可以在 **设置 → 终端** 中调整。打开 **视图 → 监控**，可以查看各个运行中项目的 CPU 使用率、内存占用和运行时长。

如果项目无法启动，可以在 **诊断** 里检查所需工具是否缺失、端口是否被占用。**环境变量** 用于编辑环境变量文件，**软件包** 可以安装依赖并检查其中的漏洞。

可以在 **设置 → 常规 → 语言** 中切换界面语言。首次打开时，界面默认显示英文。在 **Settings → General → Language** 中选择 **简体中文**。

## 界面截图

以下是 FoldDeck 0.2.0 使用示例项目时的界面。

### 概览

![项目列表、运行状态和正在使用的端口](.github/assets/dashboard.png)

### 监控

![运行中项目的 CPU 使用率、内存占用和运行时长](.github/assets/monitor.png)

### 设置

![常规设置中的关闭按钮已设为最小化到系统托盘](.github/assets/settings.png)

## 开发

开发环境已在 Windows 上验证，使用的是 Node.js 22.23 和 pnpm 11。请安装 Rust，并按 [Tauri 的 Windows 环境要求](https://v2.tauri.app/start/prerequisites/#windows)准备 C++ 生成工具、WebView2 等依赖。

```powershell
pnpm install --frozen-lockfile
pnpm tauri dev
```

这会打开 FoldDeck 窗口，并在 1420 端口启动开发服务器。如果端口已被占用，请先释放该端口，再运行开发命令。

| 命令 | 用途 |
| --- | --- |
| `pnpm build` | 对[渲染端](src/)进行类型检查和构建 |
| `cargo test --manifest-path src-tauri/Cargo.toml --locked` | 运行 [Tauri 后端](src-tauri/)的 Rust 测试 |
| `pnpm tauri build` | 构建桌面应用和安装包 |

## 自定义检测规则

在 **设置 → 项目 → 检测规则** 中找到 **规则文件夹**，将 YAML 文件放进去。项目匹配规则时，FoldDeck 会使用规则中指定的项目类型，同时继续检测包管理器、脚本和环境变量文件。

```yaml
id: my-bot
name: My Bot Framework
kind: bot            # web-app | static-site | backend-server | bot | worker | game-server
subtype: discord
runtime: node
priority: 90         # 数值越大，优先级越高
detect:
  any:
    - packageDependency: my-bot-lib
    - file: mybot.config.js
    - envKey: MY_BOT_TOKEN
run:
  fallback:
    - node mybot.js  # package.json 中没有适用的脚本时运行
defaultPort: 9000
```

## 许可证

FoldDeck 使用 [MIT 许可证](LICENSE)。[shadcn 组件](src/components/ui/LICENSE)和 [Lucide animated 图标](src/components/icons/LICENSE)保留了各自的许可证声明。
