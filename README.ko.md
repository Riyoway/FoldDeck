<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <strong>한국어</strong> ·
  <a href="README.ru.md">Русский</a>
</p>

<p align="center">
  <img src="src-tauri/icons/folddeck/128x128@2x.png" width="88" height="88" alt="폴더와 터미널을 결합한 FoldDeck 아이콘">
</p>

<h1 align="center">FoldDeck</h1>

<p align="center">로컬 프로젝트를 실행하고 한 화면에서 상태를 확인하세요.</p>

<p align="center">
  <a href="#개발"><img src="https://img.shields.io/badge/platform-Windows-0078D7?style=flat" alt="Windows 개발 안내"></a>
  <a href="src-tauri/"><img src="https://img.shields.io/badge/Tauri-2-FFC131?style=flat&amp;logo=tauri&amp;logoColor=black" alt="Tauri 2 백엔드"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue?style=flat" alt="MIT 라이선스"></a>
</p>

## FoldDeck 사용하기

프로젝트 폴더를 FoldDeck 창에 끌어 놓거나 **프로젝트 → 폴더 추가…**를 선택합니다. FoldDeck은 폴더 안의 파일을 확인해 실행 명령을 찾습니다. 프로젝트를 선택하고 **시작**을 누르세요. 웹 앱, Discord 봇, Minecraft 서버, Docker Compose 스택을 실행할 수 있습니다. 정적 HTML은 내장 파일 서버로 열 수 있습니다.

프로젝트의 출력은 **로그**에 표시됩니다. **터미널**을 열면 프로젝트 폴더에서 셸을 사용할 수 있습니다. 셸과 글꼴은 **설정 → 터미널**에서 바꿀 수 있습니다. 실행 중인 프로젝트의 CPU 사용률, 메모리 사용량, 실행 시간은 **보기 → 모니터**에서 확인하세요.

프로젝트가 시작되지 않으면 **진단**에서 필요한 도구가 설치되어 있는지, 포트를 다른 프로그램이 사용 중인지 확인합니다. **환경 변수**에서 환경 변수 파일을 편집하고, **패키지**에서 의존성을 설치하거나 취약점을 확인할 수 있습니다.

화면 언어는 **설정 → 일반 → 언어**에서 바꿀 수 있습니다. 처음에는 영어로 표시되므로 **Settings → General → Language**를 열고 **한국어**를 선택하세요.

## 스크린샷

예제 프로젝트를 표시한 FoldDeck 0.2.0 화면입니다.

### 대시보드

![프로젝트 목록, 실행 상태, 사용 중인 포트](.github/assets/dashboard.png)

### 모니터

![실행 중인 프로젝트의 CPU 사용률, 메모리 사용량, 실행 시간](.github/assets/monitor.png)

### 설정

![닫기 버튼 동작을 시스템 트레이로 최소화하도록 설정한 일반 화면](.github/assets/settings.png)

## 개발

Windows에서 Node.js 22.23과 pnpm 11로 개발 환경을 확인했습니다. Rust를 설치하고 [Tauri의 Windows 필수 구성 요소 안내](https://v2.tauri.app/start/prerequisites/#windows)에 따라 C++ 빌드 도구와 WebView2를 준비하세요.

```powershell
pnpm install --frozen-lockfile
pnpm tauri dev
```

FoldDeck 창이 열리고 개발 서버가 1420번 포트에서 실행됩니다. 해당 포트가 사용 중이면 포트를 비운 뒤 개발 명령을 실행하세요.

| 명령 | 설명 |
| --- | --- |
| `pnpm build` | [렌더러](src/) 타입 검사 및 빌드 |
| `cargo test --manifest-path src-tauri/Cargo.toml --locked` | [Tauri 백엔드](src-tauri/)의 Rust 테스트 실행 |
| `pnpm tauri build` | 데스크톱 앱과 설치 패키지 빌드 |

## 사용자 정의 감지 규칙

**설정 → 프로젝트 → 감지 규칙**에 표시되는 **규칙 폴더**에 YAML 파일을 추가합니다. 프로젝트가 규칙과 일치하면 FoldDeck은 규칙에 정의된 프로젝트 유형을 적용합니다. 패키지 관리자, 스크립트, 환경 변수 파일도 계속 감지합니다.

```yaml
id: my-bot
name: My Bot Framework
kind: bot            # web-app | static-site | backend-server | bot | worker | game-server
subtype: discord
runtime: node
priority: 90         # 숫자가 클수록 우선
detect:
  any:
    - packageDependency: my-bot-lib
    - file: mybot.config.js
    - envKey: MY_BOT_TOKEN
run:
  fallback:
    - node mybot.js  # package.json에 적용할 스크립트가 없을 때 실행
defaultPort: 9000
```

## 라이선스

FoldDeck은 [MIT 라이선스](LICENSE)로 배포됩니다. [shadcn 컴포넌트](src/components/ui/LICENSE)와 [Lucide animated 아이콘](src/components/icons/LICENSE)의 라이선스 고지는 각 파일에 있습니다.
