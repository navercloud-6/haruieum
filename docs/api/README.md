# oRPC와 파일·로그인 API 계약 — 경기 하루이음

웹 앱의 데이터 조회와 변경 요청은 [oRPC 라우터](../../lib/adapters/orpc.ts)를 통해 `/api/rpc/<프로시저>`로 보낸다. 중첩 경로는 슬래시로 구분한다(예: `POST /api/rpc/session/start`). 서버 라우터에서 입력과 반환 타입을 추론하고 입력은 Zod로 검증한다.

[Scalar 1.89.0](http://127.0.0.1:3000/docs)에서 oRPC 프로시저를 조회하고 호출할 수 있다. 서버가 라우터와 Zod 입력에서 [OpenAPI 명세](http://127.0.0.1:3000/openapi.json)를 생성한다. 입력이 있으면 GET은 `data` 쿼리에, POST는 요청 본문에 `{"json": 입력값}` 형식으로 보낸다. 입력이 없는 POST는 `{}`를 보낸다.

| 범위 | 조회(GET) | 변경·사용량 차감(POST) |
| --- | --- | --- |
| 세션 | `session.status` | `session.start`, `session.logout` |
| 여행 | `journeys.list`, `journeys.hasPhoto` | `journeys.save`, `journeys.record`, `recommend` |
| 지역 정보 | `weather.forecast`, `weather.current`, `restaurants`, `alerts` | — |
| 도우미 | — | `assistant.guide`, `assistant.edit`, `assistant.apply`, `assistant.translate`, `assistant.briefing`, `assistant.diary` |

세션을 시작한 뒤 쿠키로 개인 데이터에 접근한다. POST는 Origin을 확인하고 본문을 8,192바이트(도우미 16,000바이트)로 제한한다. 호출별 검사를 위해 배치 요청은 받지 않는다. 응답은 `no-store`로 제공한다.

[여행 입력](../../lib/modules/journeys/domain/contracts.ts), [추천 입력](../../lib/modules/recommendation/domain/contracts.ts)과 [도우미·음성 입력](../../lib/modules/assistant/domain/assistant.ts)을 공유한다. 사진 유무는 `journeys.hasPhoto`로 확인한다. 여행 편집 시 `assistant.edit`이 발급한 리비전을 `assistant.apply`에 전달하며, 저장된 리비전과 다르면 서버가 409를 반환한다.

## 파일과 로그인

| 경로 | 동작 |
| --- | --- |
| `POST /api/auth/naver` · `GET /api/auth/naver/callback` | 로그인 페이지로 이동한 뒤 콜백에서 일회용 `state`를 검증하고 세션을 교체한다. |
| `GET /api/photos` · `POST /api/photos` | 쿼리 `journey`와 `place`로 소유자의 사진을 조회하거나 이미지 본문을 저장한다. 조회는 JPEG, 저장은 갱신된 여행을 반환한다. |
| `POST /api/poster` | 포스터 이미지에서 텍스트와 행사 초안을 추출한다. |
| `POST /api/audio` | JSON으로 장소 음성(`action: "voice"`, `placeId`) 또는 통합 안내(`action: "briefingVoice"`, `region`, `lang`)를 요청하면 `audio/mpeg`를 반환한다. 본문 상한은 8,192바이트다. |

- `http.ts`가 세션·`Origin` 검사·JSON 본문 상한·도메인 오류 상태 변환을 처리한다.
- `images.ts`는 2MB·픽셀·형식을 검증해 JPEG 재인코딩하고, `naver.ts`는 HTTPS·30초 제한·리다이렉트 차단·응답 검증·OCR 도메인(`*.apigw.ntruss.com`) 제한을 적용한다.
- `naver-login.ts`는 Authorization Code 흐름으로 동일인 식별자만 조회한다([개인정보](../features/requirements.md#세션개인정보사용-제한), [앱 등록](../operations/deploy.md#네이버-로그인)).

[기술 구조](../architecture/overview.md) · [검증 기준](../development/verification.md)
