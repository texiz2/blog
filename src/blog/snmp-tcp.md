---
title: "TCP 연결을 하나 열었는데 왜 두 개가 늘었을까? Linux에서 SNMP로 TCP 트래픽 관찰하기"
slug: snmp-tcp
pubDate: 2026-12-21T23:00:00+09:00
description: "루프백으로 hello를 보내고 Linux 커널 통계를 SNMPv3로 읽습니다. 3초 뒤에도 값이 그대로인 이유를 추적하고 연결 수와 초당 재전송 세그먼트 수를 대시보드에 표시하는 방법을 살펴봅니다."
author: Tae Shim
image:
  url: /images/snmp-tcp.svg
  alt: "루프백 TCP 연결의 통계를 snmpd가 커널에서 읽고 snmpget에 UDP로 응답하는 과정"
tags: [linux, networking, tcp, snmp, monitoring]
---

한 대의 Linux 머신에서 서버와 클라이언트를 실행합니다. 클라이언트가 서버에 연결해 `hello` 다섯 바이트를 보내고 연결을 잠시 열어 둡니다. 이때 모니터링 화면의 TCP 연결 수는 얼마나 늘어야 할까요?

직접 측정해 보니 처음에는 9개였습니다. 연결을 열고 3초 뒤에도 9개였습니다. 4초를 더 기다리자 11개가 됐습니다. 이 두 번의 조회를 이해하면 운영 중인 서버에서 어떤 값을 얼마나 자주 수집해야 할지도 결정할 수 있습니다.

## 커널이 이미 세고 있는 값 읽기

먼저 서버에서 다음 명령을 실행합니다.

```bash
grep '^Tcp:' /proc/net/snmp
```

첫 줄은 필드 이름이고 둘째 줄은 같은 순서로 나열된 값입니다. 열이 많으니 세 개만 골라 봅시다.

```bash
awk '/^Tcp:/ {
  if (++row == 1) { for (i=2; i<=NF; i++) key[i]=$i }
  else for (i=2; i<=NF; i++)
    if (key[i] ~ /^(CurrEstab|OutSegs|RetransSegs)$/) print key[i], $i
}' /proc/net/snmp
```

`CurrEstab`은 지금 TCP 상태가 ESTABLISHED 또는 CLOSE-WAIT인 로컬 연결 항목 수입니다. 연결이 닫히면 줄어들 수 있습니다. 이렇게 현재 크기를 나타내는 값을 **게이지**라고 부릅니다.

`OutSegs`와 `RetransSegs`는 TCP가 세그먼트를 전송하거나 재전송할 때 쌓이는 **카운터**입니다. 세그먼트는 TCP가 데이터를 나누어 보내는 단위입니다. 데이터 없이 수신 확인만 보내는 ACK도 세그먼트입니다. 따라서 전송 횟수만으로 애플리케이션이 보낸 바이트 수를 계산할 수는 없습니다.

여기까지는 SNMP 프로그램을 실행하지 않았습니다. Linux가 TCP를 처리하면서 통계를 갱신하기 때문에 패킷 캡처용 링 버퍼를 열거나 애플리케이션의 소켓에서 데이터를 읽을 필요가 없습니다.

## 다른 프로세스에서 같은 통계 조회하기

운영 서버가 100대라면 한 곳에서 각 서버에 같은 질문을 보낼 수 있으면 편리합니다. 이때 쓰는 관리 프로토콜이 SNMP(Simple Network Management Protocol)입니다. 서버에서 질문을 받는 프로그램을 **에이전트**, 주기적으로 질문하는 쪽을 **매니저**라고 합니다. 여기서는 Net-SNMP의 `snmpd`와 `snmpget`이 각각 그 역할을 맡습니다.

![TCP로 hello를 보내는 경로와 UDP로 통계를 조회하는 경로](/images/snmp-tcp.svg)

매니저는 원하는 항목을 숫자로 된 식별자(OID)로 지정합니다. 각 항목의 이름과 자료형, 측정 규칙을 정의한 명세를 MIB라고 합니다. [TCP-MIB](https://www.rfc-editor.org/rfc/rfc4022#section-3)에서 다음 세 항목을 고릅니다. 마지막 `.0`은 값이 하나인 객체의 인스턴스를 가리킵니다.

| 조회할 OID | 이름 | 읽는 방법 |
| --- | --- | --- |
| `.1.3.6.1.2.1.6.9.0` | tcpCurrEstab | 현재 개수 |
| `.1.3.6.1.2.1.6.11.0` | tcpOutSegs | 전송한 세그먼트 누계. 전부 재전송 바이트로만 구성된 세그먼트는 표준 정의에서 제외 |
| `.1.3.6.1.2.1.6.12.0` | tcpRetransSegs | 이미 전송한 바이트를 하나 이상 포함한 세그먼트 누계 |

TCP 통계를 요청하는 메시지 자체는 어떤 경로로 갈까요? 이 실습에서는 매니저가 에이전트에 **UDP**로 GET 요청을 보내고 응답을 받습니다. 그래서 조회할 때마다 측정 대상에 TCP 연결이 하나씩 추가되지 않습니다. [SNMP의 일반적인 UDP 포트](https://www.rfc-editor.org/rfc/rfc3417#section-3)는 161입니다. [SNMP를 TCP로 운반하는 방식](https://www.rfc-editor.org/rfc/rfc3430)도 별도로 정의되어 있습니다.

## 로컬에서 읽기 전용 에이전트 시작하기

Ubuntu 24.04에서 Net-SNMP 5.9.4로 확인했습니다. `snmpd`, `snmpget`, `openssl`, Python 3가 설치된 실습 머신에서 새 Bash 셸을 열고 아래 블록을 순서대로 실행하세요. 기존 서비스와 분리하려고 루프백의 UDP 1161번과 임시 설정 디렉터리를 사용합니다.

[Net-SNMP의 접근 제어 설정](https://www.net-snmp.org/docs/man/snmpd.conf.html)에서 `view`로 세 항목만 묶고 `rouser`로 읽기 권한을 줍니다. `priv`는 인증과 암호화를 모두 요구합니다. 이 예제는 매번 새로 만든 키를 양쪽 설정에 넣어 한 번만 실행하는 실습용입니다.

```bash
umask 077
lab=$(mktemp -d)
export SNMPCONFPATH="$lab" SNMP_PERSISTENT_DIR="$lab/state" MIBS=""
mkdir "$SNMP_PERSISTENT_DIR"
auth=$(openssl rand -hex 20)
priv=$(openssl rand -hex 20)
cat > "$lab/snmpd.conf" <<END
agentAddress udp:127.0.0.1:1161
createUser reader SHA-256 "$auth" AES "$priv"
view stats included .1.3.6.1.2.1.6.9
view stats included .1.3.6.1.2.1.6.11
view stats included .1.3.6.1.2.1.6.12
rouser reader priv -V stats
END
cat > "$lab/snmp.conf" <<END
defVersion 3
defSecurityName reader
defSecurityLevel authPriv
defAuthType SHA-256
defPrivType AES
defAuthPassphrase $auth
defPrivPassphrase $priv
END
unset auth priv
snmpd -I -smux -f -Lo -C -c "$lab/snmpd.conf" > "$lab/log" 2>&1 &
agent=$!
sleep 1
read_tcp() {
  snmpget -v3 -Oqv -r 0 udp:127.0.0.1:1161 \
    .1.3.6.1.2.1.6.9.0 .1.3.6.1.2.1.6.11.0 .1.3.6.1.2.1.6.12.0
}
read_tcp
```

마지막 세 줄이 실습 환경에서 다음과 같이 나왔습니다.

```text
9
8406
3
```

현재 연결 항목은 9개이고 재전송 누계는 3입니다. 이 값만으로는 지난 1분 동안 재전송이 있었는지 알 수 없습니다. 세 번 모두 어제 일어났을 수도 있기 때문입니다. 이제 조회 사이에 TCP 연결을 하나 만들어 보겠습니다.

## 연결이 열린 동안 두 번 더 읽기

아래 코드는 운영체제가 고른 빈 포트에 서버를 열고 같은 프로세스에서 접속합니다. 서버가 다섯 바이트를 다 받은 뒤에도 두 소켓을 열어 둔 채 3초 후와 7초 후에 통계를 읽습니다.

```bash
python3 - <<'PY'
import socket, subprocess, time

def sample():
    output = subprocess.check_output([
        "snmpget", "-v3", "-Oqv", "-r", "0", "udp:127.0.0.1:1161",
        *[f".1.3.6.1.2.1.6.{n}.0" for n in (9, 11, 12)]
    ], text=True)
    values = tuple(map(int, output.split()))
    print(values)
    return time.monotonic(), values

t0, before = sample()
with socket.socket() as server, socket.socket() as client:
    server.bind(("127.0.0.1", 0))
    server.listen()
    client.connect(server.getsockname())
    peer, _ = server.accept()
    with peer:
        client.sendall(b"hello")
        assert peer.recv(5, socket.MSG_WAITALL) == b"hello"
        time.sleep(3)
        sample()
        time.sleep(4)
        t1, after = sample()

for name, a, b in zip(("out", "retrans"), before[1:], after[1:]):
    if b >= a:
        print(f"{name}: {(b-a)/(t1-t0):.2f} segments/s")
PY
```

실제로 얻은 출력입니다. 괄호 안 숫자의 순서는 앞서 조회한 세 항목과 같습니다.

```text
(9, 8406, 3)
(9, 8406, 3)
(11, 8532, 3)
out: 17.92 segments/s
retrans: 0.00 segments/s
```

### 3초 뒤에도 왜 9일까?

`recv()`가 이미 `hello`를 반환했습니다. 연결이 성립했다는 사실은 프로그램이 확인했으니 이제 통계가 전달되는 경로를 살펴봅시다.

같은 실험을 별도로 실행하면서 3초 시점에 앞의 `awk` 명령으로 읽을 수 있는 커널 값과 SNMP 응답을 비교했습니다. 그때 커널의 OutSegs는 8209였고 에이전트는 첫 조회 때와 같은 8164를 반환했습니다. 7초 시점에는 양쪽 모두 8257이었습니다.

[Net-SNMP 5.9.4의 TCP 처리 코드](https://github.com/net-snmp/net-snmp/blob/v5.9.4/agent/mibgroup/mibII/tcp.c)는 Linux 통계를 읽은 뒤 일정 시간 재사용합니다. 소스의 기본 캐시 시간은 5초이며 빌드 설정에 따라 달라질 수 있습니다. 매니저가 새 요청을 보냈다고 해서 에이전트까지 매번 커널 값을 새로 읽는다는 보장은 없습니다.

### 하나를 열었는데 왜 두 개가 늘었을까?

클라이언트가 보는 로컬 포트를 41000, 서버 포트를 52000이라고 가정해 봅시다. TCP 연결 하나를 양쪽에서 보면 다음과 같습니다.

| 소켓 | 로컬 포트 | 상대 포트 | 상태 |
| --- | --- | --- | --- |
| 클라이언트 | 41000 | 52000 | ESTABLISHED |
| 서버가 accept로 얻은 소켓 | 52000 | 41000 | ESTABLISHED |

두 소켓이 같은 네트워크 네임스페이스에 있어서 커널이 두 항목을 모두 셉니다. 접속을 기다리는 서버 소켓은 LISTEN 상태라서 빠집니다. 다른 연결에 변화가 없다면 9에서 11로 늘어납니다. 클라이언트를 다른 머신으로 옮기면 서버 쪽에는 한 항목만 늘어납니다.

### 다섯 바이트를 보냈는데 126이 늘어난 이유

두 표본의 전송 누계 차이는 `8532 - 8406 = 126`입니다. 이 값에는 같은 네트워크 네임스페이스의 다른 TCP 통신도 들어갑니다. 126개 중 몇 개가 실습 연결에 속했는지는 이 세 값으로 복원할 수 없습니다. 특정 연결의 순서를 확인하려면 해당 주소와 포트로 패킷 캡처 범위를 좁혀야 합니다.

코드는 126을 `time.monotonic()`으로 잰 실제 경과 시간으로 나눴습니다. 조회에도 시간이 걸려 정확히 7초로 나눈 값과 조금 다릅니다. 재전송 누계는 3으로 유지됐으므로 이 구간에서 관측한 초당 재전송 수는 0입니다.

실습을 마치면 직접 띄운 프로세스만 종료하고 임시 키를 정리합니다.

```bash
kill "$agent"
wait "$agent"
rm -r -- "${lab:?}"
unset SNMPCONFPATH SNMP_PERSISTENT_DIR MIBS
```

## 서버 한 대에서 운영 대시보드로 확장하기

이제 매니저만 관리 서버로 옮겨 봅시다. 각 에이전트가 관리망 주소의 UDP 161에서 요청을 받도록 설정하고 방화벽에서 수집기 주소만 허용합니다. 운영용 SNMPv3 계정은 서버별로 만들고 인증 정보는 수집기의 비밀 저장소에서 관리합니다. 실습용 임시 계정은 프로세스 재시작을 전제로 하지 않습니다.

```text
web-01 snmpd ─┐
web-02 snmpd ─┴─ 조회 응답 → 수집기 → 시계열 저장소 → 대시보드와 알림
```

수집기는 예를 들어 30초마다 각 서버에서 세 값을 한 번에 읽고 서버 이름, 관측 시각, 원본 값을 저장합니다. 같은 서버의 연속된 표본을 짝지어 다음 세 그래프를 그립니다.

| 그래프 | 계산 | 운영 중 확인할 점 |
| --- | --- | --- |
| 현재 연결 항목 수 | tcpCurrEstab 그대로 | 계속 증가하면 서버에서 `ss -tan`으로 CLOSE-WAIT가 쌓이는지 확인 |
| 초당 전송 세그먼트 | tcpOutSegs 증가량 ÷ 경과 초 | 평소 같은 시간대의 부하와 비교 |
| 초당 재전송 세그먼트 | tcpRetransSegs 증가량 ÷ 경과 초 | 전송량이 비슷한데 재전송만 늘면 해당 시간대의 지연과 인터페이스 오류를 함께 확인 |

예를 들어 30초 동안 재전송 누계가 3에서 63으로 늘었다면 초당 2개입니다. 다음 조회가 시간 초과라면 그래프에 빈 구간을 남깁니다. 0을 기록하면 수집기가 응답을 받지 못한 순간이 재전송이 사라진 순간으로 보입니다.

두 누계는 32비트입니다. 서버가 재시작하거나 카운터가 최댓값을 지나면 다음 값이 작아질 수 있습니다. 예제는 그런 구간의 계산을 건너뜁니다. 트래픽이 많은 서버에서는 한 주기에 여러 번 순환할 수도 있으므로 에이전트가 지원하면 전송량은 64비트 `tcpHCOutSegs`로 수집하고 읽기 권한에도 해당 항목을 추가합니다.

처음의 질문으로 돌아가 봅시다. 사용자가 연결을 몇 개 열었는지 궁금하다면 먼저 어느 머신에서 어느 소켓을 세는지 정해야 합니다. 이 실험에서는 한 연결의 양 끝이 같은 머신에 있었습니다. 그래서 대시보드의 첫 그래프에 붙일 정확한 이름은 ‘접속한 사용자 수’보다 ‘이 서버의 ESTABLISHED 및 CLOSE-WAIT 항목 수’입니다.
