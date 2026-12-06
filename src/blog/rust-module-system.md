---
title: "Rust의 모듈 시스템 이해하기: mod, pub, use가 코드를 연결하는 방식"
slug: "rust-module-system"
pubDate: 2026-12-06
description: "Rust Book 7장을 따라 Cargo의 크레이트 루트에서 모듈 트리, 이름 해석, 공개 범위와 재공개까지 연결합니다. mod와 pub mod의 차이, 파일 분리와 use의 역할을 컴파일 예제로 살펴봅니다."
author: "Tae Shim"
image:
  url: "/images/rust-module-system.svg"
  alt: "크레이트 루트 아래 network와 client가 구성되고 use가 기존 client를 참조하는 Rust 모듈 구조"
tags: ["rust", "cargo", "modules"]
---

Rust의 `pub`는 접근 제한자에 해당하는 **가시성 지정자(visibility modifier)**입니다. 따라서 `mod network;`와 `pub mod network;`는 모두 `network` 모듈을 선언하지만, 다른 코드가 그 모듈에 접근할 수 있는 범위가 다릅니다.

다만 이 차이를 이해하려면 먼저 모듈이 어디에 만들어지는지 알아야 합니다. Rust에서 접근 가능 여부는 **항목을 선언한 모듈과 그 항목을 사용하는 모듈의 관계**에 따라 결정되기 때문입니다.

이 글은 Rust 공식 학습서인 *The Rust Programming Language*, 흔히 Rust Book이라고 부르는 책의 7장을 중심으로 설명합니다. 이 장에서는 크레이트에서 시작해 모듈, 경로, 공개 범위, `use`, 파일 분리 순서로 개념을 연결하고 있습니다. 세부적인 가시성 규칙은 언어 규칙을 정리한 *Rust Reference*로 보완합니다. 예제는 Rust 2024 에디션을 기준으로 합니다.

먼저 코드를 담는 가장 바깥 단위부터 살펴보겠습니다.

Cargo 프로젝트의 `Cargo.toml`은 **패키지(package)**를 정의합니다. 패키지에는 Rust 컴파일러가 컴파일하는 단위인 **크레이트(crate)**가 하나 이상 들어 있습니다. 일반적인 프로젝트에서 Cargo는 `src/main.rs`를 바이너리 크레이트의 시작 파일로, `src/lib.rs`를 라이브러리 크레이트의 시작 파일로 인식합니다. 이 시작 파일을 **크레이트 루트(crate root)**라고 합니다. [Rust Book: Packages and Crates](https://doc.rust-lang.org/book/ch07-01-packages-and-crates.html)

예를 들어 다음 프로젝트에는 `main.rs`에서 시작하는 바이너리 크레이트가 있습니다.

```text
module_demo/
├── Cargo.toml
└── src/
    └── main.rs
```

Cargo는 크레이트 루트를 컴파일러에 전달합니다. 컴파일러는 그 루트에 작성된 코드와 모듈 선언을 바탕으로 크레이트 내부 구조를 구성합니다.

여기서 중요한 구조가 **모듈 트리(module tree)**입니다. 모듈 트리는 코드가 어떤 모듈에 속하는지 나타내는 계층입니다. 빌드 순서나 함수 호출 순서를 나타내는 트리는 아닙니다.

다음 코드는 파일 하나에 모듈을 정의합니다.

```rust
// src/main.rs

mod network {
    pub mod client {
        pub fn connect() {
            println!("connected");
        }
    }
}

fn main() {
    crate::network::client::connect();
}
```

`mod network { ... }`는 현재 위치에 `network`라는 모듈을 정의합니다. 그 안의 `pub mod client { ... }`는 `network`의 자식 모듈인 `client`를 정의합니다.

그 결과 다음과 같은 이름의 계층이 생깁니다.

```text
crate
├── network
│   └── client
│       └── connect
└── main
```

`crate`는 크레이트의 루트 모듈을 나타냅니다. `network`와 `client`는 모듈이고, `connect`와 `main`은 함수입니다. 함수나 구조체, 모듈처럼 Rust 코드에서 선언하는 구성 요소를 **항목(item)**이라고 합니다. 모듈은 이러한 항목을 담으며, 다른 모듈도 담을 수 있습니다. [Rust Book: Control Scope and Privacy with Modules](https://doc.rust-lang.org/book/ch07-02-defining-modules-to-control-scope-and-privacy.html)

이제 `main`에 작성한 호출을 읽을 수 있습니다.

```rust
crate::network::client::connect();
```

컴파일러는 `crate`에서 시작해 `network`, `client`, `connect`라는 이름을 해석하여 호출할 함수를 결정합니다. 이처럼 소스 코드의 이름이 어떤 항목을 가리키는지 결정하는 과정을 **이름 해석(name resolution)**이라고 합니다.

따라서 모듈의 항목에는 이름으로 접근합니다. 다만 실행 중에 문자열 `"network"`로 파일을 검색하는 방식은 아닙니다. 이 경로는 컴파일할 때 해석되고, 실행할 때에는 결정된 함수를 호출합니다.

Rust의 경로는 `::`로 구분합니다. 시작점으로는 다음 표현을 사용할 수 있습니다.

| 표현 | 경로의 시작점 |
|---|---|
| `crate::` | 현재 크레이트의 루트 모듈 |
| `self::` | 현재 모듈 |
| `super::` | 현재 모듈의 부모 |
| `std::` 등 외부 크레이트 이름 | 사용 가능한 외부 크레이트 |

이러한 경로는 함수뿐 아니라 모듈이나 타입 등을 가리키는 데에도 사용합니다. [Rust Reference: Paths](https://doc.rust-lang.org/reference/paths.html)

경로가 어떤 항목을 가리키는지와, 그 위치에서 해당 항목에 접근할 수 있는지는 구분해야 합니다. 앞의 예제에서 `network`에는 `pub`가 없는데도 `main`이 접근할 수 있었습니다. 이것이 Rust의 비공개 규칙을 이해하는 출발점입니다.

Rust에서는 **비공개 항목을 그 항목이 선언된 모듈과 그 모듈의 하위 모듈에서 사용할 수 있습니다.**

다음 코드에서 `network`가 선언된 위치는 크레이트 루트입니다.

```rust
mod network {
    pub fn connect() {}
}

fn main() {
    network::connect();
}
```

`network`는 루트에 속한 비공개 항목입니다. `main`도 루트에 있으므로 `network`에 접근할 수 있습니다. 그리고 `connect`는 `pub`이므로 `network` 바깥에 있는 `main`이 호출할 수 있습니다.

따라서 “`mod network`는 비공개이므로 `network` 내부에서만 사용할 수 있다”라는 해석은 정확하지 않습니다. **`network`라는 모듈 항목이 선언된 곳은 부모인 루트**입니다.

반면 다음 코드는 컴파일되지 않습니다.

```rust
mod network {
    fn connect() {}
}

fn main() {
    network::connect(); // 오류: connect는 비공개 함수
}
```

이번에는 `connect`가 비공개입니다. `connect`를 선언한 모듈은 `network`이므로, 그 함수는 `network`와 그 하위 모듈에서 접근할 수 있습니다. 부모인 루트의 `main`은 그 범위에 들어가지 않습니다.

**부모는 자신이 선언한 자식 모듈에 접근할 수 있지만, 그 자식 안의 비공개 항목까지 자동으로 사용할 수는 없습니다.** Rust Book의 경로와 공개 범위 설명도 이 구분을 중심으로 전개됩니다. [Rust Book: Paths for Referring to an Item in the Module Tree](https://doc.rust-lang.org/book/ch07-03-paths-for-referring-to-an-item-in-the-module-tree.html)

이 규칙을 중첩 모듈에 적용해 보겠습니다.

```rust
mod network {
    mod client {
        pub fn connect() {}
    }
}

fn main() {
    crate::network::client::connect();
    // 오류: client는 비공개 모듈
}
```

각 이름의 선언 위치를 따라가면 실패 이유가 분명해집니다.

| 항목 | 선언된 모듈 | 루트의 `main`에서 접근 |
|---|---|---|
| `network` | 루트 | 가능 |
| `client` | `network` | 비공개이므로 불가능 |
| `connect` | `client` | `pub`이지만 앞의 `client` 경로에서 막힘 |

`client`를 `pub mod client`로 바꾸면 `main`에서 위 경로를 사용할 수 있습니다.

```rust
mod network {
    pub mod client {
        pub fn connect() {}
    }
}
```

이때 `pub mod client`는 **`client` 모듈 자체를 공개**합니다. 그 안에 있는 함수를 일괄적으로 공개하지는 않습니다. `connect`도 다른 모듈에서 호출하려면 자체적으로 필요한 가시성을 가져야 합니다.

같은 원리로 `pub mod network`로 바꾸어도 그 안의 `fn connect()`가 자동으로 공개되지는 않습니다. 모듈과 그 안의 항목은 각각 가시성을 갖습니다.

또한 공개 경로가 외부 크레이트까지 도달하는지는 상위 모듈의 가시성에 따라 달라집니다. 라이브러리의 원래 경로인 `module_demo::network::client::connect`를 외부에 제공하려면, 그 경로를 이루는 모듈들과 함수가 외부에서 접근 가능해야 합니다. [Rust Reference: Visibility and privacy](https://doc.rust-lang.org/reference/visibility-and-privacy.html)

지금까지는 모든 모듈을 한 파일에 작성했습니다. Rust에서 모듈과 파일의 관계를 이해하려면, 이 상태에서 코드를 파일로 옮기는 편이 명확합니다.

원래 코드는 다음과 같습니다.

```rust
mod network {
    pub mod client {
        pub fn connect() {
            println!("connected");
        }
    }
}
```

`network`의 본문을 별도 파일로 옮기면 루트에는 다음 선언만 남습니다.

```rust
// src/main.rs

mod network;

fn main() {
    crate::network::client::connect();
}
```

```rust
// src/network.rs

pub mod client {
    pub fn connect() {
        println!("connected");
    }
}
```

`mod network;`는 `network` 모듈을 선언하면서 본문을 외부 파일에서 읽도록 합니다. 기본 파일 탐색 규칙에 따라 컴파일러는 이 위치에서 `src/network.rs` 또는 `src/network/mod.rs`를 찾습니다. 같은 모듈에 대해 두 파일을 동시에 제공하면 오류입니다.

이 변경으로 모듈 트리는 바뀌지 않습니다. 함수의 경로도 여전히 `crate::network::client::connect`입니다.

이어서 `client`도 파일로 분리할 수 있습니다.

```text
src/
├── main.rs
├── network.rs
└── network/
    └── client.rs
```

```rust
// src/network.rs

pub mod client;
```

```rust
// src/network/client.rs

pub fn connect() {
    println!("connected");
}
```

컴파일러가 루트에서 `mod network;`를 만나면 `network`의 본문을 찾고, 그 안에서 `pub mod client;`를 만나면 `client`의 본문을 찾습니다. 선언 위치가 부모·자식 관계를 정하고, 기본 파일 배치 규칙이 각 본문의 위치를 정합니다.

따라서 `client.rs` 안에 다시 `mod client { ... }`를 감쌀 필요가 없습니다. 그 파일의 내용 자체가 이미 `client` 모듈의 본문입니다. 다시 감싸면 `client` 안에 또 다른 `client` 모듈을 만드는 셈입니다. [Rust Book: Separating Modules into Different Files](https://doc.rust-lang.org/book/ch07-05-separating-modules-into-different-files.html)

이 관계는 파일 이름과 모듈 이름의 관계에도 적용됩니다.

일반적인 배치에서는 모듈 이름과 파일 이름이 대응합니다. 하지만 모듈 이름을 선언하는 것은 `mod network`입니다. 파일 이름은 컴파일러가 그 본문을 찾는 규칙에 사용됩니다.

이를 보여 주는 문법이 `#[path]`입니다.

```rust
// src/main.rs

#[path = "transport.rs"]
mod network;
```

이 경우 컴파일러는 `src/transport.rs`를 읽지만, 모듈의 이름은 여전히 `network`입니다. 코드에서는 `crate::network::...`로 접근합니다.

보통은 기본 배치를 사용하는 편이 읽기 쉽습니다. 이 예제의 의미는 **모듈의 논리적 이름과 소스 파일의 물리적 위치를 구분할 수 있다**는 데 있습니다. 파일 하나에 여러 인라인 모듈을 작성할 수 있는 것도 같은 이유입니다. [Rust Reference: Modules](https://doc.rust-lang.org/reference/items/modules.html)

이제 `mod` 선언과 모듈의 사용을 구분할 수 있습니다.

앞에서 만든 `network::client`를 다른 곳에서 사용하려면, 이미 선언된 항목의 경로를 적으면 됩니다.

```rust
fn main() {
    crate::network::client::connect();
}
```

이 코드는 함수 호출이며, 모듈을 새로 선언하지 않습니다.

경로가 길면 `use`로 현재 스코프에 이름을 도입할 수 있습니다. **스코프(scope)**는 해당 이름을 사용할 수 있는 코드의 범위입니다.

```rust
use crate::network::client;

fn main() {
    client::connect();
}
```

이 `use`는 기존의 `crate::network::client`를 현재 모듈에서 `client`라는 이름으로 가리키게 합니다. `client` 모듈을 새로 만들거나 원래 모듈을 이동시키지는 않습니다.

함수 자체를 가져오는 것도 가능합니다.

```rust
use crate::network::client::connect;

fn main() {
    connect();
}
```

세 호출은 동일한 함수를 가리킵니다.

```rust
crate::network::client::connect();
client::connect();  // client를 use한 스코프
connect();          // connect를 use한 스코프
```

`use`는 접근 권한을 추가하지 않습니다. 원래 경로로 접근할 수 없는 비공개 항목은 `use`로도 가져올 수 없습니다. Rust Book에서는 `use`를 긴 경로의 반복을 줄이는 수단으로 설명하며, 일반 경로와 마찬가지로 가시성 검사를 받는다고 명시하고 있습니다. [Rust Book: Bringing Paths into Scope with the use Keyword](https://doc.rust-lang.org/book/ch07-04-bringing-paths-into-scope-with-the-use-keyword.html)

이 차이를 놓치면 모듈을 사용할 때마다 `mod`를 작성하기 쉽습니다.

예를 들어 다음 구조에서 `app`이 `client`를 사용한다고 가정하겠습니다. 루트에서 `mod app;`로 `app` 모듈을 연결한 상태입니다.

```text
crate
├── network
│   └── client
└── app
```

`app.rs`에서는 기존 경로를 참조해야 합니다.

```rust
// src/app.rs

use crate::network::client;

pub fn run() {
    client::connect();
}
```

여기에 `mod client;`를 작성하면 의미가 달라집니다. 컴파일러는 `app`의 자식인 **새로운 `crate::app::client` 모듈**을 선언한 것으로 해석하고, 기본 규칙에 따라 `src/app/client.rs` 등을 찾습니다.

기존 `crate::network::client`를 사용하는 선언이 아닙니다. Rust Book이 모듈 파일을 트리에 한 번 연결한 뒤 다른 위치에서는 경로로 참조하라고 설명하는 이유가 여기에 있습니다. [Rust Book: Separating Modules into Different Files](https://doc.rust-lang.org/book/ch07-05-separating-modules-into-different-files.html)

C++의 `#include`에 익숙하다면 이 구분이 특히 중요합니다. `mod`는 호출할 때마다 헤더를 삽입하는 용도로 작성하지 않습니다. Rust에서는 모듈이 트리 안의 위치를 갖고, 다른 코드는 그 위치의 이름을 참조합니다.

또 하나 구분해야 할 것은 **접근 가능성**과 **짧은 이름의 사용 가능성**입니다.

```rust
use std::collections::VecDeque;

mod worker {
    pub fn run() {
        let queue: VecDeque<i32> = VecDeque::new();
        // 오류: 이 모듈에는 VecDeque라는 이름을 가져오지 않음
    }
}
```

`VecDeque`는 공개 타입이므로 `worker`에서도 접근할 수 있습니다. 그러나 부모의 `use`로 도입한 짧은 이름이 자식 모듈의 스코프에 자동으로 들어오지는 않습니다.

다음처럼 `worker` 안에서 가져오면 됩니다.

```rust
mod worker {
    use std::collections::VecDeque;

    pub fn run() {
        let queue: VecDeque<i32> = VecDeque::new();
        println!("{}", queue.len());
    }
}
```

첫 번째 코드는 접근 권한 부족이 아니라 이름을 해석하지 못해서 실패합니다. 경로를 정확하게 적는 것과 짧은 이름을 준비하는 것이 별개의 작업임을 보여 줍니다. [Rust Book: Bringing Paths into Scope with the use Keyword](https://doc.rust-lang.org/book/ch07-04-bringing-paths-into-scope-with-the-use-keyword.html)

`pub use`는 이 이름 도입 기능에 공개 범위를 더한 것입니다. 기존 항목을 다른 경로에서도 공개하는 것을 **재공개(re-export)**라고 합니다.

예를 들어 라이브러리를 다음처럼 정의할 수 있습니다.

```rust
// src/lib.rs

mod network {
    pub mod client {
        pub fn connect() {}
    }
}

pub use crate::network::client;
```

여기서 실제 `client` 모듈은 `network` 안에 정의되어 있습니다. 하지만 루트의 `pub use`가 공개된 `client` 이름을 제공하므로 외부 크레이트에서는 다음 경로를 사용할 수 있습니다.

```rust
module_demo::client::connect();
```

반면 원래 정의 경로를 사용하는 다음 코드는 실패합니다.

```rust
module_demo::network::client::connect();
// 오류: network는 비공개 모듈
```

`pub use`는 비공개 함수의 접근 제한을 무시하는 기능이 아닙니다. 이 예제에서는 `client`와 `connect`가 공개 항목이고, 라이브러리 내부에서 접근 가능한 `client`를 루트의 공개 이름으로 다시 제공했습니다.

모듈의 정의 위치를 유지하면서 외부에 제공할 경로를 구성할 수 있으므로, 내부 파일 구조와 라이브러리의 공개 API를 다르게 설계할 수 있습니다. [Rust Reference: Use declarations](https://doc.rust-lang.org/reference/items/use-declarations.html)

외부 공개가 필요하지 않은 경우에는 가시성을 더 좁게 지정할 수 있습니다.

| 선언 | 해당 항목의 가시성 |
|---|---|
| `mod client;` | 선언을 포함하는 모듈과 그 하위 모듈 |
| `pub(super) mod client;` | 선언을 포함하는 모듈의 부모와 그 하위 모듈 |
| `pub(crate) mod client;` | 현재 크레이트 내부 |
| `pub mod client;` | 공개 항목으로 지정 |

이 표는 각 항목 자체에 설정하는 범위입니다. 실제 경로로 접근할 때에는 상위 모듈의 가시성도 충족해야 합니다. `pub(crate)`는 “다른 내부 모듈에서는 사용하되 외부 크레이트에 공개할 필요는 없다”는 의도를 표현할 때 유용합니다. [Rust Reference: Visibility and privacy](https://doc.rust-lang.org/reference/visibility-and-privacy.html)

마지막으로 크레이트 경계까지 적용해 보겠습니다.

```text
module_demo/
├── Cargo.toml
└── src/
    ├── lib.rs
    ├── main.rs
    └── network.rs
```

이 패키지에는 두 크레이트가 있습니다. 라이브러리는 `lib.rs`에서 시작하고, 실행 프로그램은 `main.rs`에서 시작합니다. 두 크레이트는 각각 자신의 루트와 모듈 트리를 갖습니다. [Rust Book: Packages and Crates](https://doc.rust-lang.org/book/ch07-01-packages-and-crates.html)

라이브러리에서 모듈을 공개했다면:

```rust
// src/lib.rs

pub mod network;
```

```rust
// src/network.rs

pub fn connect() {}
```

같은 패키지의 바이너리에서는 라이브러리 크레이트 이름으로 접근합니다.

```rust
// src/main.rs

fn main() {
    module_demo::network::connect();
}
```

여기서 `main.rs`의 `crate::`는 바이너리 자신의 루트를 뜻합니다. 라이브러리 루트를 가리키지 않습니다. 따라서 라이브러리의 모듈을 사용하려고 `main.rs`에 다시 `mod network;`를 작성할 필요가 없습니다.

이를 직접 만든 `prelude`에 적용하면 각 선언의 역할이 드러납니다. 다음은 바이너리 크레이트 안에서 공통 import를 모으는 예제입니다.

```rust
// src/main.rs

mod prelude;

use crate::prelude::*;

fn main() {
    let queue: VecDeque<i32> = VecDeque::new();
    println!("{}", queue.len());
}
```

```rust
// src/prelude.rs

pub use std::collections::VecDeque;
```

`mod prelude;`는 루트 아래에 `prelude` 모듈을 구성합니다. `pub use`는 그 모듈에서 `VecDeque` 이름을 재공개합니다. 루트의 `use crate::prelude::*;`는 공개된 이름을 가져와 `main`에서 사용할 수 있게 합니다.

이 경우 루트가 자신의 자식 모듈을 사용하는 것이므로 `pub mod prelude;`까지는 필요하지 않습니다. 반면 라이브러리 사용자가 `module_demo::prelude::*`를 가져오게 하려면, `lib.rs`에서 `pub mod prelude;`로 그 모듈을 공개해야 합니다. 같은 prelude 본문이라도 **어느 크레이트의 어느 모듈에서 누구에게 제공하는지**에 따라 필요한 선언이 달라집니다.
