# 기술 구조 — 경기 하루이음

[문서 목차](../README.md)

## 아키텍처와 경계

```mermaid
flowchart LR
    B[브라우저] -->|검색 · 여행 편집| R[oRPC]
    B -->|파일 · 음성 · 로그인| H[HTTP 경로]
    R --> S[Next.js 업무 모듈]
    H --> S
    S --> DB[(PostgreSQL)]
    S --> N[NAVER 검색 · AI · 번역]
    S --> W[날씨 · 기상특보]
```

[NCP 배포 구성도](system-architecture.svg)에서 리버스 프록시와 사설망의 DB 위치를 확인할 수 있다.

Next.js App Router(Node.js)가 화면과 Route Handler API를 제공하고 영속 데이터는 외부 PostgreSQL(운영: NCP Cloud DB)에 저장한다([기술 스택](../../README.md#기술-스택), [요구사항](../features/requirements.md)).

모듈러 모놀리스로 구성해 8개 모듈을 한 번에 배포한다. 각 모듈 안에서 도메인이 모델·규칙을 소유하고 애플리케이션이 포트로 저장소·외부 API를 호출한다. 안쪽 계층은 프레임워크·DB·환경 변수·네트워크에 비의존하며 브라우저는 데이터 조회와 변경에 oRPC를, 파일·음성 전송과 로그인에는 별도 HTTP 경로를 사용하고 비밀 키는 서버에만 둔다.

브라우저와 서버가 공유하는 규칙은 `public.ts`, 서버 유스케이스와 포트는 `api.ts`에서 공개한다. [경계 검사](../../tests/architecture.test.ts)는 모듈 내부 파일을 직접 참조하거나 다음 표의 의존 방향을 벗어나면 실패한다. 라벨 갱신 스크립트는 기존 라벨 JSON이 없어도 시작할 수 있도록 [라벨 규칙](../../lib/modules/catalog/labels.ts)만 불러온다. 모듈별 외부 어댑터는 [서버 조립 코드](../../lib/server.ts)가 연결한다.

| [모듈](../../lib/modules/) | 책임 | 참조할 수 있는 모듈 |
| --- | --- | --- |
| `catalog` | 관광지, 지도, 검색 라벨, 장소 검증 | 없음 |
| `identity` | 익명 세션, 네이버 로그인과 로그아웃 | 없음 |
| `journeys` | 여행, 방문 기록, 사진, 편집 리비전과 소유권 이전 | catalog |
| `weather` | 날씨·옷차림, 기상 특보와 지진 | catalog |
| `restaurants` | 지역 검색, 후기와 메뉴 검증 | weather |
| `briefing` | 지역별 통합 안내 원고와 음성 | catalog, weather, restaurants |
| `recommendation` | 여행 후보 선별과 AI 추천 검증 | catalog |
| `assistant` | 여행 안내·편집, 일기, 포스터, 번역과 요청 한도 조율 | catalog, journeys, weather, briefing, recommendation |

## 소스 구조

| 경로 | 책임 |
| --- | --- |
| [app/](../../app/) · [components/](../../components/) | 화면, Route Handler, 탭 공유 상태(`Tourpass`)를 제공한다. |
| [lib/modules/](../../lib/modules/) | 각 기능의 도메인, 유스케이스, 포트와 전용 어댑터를 관리한다. |
| [lib/kernel/](../../lib/kernel/) | 공통 오류, 기술 포트와 [병합 캐시](../../lib/kernel/cache.ts)를 제공한다. |
| [lib/adapters/](../../lib/adapters/) | PostgreSQL 연결과 트랜잭션, NAVER AI, 이미지, HTTP, 브라우저 연동을 담당한다. |
| [lib/server.ts](../../lib/server.ts) | 어댑터 주입과 `globalThis` 싱글톤 고정을 담당한다. |
| [data/](../../data/) · [public/places/](../../public/places/) | 정적 관광·지도·라벨 데이터와 사진을 보관한다. |
| [deploy/](../../deploy/) · [.github/workflows/](../../.github/workflows/) | 배포·모니터링·CI/CD·[보안 검사](../../.github/workflows/security.yml)를 구성한다. [Dependabot](../../.github/dependabot.yml)은 보안 업데이트 PR만 생성한다. |
| [tests/](../../tests/) | 경계·단위·모의 연동·HTTP 검사를 제공한다. |

## 경기도 지역 선택 지도

[build_gyeonggi_map.py](../../scripts/build_gyeonggi_map.py)가 SGIS 기반 [vuski/admdongkor(2026-10-01)](https://github.com/vuski/admdongkor/tree/3bc00489b76696db864bdbea4b19985cdfa8b403/ver20261001) SHA-256을 검증해 [gyeonggi-map.json](../../data/gyeonggi-map.json)과 [라이선스](../../data/gyeonggi-map.LICENSE.txt)를 생성한다. `Tourpass`의 `selectedCityId`를 지도·날씨·도우미가 공유하며 시흥 권역 필터(`region`)와 분리한다([요구사항](../features/requirements.md#경기도-지역-선택-지도)).

## 외부 연동과 캐시

캐시 히트 시 요청 한도를 차감하지 않는다.

| 영역 | 핵심 동작과 캐시 |
| --- | --- |
| 날씨·옷차림 | `WEATHER_REGIONS` 좌표를 공유해 `weather.forecast`·`weather.current` 성공 응답을 도시별 10분 캐시·병합한다(데모 미캐시, [정책](../features/requirements.md#탐색추천날씨)). |
| 네이버 지도 | `NAVER_MAP_CLIENT_ID`를 런타임 주입해 v3 SDK를 1회 로드하고 미설정·인증 실패 시 경기도 SVG로 폴백한다. |
| 관광 데이터·라벨 | `scripts/import-tourapi.ts`(공공누리 1유형 사진만 허용)와 `scripts/label-places.ts`(CLOVA 배치)로 갱신하며 `data/place-label-overrides.json` 수동 보정을 우선 병합한다. |
| AI 검색·추천 | 클라이언트·서버가 같은 조건 필터를 쓴다. 1차 후보(20곳) → Reranker → `HCX-005` Function calling(`recommend_itinerary`) 검증 후, 만족도 없는 동일 조건을 10분·200건 캐시·병합한다. |
| 통합 안내·번역·음성 | 날씨·맛집 → 원고 앞부분(HCX·검증) + 명소·맛집 뒷부분(코드) → Papago → Voice 순으로 처리한다. 통합 안내(10분), 정적 장소 번역(24시간·500건)·음성(24시간·100건)을 캐시·병합하고 UI는 350ms 디바운스·`AbortController`를 적용한다. |
| 맛집·안전 안내 | NAVER 지역·블로그 검색(술집·타 지역 제외, 후기 검증)과 기상청 `getPwnStatus`·`getEqkMsg` 전국 자료를 각 10분 캐시·병합한다. |

## oRPC와 파일·로그인 API 계약

웹 앱은 oRPC 클라이언트로 호출하고 지역별 조회 상태와 재시도는 TanStack Query로 관리한다. 요청과 응답 규칙은 [oRPC와 파일·로그인 API 계약](../api/README.md)에서 확인한다.

## 데이터 저장과 동시성

[postgres.ts](../../lib/adapters/postgres.ts)가 `pg` 풀(`DATABASE_URL`) 첫 요청 시 `pg_advisory_xact_lock`으로 6개 테이블(`sessions`, `journeys`, `limits`, `photos`, `account_sessions`, `oauth_states`)을 멱등 초기화한다. 기록·편집·사진·로그인 이전은 `AsyncLocalStorage` 트랜잭션과 `FOR UPDATE` 잠금으로 검증·새 UUID 리비전을 발급하며, 한도는 `INSERT ... ON CONFLICT DO UPDATE RETURNING`으로 원자 증가하고 만료 버킷을 비동기 정리한다.

로그인할 때 [세션 저장소](../../lib/modules/identity/adapters/postgres.ts)는 익명 세션을 잠근 뒤 주입받은 [여행 소유권 이전 함수](../../lib/modules/journeys/adapters/postgres.ts)를 호출한다. 여행과 사진의 소유자 변경, 세션 교체는 같은 트랜잭션을 사용한다. 이전 중 오류가 나면 변경을 모두 취소한다. 이미 로그인한 계정에서 다른 계정으로 전환할 때는 이 함수를 호출하지 않는다.

## 운영 모니터링

Next.js 서버는 `OTEL_EXPORTER_OTLP_ENDPOINT`가 설정된 경우에만 OpenTelemetry OTLP/HTTP로 트레이스·메트릭을 내보내며, 루프백에 바인딩된 OpenObserve 컨테이너(`:5080`)가 수집·시각화를 담당한다([모니터링 가이드](../operations/deploy.md#운영-모니터링)).

## 남은 작업과 리스크

| 항목 | 대기 이유 | 재개 조건·작업 |
| --- | --- | --- |
| NAVER 실키 검증 | 추천·Reranker·통합 안내(Voice·Papago·맛집)만 기본 질의로 확인했다. | Maps·로그인·OCR·이미지 및 반복 요청 품질·지연·과금을 검증한다. |
| HTTPS | 도메인 없이 HTTP만 확인했다. | 도메인 확보 후 [배포 가이드](../operations/deploy.md)대로 HTTPS를 적용한다. |
| 관광 자료·사진 | 검토 전(`DRAFT`) 스냅샷이다. | 외부 배포 전 운영 정보와 사진 라이선스를 재검토한다. |
| 상용·수평 확장 | DB `BYTEA` 사진 저장·단일 서버 구성이다. | 전환 시 Object Storage·계정 삭제·다중 인스턴스를 도입한다. |
