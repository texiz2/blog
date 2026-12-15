---
title: "Sway에서 링크를 눌렀는데 창이 뜨지 않았다 — XDG와 Wayland의 역할"
slug: "xdg-wayland-sway"
pubDate: 2026-12-16T00:00:00+09:00
description: "VS Code에서 GitHub 로그인을 눌렀을 때, 누가 Firefox를 고르고 어디에 창을 띄울까? XDG의 유래, 데스크톱 엔트리와 MIME 연결, 포털, Wayland의 xdg-shell, Sway의 창 트리를 실제 설정과 실험으로 살펴봅니다."
author: "Tae Shim"
image:
  url: "/images/xdg-wayland-sway.svg"
  alt: "1번 작업 공간에서 링크를 눌렀지만 2번 작업 공간의 Firefox 창 안에 탭만 하나 늘어난 상황"
tags: ["linux", "xdg", "wayland", "sway", "desktop"]
---

VS Code에서 **Continue with GitHub**를 눌렀다. 기다려도 브라우저 창이 뜨지 않았다. 터미널에서 GitHub 주소를 직접 열어 봤다. 이번에도 눈앞의 창 배치는 그대로였다.

그런데 2번 작업 공간으로 넘어가 보니 Firefox에 GitHub 탭이 열려 있었다.

이때 꽤 유용한 질문이 하나 생긴다. **링크를 열기 전과 후에 Sway가 관리하는 창의 개수는 몇 개나 달라졌을까?** 이 경우에는 하나도 달라지지 않았다. 바뀐 것은 Firefox가 관리하는 탭의 개수였다.

이 차이를 이해하려고 설정을 따라가다 보면 같은 세 글자를 여러 번 만난다. 설정 경로에 `XDG_CONFIG_HOME`이 있고, 링크를 여는 명령은 `xdg-open`이다. 서비스 목록에는 `xdg-desktop-portal`이 보이고, Wayland 문서에는 `xdg-shell`까지 등장한다. 이 중에서 무엇이 창을 띄운 걸까?

## XDG라는 이름은 어디서 왔나

XDG는 **X Desktop Group**에서 왔다. 오늘날 [freedesktop.org](https://www.freedesktop.org/wiki/)로 알려진 프로젝트의 초기 이름이다. X는 당시 유닉스 데스크톱의 기반이던 X Window System에서 왔다. 그 시절부터 서로 다른 데스크톱 환경과 응용 프로그램이 함께 동작하려면 공통으로 정해야 하는 것들이 있었다.

가령 내가 텍스트 편집기를 만들었다고 해 보자. GNOME의 앱 목록에도, KDE의 실행 메뉴에도 내 편집기가 보여야 한다. 파일 관리자에서 텍스트 파일을 열 때도 편집기가 후보로 나와야 한다. 새 데스크톱 환경이 나올 때마다 편집기를 고쳐야 한다면 유지 비용이 금세 커진다.

여기서 합의할 수 있는 가장 작은 단위는 **프로그램의 이름, 실행 방법, 처리할 수 있는 파일 형식을 적는 문서의 형식**이다. 편집기는 이 형식으로 파일을 하나 설치한다. 데스크톱마다 메뉴 모양과 구현이 달라도 같은 파일을 읽을 수 있다. 이 합의가 뒤에서 읽어 볼 Desktop Entry 명세다.

이처럼 여러 프로젝트가 함께 쓰는 규약과 구현에 XDG라는 이름이 남았다. 그래서 Wayland를 쓰는 지금도 XDG가 자주 보인다. 이 이름만으로 X11을 통해 실행되는 프로그램인지 판단할 수는 없다.

| 이름 | 정체 | 답하려는 질문 |
| --- | --- | --- |
| `XDG_CONFIG_HOME` | 환경 변수 | 사용자 설정을 어느 디렉터리에서 찾을까? |
| `xdg-open` | 명령줄 도구 | 이 주소나 파일을 선호하는 앱으로 열려면? |
| `xdg-desktop-portal` | D-Bus로 요청을 받는 서비스 | 앱이 데스크톱에 작업을 부탁하려면? |
| `xdg-shell` | Wayland 확장 프로토콜 | 이 표면을 일반 창이나 팝업으로 쓰려면? |

표의 네 행은 실행 순서가 아니다. 예를 들어 터미널에서 `xdg-open`을 실행하지 않아도 Firefox는 `xdg-shell`을 이용해 창을 만들 수 있다.

## 주소를 열 프로그램은 어떻게 정해질까

먼저 창 배치를 잠시 잊고 종이에 주소 하나만 적어 보자.

```text
https://github.com/login
```

맨 앞의 `https`를 URI의 **스킴(scheme)**이라고 한다. 이 주소를 외부 앱에 넘길 때 데스크톱은 웹페이지의 내용을 읽기 전에도 어느 종류의 앱을 찾을지 결정할 수 있다. 이때 사용하는 연결 이름이 `x-scheme-handler/https`다.

이미 내려받은 HTML 파일에는 `text/html`이라는 콘텐츠 형식을 쓸 수 있다. 반면 위 주소에는 아직 도착하지 않은 응답의 형식을 알 방법이 없다. 그래서 스킴을 파일 형식과 비슷한 모양의 키로 표현하고 기존 앱 연결 체계를 활용한다. `x-scheme-handler/https`는 GitHub 서버가 보내는 HTTP 헤더 값과는 용도가 다르다.

### 1. 앱이 자신을 소개한다

[Desktop Entry 명세](https://specifications.freedesktop.org/desktop-entry-spec/latest/)에 따라 Firefox의 실행 정보를 아래처럼 적을 수 있다. 예제에서는 `firefox`가 실행 경로에 있다고 가정했다.

```ini
[Desktop Entry]
Type=Application
Name=Firefox
Exec=firefox %u
MimeType=text/html;x-scheme-handler/http;x-scheme-handler/https;
```

이 파일을 `firefox.desktop`이라는 이름으로 설치했다고 하자. `MimeType`은 Firefox가 **처리할 수 있는 대상**을 열거한다. `Exec`의 `%u`는 URL 하나가 들어갈 자리다. 여러 URL을 받을 때는 대문자 `%U`를 쓴다. 이 줄은 데스크톱 엔트리 문법으로 해석되므로 셸의 별칭이나 `~` 확장을 기대하면 안 된다.

여기까지는 다른 브라우저도 똑같이 할 수 있다. 처리할 수 있는 앱이 셋이라면 어느 것을 고를까?

### 2. 사용자가 기본 앱을 고른다

[MIME 애플리케이션 연결 명세](https://specifications.freedesktop.org/mime-apps/latest/)에서는 `mimeapps.list`의 기본 앱 목록에 데스크톱 파일의 ID를 기록한다. 이 환경에서 중요한 항목을 추리면 다음과 같다.

```ini
[Default Applications]
x-scheme-handler/https=firefox.desktop
x-scheme-handler/vscode=code-url-handler.desktop
```

두 문서를 나눠 놓은 덕분에 브라우저를 다시 설치하지 않고도 기본 앱을 바꿀 수 있다. 또 같은 컴퓨터를 쓰는 두 사람이 서로 다른 브라우저를 선택할 수 있다.

다음 명령은 창을 열거나 설정을 바꾸지 않는다. 현재 세션에서 어떤 연결이 선택되는지 조회한다.

```sh
xdg-mime query default x-scheme-handler/https
xdg-mime query default x-scheme-handler/vscode
```

이 머신에서는 각각 `firefox.desktop`과 `code-url-handler.desktop`이 나왔다. 이 결과로 확인한 것은 **기본 앱의 ID**다. 실행 파일이 실제로 존재하는지, 브라우저가 정상적으로 뜨는지, 어느 작업 공간에 보일지는 아직 확인하지 않았다.

### 3. 그 파일들은 어디에 있을까

여기서 [XDG Base Directory 명세](https://specifications.freedesktop.org/basedir/latest/)가 필요해진다. 이 명세는 파일의 **용도**에 따라 기본 위치를 나눈다. 아래 경로는 해당 환경 변수가 비어 있거나 설정되지 않았을 때의 기본값이다.

| 변수 | 기본값 | 이 글의 예 |
| --- | --- | --- |
| `XDG_CONFIG_HOME` | `~/.config` | 사용자가 고른 `mimeapps.list` |
| `XDG_DATA_HOME` | `~/.local/share` | 사용자용 `applications/firefox.desktop` |
| `XDG_CACHE_HOME` | `~/.cache` | 지워도 다시 만들 수 있는 캐시 |
| `XDG_STATE_HOME` | `~/.local/state` | 앱이 다음 실행에도 유지할 이력이나 상태 |

내가 선택한 기본 앱은 **설정**이고, 앱을 실행하기 위한 등록 정보는 **데이터**다. 이 구분을 알고 나면 왜 두 파일이 다른 디렉터리에 있는지 이해하기 쉽다.

```sh
config_home=${XDG_CONFIG_HOME:-"$HOME/.config"}
data_home=${XDG_DATA_HOME:-"$HOME/.local/share"}
grep '^x-scheme-handler/https=' "$config_home/mimeapps.list"
grep -E '^(Name|Exec|MimeType)=' "$data_home/applications/firefox.desktop"
```

위 명령은 사용자 파일만 읽는다. 배포판 패키지로 설치했다면 `/usr/share/applications`에서 데스크톱 파일을 찾게 되는 경우가 많다. 사용자 설정, 데스크톱별 설정, 시스템 기본값에 검색 우선순위가 있으므로 파일 하나가 없다는 사실만으로 연결이 깨졌다고 판단할 수 없다.

## 버튼을 누르면 반드시 xdg-open이 실행될까

터미널에서는 [xdg-open](https://man.archlinux.org/man/xdg-open.1.en)을 직접 실행할 수 있다.

```sh
xdg-open https://github.com/
```

이 실험은 실제로 브라우저에 주소를 전달한다. 작업 중인 탭을 건드리고 싶지 않다면 앞의 조회 명령까지만 실행해도 된다.

GUI 앱에는 여러 선택지가 있다. 앱이 직접 브라우저를 지정할 수도 있고, GTK 계열에서 흔히 쓰는 GIO 같은 라이브러리에 맡길 수도 있다. 데스크톱 포털의 [OpenURI 인터페이스](https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.OpenURI.html)를 이용하는 방법도 있다. 라이브러리가 실행 환경에 따라 내부적으로 포털을 호출하기도 한다.

포털이 필요한 이유는 샌드박스 안의 앱을 생각하면 선명해진다. 문서 뷰어에 링크 하나를 여는 기능을 넣으려고 호스트의 임의 실행 파일을 시작할 권한까지 줄 필요가 있을까? 앱이 “이 주소를 열어 달라”는 요청만 세션에 보내고, 데스크톱이 정책과 사용자 선택에 따라 처리하도록 만들 수 있다.

이때 프로세스 사이에서 요청을 전달하는 통신 수단이 **D-Bus**다. `xdg-desktop-portal`은 앱이 호출하는 공통 인터페이스를 제공한다. 앱 선택 창처럼 데스크톱 환경에 맞춰 구현해야 하는 부분에는 GTK나 KDE 등의 백엔드를 사용할 수 있다.

그래서 터미널에서는 링크가 열리는데 특정 앱에서는 실패하는 일이 가능하다. 반대로 어떤 포털 서비스가 실패했다는 로그만 보고 모든 링크가 그 서비스를 거쳤다고 결론 내릴 수도 없다. **실험한 경로와 고장 난 경로가 어디까지 같은지**가 중요하다.

## 이제 Sway는 무엇을 볼까

Firefox가 주소를 받았다. 이미 실행 중인 Firefox가 새 탭을 열었다고 하자. 창 안의 탭 표시줄과 웹페이지를 그리는 주체는 Firefox다. Sway가 보는 것은 그 결과가 담긴 창의 표면이다.

[Wayland](https://wayland.freedesktop.org/docs/html/ch04.html)는 앱과 디스플레이 서버가 주고받는 메시지와 객체를 정의한다. 이 환경에서 서버 역할을 하는 프로그램은 Sway다. 앱들이 제출한 화면 내용을 합쳐 모니터에 표시하는 일을 **합성(compositing)**이라고 한다. Sway는 합성과 함께 창의 배치, 작업 공간, 키보드 포커스도 관리한다.

### 새 탭과 새 창이 갈라지는 지점

기존 창에 새 탭을 표시할 때 Firefox는 바뀐 내용을 그려 기존 표면을 갱신할 수 있다. Sway의 타일을 추가할 이유가 없다. 반대로 일반 창을 하나 더 만들려면 Wayland 클라이언트가 그 창의 역할을 서버와 합의해야 한다.

여기에 다시 XDG가 등장한다. [xdg-shell](https://wayland.app/protocols/xdg-shell)은 데스크톱 앱이 창의 역할과 상태를 표현하는 Wayland 확장이다. 여기서 shell은 터미널에서 실행하는 Bash나 Zsh와 다른 의미로 쓰인다.

네이티브 Wayland 앱이 일반 창 하나를 처음 표시하는 과정을 단순화하면 이렇다.

1. 앱이 `wl_surface`를 만든다. 이 표면에 버퍼와 표시 상태를 연결할 수 있다. 아직 일반 창인지 메뉴인지 정해지지 않았다.
2. 앱은 이 표면에 대해 `xdg_surface`를 얻고 `xdg_toplevel` 역할을 부여한다. 팝업 메뉴처럼 다른 표면에 붙는 창에는 `xdg_popup` 역할을 쓸 수 있다.
3. 앱이 버퍼 없이 처음으로 상태를 커밋한다. Sway는 배치에 맞는 크기와 상태를 `configure` 이벤트로 알린다.
4. 앱은 어떤 설정을 반영하는지 `ack_configure`로 응답하고, 그린 버퍼를 표면에 붙여 커밋한다. 이제 Sway가 이 창을 화면에 합성할 수 있다.

이 과정에서 웹 주소는 필요하지 않다. Sway는 지금 그려지는 내용이 GitHub인지 블로그인지 몰라도 타일의 크기를 정할 수 있다. X11 앱을 XWayland로 실행하면 창을 연결하는 세부 경로가 달라지므로 위 순서는 네이티브 Wayland 창에 한정된다.

### 트리로 보는 작업 공간

Sway의 배치를 트리로 그리면 처음의 현상을 설명할 수 있다. 아래는 출력 장치가 하나이고 두 창이 타일로 배치된 경우다.

```text
root
└── output
    ├── workspace 1:dev     ← 현재 보이는 작업 공간
    │   ├── VS Code
    │   └── Ghostty
    └── workspace 2
        └── Firefox         ← 기존 창 내부의 탭만 바뀜
```

Firefox 안에 탭이 스무 개 있어도 이 트리의 Firefox 노드는 하나일 수 있다. Sway 자체의 탭 레이아웃을 쓰는 경우에는 여러 **창**을 탭처럼 배치하므로 브라우저 내부의 탭과 구분해야 한다.

다음은 `swaymsg`로 Sway에 트리를 요청하고 `jq`로 작업 공간과 창 정보만 뽑는 명령이다. 창을 옮기거나 포커스를 바꾸지 않는다.

```sh
swaymsg -t get_tree | jq -r '
  .. | objects | select(.type == "workspace")
  | .name as $workspace
  | .. | objects
  | select(.app_id != null or .window_properties.class != null)
  | [$workspace, .id, (.app_id // .window_properties.class), .visible]
  | @tsv'
```

출력의 네 열은 작업 공간, Sway 컨테이너 ID, 앱 식별자, 표시 여부다. 일반적으로 네이티브 Wayland 창은 `app_id`를, XWayland 창은 `window_properties.class`를 확인한다.

브라우저 탭을 하나 열기 전후로 Firefox의 컨테이너 ID를 비교해 보자. ID가 같고 탭만 늘었다면 기존 창이 재사용된 것이다. 새 창이 잠깐 생겼다가 사라지는 과정까지 보려면 별도 터미널에서 `swaymsg -m -t subscribe '["window"]'`로 창 이벤트를 관찰할 수 있다. 출력에는 창 제목이 포함될 수 있으니 로그인 중인 로그를 그대로 공개하지 않도록 한다.

## 창을 옮기는 키와 시선을 옮기는 키

내 Sway 설정에는 다음 세 줄이 있다.

```text
set $mod Mod1
bindsym $mod+2 workspace number 2
bindsym $mod+Shift+2 move container to workspace number 2
```

이 설정에서 `Mod1`은 Alt다. **Alt+2**는 내가 보는 작업 공간을 바꾼다. **Alt+Shift+2**는 현재 선택한 컨테이너를 2번 작업 공간으로 보낸다. Firefox 창을 옮기면 그 창 안의 브라우저 탭도 모두 따라간다. GitHub 탭 하나만 옮기고 싶다면 먼저 Firefox에서 그 탭을 별도 창으로 분리해야 한다.

한편 `Alt+Right`에 [Sway의 focus right](https://man.archlinux.org/man/sway.5.en)를 연결해 두면 오른쪽 창으로 포커스가 간다. 그다음 아래 화살표가 문서를 스크롤할지 파일 목록의 다음 항목을 선택할지는 앱 내부의 포커스와 키 처리 방식에 달려 있다. Obsidian 창의 테두리가 바뀌었는데 본문을 한 번 클릭해야 스크롤되는 현상도 이 두 단계를 나눠 살펴볼 수 있다.

## GitHub에서 VS Code로 돌아오는 길

처음의 로그인 버튼으로 돌아가 보자. 브라우저를 통해 VS Code로 복귀하는 방식에서는 서로 다른 스킴에 대한 앱 연결이 두 번 쓰일 수 있다.

```text
VS Code ── https://… ──▶ Firefox
                         │
                         │ GitHub에서 권한 확인
                         ▼
VS Code ◀── vscode://… ─ 브라우저의 외부 앱 열기
```

앞에서 본 `code-url-handler.desktop`에는 다음과 같은 실행 항목이 있다. 예제에서는 실행 경로를 줄였다.

```ini
Exec=code --open-url %U
MimeType=x-scheme-handler/vscode;
```

첫 번째 연결이 정상이라도 두 번째 연결은 누락될 수 있다. GitHub 승인 화면까지 도착했다면 우선 첫 번째 구간은 통과했다. 반대로 **GitHub 웹페이지 안에서 승인 버튼 자체가 비활성화되어 있다면**, 아직 VS Code로 돌아가는 링크를 처리할 단계에 이르지 않았을 수 있다. 이때는 페이지의 안내 문구와 로그인 상태, 브라우저 지원 여부부터 확인하는 편이 합리적이다.

또 하나의 차이는 VM에서 드러난다. GitHub CLI의 [기기 인증 방식](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps#device-flow)에서는 터미널 쪽 프로그램이 승인 결과를 서버에 주기적으로 묻는다. 그래서 VM에 표시된 코드를 호스트 브라우저에 입력할 수 있다. 반면 호스트의 브라우저가 `vscode://` 주소를 열면 일반적으로 호스트에 등록된 앱을 찾는다. VM 안의 VS Code까지 자동으로 연결되리라고 기대하기 어렵다. 실제 로그인 방식에 따라 로컬 HTTP 주소 등 다른 복귀 경로를 쓰기도 한다.

## 다음에 링크가 열리지 않는다면

처음부터 설정을 바꾸기보다 마지막으로 확인된 동작을 기준으로 범위를 좁히는 편이 빠르다.

| 관찰한 현상 | 다음에 확인할 것 |
| --- | --- |
| 아무 창도 나타나지 않는다 | 다른 작업 공간의 기존 브라우저 탭과 Sway 트리 |
| 기본 앱이 예상과 다르다 | `xdg-mime query default x-scheme-handler/https`와 해당 데스크톱 엔트리 |
| 터미널에서는 열리고 특정 앱에서만 실패한다 | 그 앱의 외부 링크 설정, 확인 대화상자, 실제 사용한 포털 경로 |
| 승인을 마쳤는데 편집기가 계속 기다린다 | 브라우저의 외부 앱 열기 안내, 복귀 스킴, 브라우저와 편집기가 실행 중인 OS |

내 환경에서는 다른 작업 공간에 열린 탭, GTK 포털 서비스의 실패 기록, 누락된 VS Code 스킴 등록을 모두 확인했다. 이 가운데 원래 버튼을 눌렀을 때 어떤 경로가 실행됐는지는 별도의 추적 없이는 확정할 수 없다. 다만 처음에 던진 질문에는 답할 수 있다.

**링크가 열렸다는 사실은 브라우저가 확인해 주고, 창이 새로 생겼다는 사실은 Sway의 트리가 확인해 준다.** 두 사실을 따로 관찰하면, 이미 잘 열려 있던 탭 하나를 찾기 위해 데스크톱 전체를 다시 설정할 필요가 없어진다.
