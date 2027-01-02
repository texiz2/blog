---
title: "이미 실행 중인 Rust 스레드를 어떻게 다른 CPU에 고정할까?"
slug: "rust-cpu-affinity"
pubDate: 2027-01-02
description: "Linux에서 CPU 2로 시작한 스레드가 set_for_current를 호출하고 CPU 0에서 실행을 이어가는 과정을 살펴봅니다."
author: "Tae Shim"
image:
  url: "/images/rust-cpu-affinity.svg"
  alt: "CPU 2에서 시작한 스레드가 CPU 0에서 실행을 이어가는 예"
tags: ["rust", "linux", "concurrency"]
---

Rust에서 새 스레드를 특정 CPU에 고정하려면 `core_affinity` 크레이트를 쓸 수 있습니다. Linux에서 `cargo add core_affinity`로 의존성을 추가하고 다음 코드를 살펴봅시다.

```rust
use std::thread;

fn main() {
    let target = core_affinity::get_core_ids().unwrap()[0];

    let t1 = thread::spawn(move || {
        assert!(core_affinity::set_for_current(target));
        println!("Hello");
    });

    t1.join().unwrap();
}
```

CPU를 지정하는 함수가 클로저 **안에** 있습니다. 이 함수를 호출하려면 새 스레드는 이미 어느 CPU에서든 실행 중이어야 합니다. 그렇다면 CPU를 지정하기엔 너무 늦은 걸까요?

## 지금 실행 중인 CPU와 실행이 허용된 CPU

`main`이 논리 CPU 0부터 3까지 사용할 수 있다고 가정합시다. 첫 줄에서 `main`은 자신에게 허용된 CPU 목록을 조회하고 첫 항목인 CPU 0을 선택합니다. 이때 `target`에 저장되는 값은 CPU 번호입니다. CPU 0이 비어 있는지는 확인하지 않습니다.

Linux에서 새 스레드는 부모 스레드의 허용 목록을 물려받습니다. 따라서 스케줄러는 새 스레드를 CPU 2에서 시작할 수도 있습니다. 이때 **현재 실행 중인 CPU는 2이고, 실행이 허용된 CPU는 0, 1, 2, 3입니다.** 이 허용 목록을 CPU affinity mask라고 합니다.

## CPU 2에서 CPU 0으로

이제 CPU 2에서 새 스레드가 `set_for_current(target)`을 호출합니다. 여기서 `current`는 함수를 호출한 스레드를 가리킵니다. 이 함수는 Linux 커널에 자신의 허용 목록을 CPU 0 하나로 좁혀 달라고 요청합니다.

설정에 성공하면 지금까지 실행하던 CPU 2는 허용 목록에서 빠집니다. [Linux 커널은 이 경우 스레드를 허용된 CPU로 옮깁니다.](https://man7.org/linux/man-pages/man2/sched_setaffinity.2.html) 이 예에서는 CPU 0에서 같은 스레드가 실행을 이어가며 `Hello`를 출력합니다. 클로저의 첫 줄부터 다시 실행할 필요는 없습니다.

첫 줄부터 CPU 0에서 실행하려면 어떻게 해야 할까요? `set_for_current(target)` 호출을 `spawn` 바로 앞으로 옮기면 됩니다. 그러면 `main` 자신이 CPU 0에 고정되고, 이후에 생성되는 [새 스레드도 그 제한을 물려받습니다](https://man7.org/linux/man-pages/man3/pthread_create.3.html).
