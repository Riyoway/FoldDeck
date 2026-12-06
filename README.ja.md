<p align="center">
  <a href="README.md">English</a> ·
  <strong>日本語</strong> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.ru.md">Русский</a>
</p>

<p align="center">
  <img src="src-tauri/icons/folddeck/128x128@2x.png" width="88" height="88" alt="フォルダとターミナルを組み合わせた FoldDeck のアイコン">
</p>

<h1 align="center">FoldDeck</h1>

<p align="center">ローカルのプロジェクトを起動し、稼働状況をひとつの画面で確認できます。</p>

<p align="center">
  <a href="#開発"><img src="https://img.shields.io/badge/platform-Windows-0078D7?style=flat" alt="Windows での開発手順"></a>
  <a href="src-tauri/"><img src="https://img.shields.io/badge/Tauri-2-FFC131?style=flat&amp;logo=tauri&amp;logoColor=black" alt="Tauri 2 のバックエンド"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue?style=flat" alt="MIT ライセンス"></a>
</p>

## 使い方

フォルダを FoldDeck にドロップするか、**プロジェクト → フォルダを追加…** を選びます。FoldDeck がフォルダ内のファイルを調べて起動コマンドを検出します。起動したいプロジェクトを選び、**開始** を押してください。Web アプリ、Discord ボット、Minecraft サーバー、Docker Compose の構成を起動できます。静的な HTML は内蔵ファイルサーバーで配信できます。

プロジェクトの出力は **ログ** に表示されます。**ターミナル** を開くと、そのプロジェクトのフォルダでシェルを使えます。シェルやフォントは **設定 → ターミナル** で変更できます。稼働中のプロジェクトの CPU 使用率、メモリ使用量、稼働時間は **表示 → モニター** で確認できます。

起動できないときは、**診断** で必要なツールやポートの使用状況を確認してください。環境変数ファイルは **環境変数** で編集できます。依存関係のインストールや監査には **パッケージ** を使います。

画面の言語は **設定 → 一般 → 言語** で変更できます。初期表示は英語なので、**Settings → General → Language** を開いて **日本語** を選んでください。

## スクリーンショット

サンプルプロジェクトを表示した FoldDeck 0.2.0 の画面です。

### ダッシュボード

![プロジェクトの一覧、稼働状況、使用中のポート](.github/assets/dashboard.png)

### モニター

![実行中のプロジェクトの CPU 使用率、メモリ使用量、稼働時間](.github/assets/monitor.png)

### 設定

![「閉じるボタンの動作」で「システムトレイに格納」を選んだ状態](.github/assets/settings.png)

## 開発

Windows で Node.js 22.23 と pnpm 11 を使って動作を確認しています。Rust と、C++ ビルドツールや WebView2 などの [Tauri の Windows 向け前提ツール](https://v2.tauri.app/start/prerequisites/#windows)をインストールしてください。

```powershell
pnpm install --frozen-lockfile
pnpm tauri dev
```

FoldDeck のウィンドウが開き、開発サーバーがポート 1420 で起動します。ポートが使用中の場合は、空けてから開発コマンドを実行してください。

| コマンド | 内容 |
| --- | --- |
| `pnpm build` | [レンダラー](src/)の型チェックとビルド |
| `cargo test --manifest-path src-tauri/Cargo.toml --locked` | [Tauri バックエンド](src-tauri/)の Rust テスト |
| `pnpm tauri build` | デスクトップアプリとインストーラーのビルド |

## カスタムレシピ

**設定 → プロジェクト → 検出レシピ** に表示される **レシピのフォルダ** に YAML ファイルを追加します。レシピに一致したプロジェクトには、そこで指定した種類が適用されます。パッケージマネージャー、スクリプト、環境変数ファイルの検出も行われます。

```yaml
id: my-bot
name: My Bot Framework
kind: bot            # web-app | static-site | backend-server | bot | worker | game-server
subtype: discord
runtime: node
priority: 90         # 値が大きいレシピを優先
detect:
  any:
    - packageDependency: my-bot-lib
    - file: mybot.config.js
    - envKey: MY_BOT_TOKEN
run:
  fallback:
    - node mybot.js  # package.json に該当するスクリプトがない場合に実行
defaultPort: 9000
```

## ライセンス

FoldDeck は [MIT ライセンス](LICENSE)で配布しています。[shadcn コンポーネント](src/components/ui/LICENSE)と [Lucide animated アイコン](src/components/icons/LICENSE)のライセンス表記は、それぞれのファイルに記載しています。
