# 경기 하루이음

## 소개

경기 하루이음은 경기도 31개 시·군의 여행지를 찾고, 나만의 코스를 만들고, 방문 기록을 남기는 웹 서비스입니다.

[시작하기](#시작하기) · [사용 방법](#사용-방법) · [테스트](#테스트) · [관련 문서](#관련-문서)

### 핵심 기능

- 경기도 31개 시·군의 관광지를 자연어로 검색하고 추천 장소로 여행 코스를 만듭니다.
- 날씨와 기상특보를 확인하고 여행 도우미의 음성 안내와 번역을 이용합니다.
- 방문한 장소에 사진과 메모를 남기고 AI가 작성한 일기 초안을 수정합니다.

[상세 요구사항](docs/features/requirements.md)

### 주요 화면

[모바일 여행](docs/features/screenshots/mobile.jpg) · [여행 도우미](docs/features/screenshots/assistant-mobile.jpg) · [사진 일기](docs/features/screenshots/photo-record.jpg) · [전체 화면](docs/features/guide.md)

## 기술 스택

Next.js 16 · React 19 · TypeScript · oRPC · TanStack Query · Zod · PostgreSQL · NAVER Cloud. [의존성](package.json)

### 아키텍처

Next.js에서 화면과 API를 제공하고 PostgreSQL에 여행 기록을 저장합니다. [기술 구조](docs/architecture/overview.md)

## 시작하기

저장소 루트에서 `mise install`과 `mise run setup`을 순서대로 실행합니다. [작업 목록](mise.toml)은 `mise tasks`로 확인하고 기본 검사는 `mise run check`로 실행합니다. 테스트용 PostgreSQL을 먼저 지정합니다.

### 사전 요구사항

Node.js 24.24.0, pnpm 12.29.0과 PostgreSQL 18.7을 준비합니다. [도구 버전](mise.toml)

### 설치 및 실행

저장소 루트에서 의존성과 로컬 설정 파일을 준비합니다.

```sh
pnpm install --frozen-lockfile
cp -n .env.example .env.local
```

`.env.local`의 `DATABASE_URL`을 로컬 DB에 맞게 설정합니다. 접속 주소를 바꾸면 `APP_ORIGIN`도 변경합니다.

```sh
pnpm run dev
```

[경기 둘러보기](http://localhost:3000)를 엽니다. 첫 DB 요청 때 테이블이 자동 생성됩니다. [외부 서비스 키 설정](docs/operations/deploy.md)

## 사용 방법

경기 둘러보기에서 시·군과 장소를 선택해 여행을 저장합니다. 내 여행에서 코스 지도를 열고, 방문한 장소에 사진과 일기를 남깁니다. [탭별 사용법](docs/features/guide.md)

## 테스트

`TEST_DATABASE_URL` 또는 `DATABASE_URL`에 테스트용 DB를 지정합니다. 단위 검사는 임시 스키마에서 실행됩니다.

```sh
pnpm test
```

프로덕션 빌드의 oRPC·로그인·파일 검사는 테스트 서버를 시작한 뒤 `pnpm run test:http`로 실행합니다.

[테스트 서버 설정과 검사 명령](docs/development/data-and-tests.md) · [검증 결과](docs/development/verification.md)

## 관련 문서

<!-- doc-standard:start — check_docs.py --sync로 동기화한다. 이 구간은 직접 고치지 않는다. -->
[프로젝트 문서 목차](docs/README.md)에서 설계, 개발과 검증, 기능, API, 설계 결정, 운영 자료를 찾을 수 있다.
<!-- doc-standard:end -->

[작업 지침](AGENTS.md) · [API 계약](docs/api/README.md) · [운영 모니터링](docs/operations/deploy.md#운영-모니터링) · [기술 보고서](docs/development/technical-report.md) · [PDF](docs/development/technical-report.pdf)
