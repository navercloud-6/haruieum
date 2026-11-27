# 관광 데이터 갱신과 검사 — 경기 하루이음

저장소 루트에서 실행합니다. [관광 데이터](../../data/places.json)와 [지도 작업 계획](../features/gyeonggi-city-map-plan.md)을 함께 확인합니다.

## 관광 데이터 갱신

- **데이터 갱신**: `TOUR_API_KEY` 설정 후 `pnpm run data:tourapi`로 관광지를 수집하고([기준](../features/requirements.md#시군별-관광-데이터-확장)), `pnpm run data:label`로 라벨을 갱신한다(`--bootstrap`, `--limit=20` 지원).

## 자동 검사

검증 전략과 최신 결과는 [검증 기준](verification.md)에서 관리한다.

```sh
mise run check
mise run build
```

- `mise run check`는 린트, 서식, 타입, 단위 테스트, 문서를 순서대로 검사한다. 린트만 실행하려면 `mise run lint`를 사용한다.
- 서식 수정은 `pnpm run format`, 단위 검사는 `DATABASE_URL`(또는 `TEST_DATABASE_URL`)의 임시 스키마를 사용한다.

## 프로덕션 빌드 검사

[CI](../../.github/workflows/ci.yml)와 [수동 배포](../../.github/workflows/cd.yml)는 같은 `pnpm run test:http` 명령으로 tRPC, 네이버 로그인 흐름, 사진·포스터 전송, 음성 응답을 검사한다. 테스트 전용 PostgreSQL을 `DATABASE_URL`로 지정하고 AI·번역·음성·검색·기상청·OCR 키가 없는 환경을 사용한다. 로컬에서는 `.env.local`의 실제 키가 로드되지 않도록 확인한다.

```sh
pnpm run build
APP_ORIGIN=http://127.0.0.1:3100 WEATHER_MODE=demo COOKIE_SECURE=false \
  NAVER_LOGIN_CLIENT_ID=dummy NAVER_LOGIN_CLIENT_SECRET=dummy \
  pnpm run start --port 3100
```

별도 터미널에서 다음 명령을 실행한다.

```sh
TEST_BASE_URL=http://127.0.0.1:3100 pnpm run test:http
```

날씨만 검사하려면 `pnpm exec tsx --test tests/city-weather-http.ts`를 실행한다. DB는 필요 없다. 실시간 검사는 서버의 `WEATHER_MODE`를 비우고 검사 명령에 `EXPECT_LIVE_WEATHER=true`를 지정한다.
