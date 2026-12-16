---
title: "Sway에서 링크를 눌렀는데 창이 뜨지 않았다 — XDG와 Wayland의 역할"
slug: "xdg-wayland-sway"
pubDate: 2026-12-16T00:00:00+09:00
description: "VS Code에서 연 GitHub 링크가 Firefox의 기존 창에 나타나기까지, 기본 앱 선택, Firefox의 프로세스 간 전달, Sway의 창 배치를 실행 순서대로 살펴봅니다."
author: "Tae Shim"
image:
  url: "/images/xdg-wayland-sway.svg"
  alt: "1번 작업 공간에서 링크를 눌렀지만 2번 작업 공간의 Firefox 창 안에 탭만 하나 늘어난 상황"
tags: ["linux", "xdg", "wayland", "sway", "desktop"]
---

Sway의 1번 작업 공간에서 VS Code의 **Continue with GitHub**를 눌렀습니다. 눈앞에 브라우저 창이 나타나지 않아 터미널에서도 GitHub 주소를 열어 봤습니다. 화면 배치는 그대로였고, 2번 작업 공간으로 넘어가 보니 기존 Firefox 창에 GitHub 탭이 열려 있었습니다.

이 상황에서는 데스크톱이 URL을 처리할 앱을 고르고, Firefox가 탭을 열 위치를 정합니다. Sway는 Firefox가 보낸 화면을 합성하고 최상위 창을 작업 공간에 배치합니다. **Firefox가 기존 창에 탭을 추가하면 Sway가 배치할 최상위 창이 추가되지 않습니다.**

```text
VS Code에서 GitHub URL 열기 요청
    ├─ xdg-open(명령) 또는 GIO(라이브러리)를 통한 실행
    └─ D-Bus로 데스크톱 포털에 OpenURI 요청
          ↓
데스크톱의 앱 선택 및 실행
    기본 앱 설정(mimeapps.list) → 앱 등록 정보(firefox.desktop)
          ↓
Firefox가 URL 처리
    ├─ 기존 창에 탭 추가 → Wayland로 기존 표면 갱신
    └─ 새 창 열기       → Wayland의 xdg-shell로 최상위 창 생성
          ↓
Sway가 창을 배치하고, 보이는 표면을 합성해 출력
```

위 그림은 가능한 실행 경로를 그린 것입니다. 라이브러리가 내부적으로 포털을 호출할 수도 있습니다. 당시 VS Code가 사용한 경로는 호출 추적 자료가 없어 확인되지 않았습니다. 아래에서는 로그인 요청과 같은 `https` 스킴을 가진 공개 주소 `https://github.com/`을 예제로 사용합니다.

## 데스크톱이 Firefox를 고르는 과정

터미널에서 `xdg-open https://github.com/`을 실행하면, 명령줄 도구인 `xdg-open`이 현재 데스크톱 환경에 맞는 열기 경로에 URL을 맡깁니다. GIO는 앱이 같은 종류의 요청을 보낼 때 사용할 수 있는 라이브러리입니다. 포털 경로에서는 앱이나 라이브러리가 프로세스 간 통신(IPC) 체계인 D-Bus의 사용자 세션 버스를 통해 `OpenURI`를 호출합니다. 사용자 세션에서 실행되는 `xdg-desktop-portal` 서비스는 이 요청을 받아 처리하며, 필요하면 사용자에게 앱을 고르게 합니다. [xdg-open 매뉴얼](https://man.archlinux.org/man/xdg-open.1.en) · [GIO 기본 앱 실행 API](https://docs.gtk.org/gio/type_func.AppInfo.launch_default_for_uri.html) · [XDG Desktop Portal의 OpenURI 명세](https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.OpenURI.html)

예제에서 기본 앱을 사용하는 실행 경로는 URL의 스킴인 `https`를 `x-scheme-handler/https`라는 앱 연결 키로 조회합니다. freedesktop.org의 MIME 앱 연결 명세에 따르면 `mimeapps.list`는 이 키에 대한 기본 앱을 데스크톱 엔트리 ID로 지정할 수 있는 텍스트 설정 파일입니다. 다음 설정은 HTTPS 링크의 기본 앱으로 `firefox.desktop`을 선택합니다. [MIME 애플리케이션 연결 명세](https://specifications.freedesktop.org/mime-apps/latest/)

```ini
[Default Applications]
x-scheme-handler/https=firefox.desktop
```

선택된 `firefox.desktop`은 앱의 실행 방법과 지원 대상을 기록하는 텍스트 파일입니다. 아래는 명령줄로 실행하는 데스크톱 엔트리의 예입니다. 실행을 맡은 구성 요소는 `Exec`의 `%u` 자리에 URL 하나를 넣어 Firefox를 시작합니다. `MimeType`은 Firefox가 처리할 수 있는 대상을 선언합니다. [Desktop Entry 명세의 Exec 키](https://specifications.freedesktop.org/desktop-entry-spec/latest/exec-variables.html)

```ini
[Desktop Entry]
Type=Application
Name=Firefox
Exec=firefox %u
MimeType=text/html;x-scheme-handler/http;x-scheme-handler/https;
```

당시 환경에서 `xdg-mime query default x-scheme-handler/https`는 `firefox.desktop`을 반환했습니다. 이 명령으로 확인한 값은 기본 앱 ID입니다. 사용자 설정은 보통 `~/.config/mimeapps.list`에 있고, 앱 등록 파일은 사용자 데이터 디렉터리인 `~/.local/share/applications/`나 시스템의 `/usr/share/applications/` 등에 있습니다. 이 경로들의 기본값을 정하는 것이 XDG Base Directory 명세입니다. **XDG**는 freedesktop.org의 초기 이름인 X Desktop Group에서 유래했습니다. [freedesktop.org](https://www.freedesktop.org/wiki/) · [XDG Base Directory 명세](https://specifications.freedesktop.org/basedir/latest/)

## 새 Firefox 프로세스가 기존 Firefox에 URL을 전달하는 과정

위 `Exec` 예를 적용하면 데스크톱은 `firefox https://github.com/`을 실행합니다. 이미 같은 프로필로 Firefox가 실행 중이라면 새 프로세스는 시작 과정에서 기존 인스턴스에 명령줄 인수를 넘길 수 있습니다. 여기서 프로필은 Firefox가 설정과 브라우징 데이터를 저장하는 단위입니다.

Mozilla의 Linux용 D-Bus 원격 실행 구현에서 두 Firefox 프로세스는 다음과 같이 동작합니다.

1. 기존 Firefox는 앱 이름과 프로필로 정해지는 이름을 세션 D-Bus에 등록하고 요청을 기다립니다.
2. 새 Firefox 프로세스는 사용할 프로필을 고른 뒤 같은 규칙으로 대상 이름을 계산합니다. 그 이름으로 기존 프로세스의 `OpenURL` 메서드를 호출해 URL이 들어 있는 명령줄 인수를 보냅니다.
3. 기존 프로세스는 받은 인수를 명령줄 요청으로 처리해 브라우저에서 URL을 엽니다. D-Bus 호출이 성공하면 새 프로세스는 시작을 마치기 전에 종료합니다. 이 성공 응답은 인수 전달을 확인해 주며, 웹페이지 로딩 완료는 Firefox에서 별도로 진행됩니다.

이 흐름은 명령줄 실행과 Firefox의 D-Bus 원격 전달을 사용하는 경우에 해당합니다. 포털의 `OpenURI`는 데스크톱에 URL 처리를 맡기는 호출이고, Firefox의 `OpenURL`은 Firefox 인스턴스끼리 명령줄을 넘기는 호출입니다. 두 호출 모두 세션 버스를 사용할 수 있으며 각 호출의 수신자는 다릅니다. [Mozilla의 D-Bus 클라이언트](https://searchfox.org/firefox-main/source/toolkit/components/remote/nsDBusRemoteClient.cpp) · [D-Bus 서버](https://searchfox.org/firefox-main/source/toolkit/components/remote/nsDBusRemoteServer.cpp) · [Firefox 시작 코드](https://searchfox.org/firefox-main/source/toolkit/xre/nsAppRunner.cpp)

## Firefox가 기존 창을 갱신하면 Sway는 무엇을 받는가

2번 작업 공간의 Firefox가 받은 URL을 새 탭으로 열면 Firefox 내부에서 탭 상태와 표시할 페이지가 바뀝니다. Firefox가 창을 다시 그릴 때는 그 결과를 기존 Wayland 표면에 제출합니다. Wayland는 앱과 디스플레이 서버가 객체와 메시지를 주고받는 프로토콜입니다. Sway 세션에서 디스플레이 서버 역할을 하는 프로세스는 Sway입니다. Sway는 창의 작업 공간과 위치를 관리하고, 현재 보이는 표면들을 합성해 모니터에 출력합니다. [Wayland 아키텍처](https://wayland.freedesktop.org/docs/html/ch04.html) · [Sway 매뉴얼](https://man.archlinux.org/man/sway.1.en)

링크를 열기 전후의 창 트리를 단순화하면 다음과 같습니다. Firefox 노드 아래의 탭은 Firefox 내부 상태이므로 Sway 트리에는 나타나지 않습니다.

```text
출력 장치
├── 작업 공간 1
│   ├── VS Code
│   └── Ghostty
└── 작업 공간 2
    └── Firefox
```

링크 클릭으로 최상위 창이 늘어나지 않았으므로 Sway가 새 타일을 배치할 일이 없습니다. 그래서 1번 작업 공간에서 새 창이 보이지 않아도 2번 작업 공간의 Firefox 안에는 새 탭이 있을 수 있습니다. 창 제목이나 포커스는 별도로 바뀔 수 있습니다.

## 같은 주소를 새 창으로 열면 무엇이 달라지는가

기존 Firefox에서 같은 주소를 **새 창**으로 열면 브라우저 프로세스를 재사용하면서도 창을 하나 추가할 수 있습니다. 네이티브 Wayland에서 일반 창의 역할을 표현하는 확장 프로토콜이 `xdg-shell`입니다. Firefox는 새 `wl_surface`에 대응하는 `xdg_surface`를 얻고 `xdg_toplevel`을 생성합니다. [xdg-shell 프로토콜 명세](https://wayland.app/protocols/xdg-shell)

Firefox가 버퍼 없이 표면을 처음 커밋하면 Sway는 `configure` 이벤트로 창의 초기 상태를 알려 줍니다. Firefox는 `ack_configure`로 응답하고, 그린 버퍼를 표면에 붙여 커밋합니다. 이제 Sway는 새 창을 표시 가능한 상태로 만들어 배치 규칙에 따라 작업 공간에 놓을 수 있습니다. 새 창이 타일로 배치되면 기존 타일의 크기도 달라질 수 있습니다. Firefox를 XWayland로 실행하면 이 창 생성 절차는 X11 호환 경로를 따릅니다. [xdg-shell의 표면 매핑 절차](https://wayland.app/protocols/xdg-shell#xdg_surface)

## Sway에서 탭 열기와 창 열기를 확인하는 방법

Sway 세션의 터미널에서 다음 명령을 실행하면 Sway가 관리하는 창의 작업 공간, 컨테이너 ID, 앱 식별자를 읽을 수 있습니다. `swaymsg`는 Sway의 IPC로 창 트리를 요청하고, `jq`는 창에 해당하는 항목만 출력합니다. [Sway IPC 매뉴얼](https://man.archlinux.org/man/sway-ipc.7.en)

```sh
swaymsg -t get_tree | jq -r '
  .. | objects | select(.type == "workspace")
  | .name as $workspace
  | .. | objects
  | select(.app_id != null or .window_properties.class != null)
  | [$workspace, .id, (.app_id // .window_properties.class)]
  | @tsv'
```

먼저 Firefox에서 주소를 기존 창의 새 탭으로 연 다음 다시 조회합니다. Firefox의 기존 컨테이너 ID가 그대로이고 Firefox 행이 추가되지 않는 것이 예상 결과입니다. 같은 주소를 별도의 일반 창으로 열고 조회하면 새 컨테이너 ID가 하나 더 나타납니다. 두 결과를 비교하면 URL을 받아 처리한 앱이 같아도 Sway가 배치하는 창의 수는 Firefox가 선택한 열기 방식에 따라 달라진다는 것을 확인할 수 있습니다.
