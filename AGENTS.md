# 경기 하루이음 작업 지침

## 프로젝트 범위

경기도 여행지 탐색과 코스 편집, 방문 기록을 제공한다. Next.js가 화면과 API를 제공하고 PostgreSQL에 여행 데이터를 저장한다.

## 작업별 참고 문서

<!-- doc-standard:start — check_docs.py --sync로 동기화한다. 이 구간은 직접 고치지 않는다. -->
작업 전 [요구사항](docs/features/requirements.md)과 [기술 구조](docs/architecture/overview.md)를 순서대로 읽는다. 두 문서가 충돌하면 요구사항을 우선한다.

[문서 목차](docs/README.md)에서 작업에 필요한 자료를 찾고, 문서를 수정할 때는 [작성·관리 기준](docs/development/documentation.md)을 따른다.
<!-- doc-standard:end -->

화면은 [디자인 기준](docs/features/design.md), API는 [HTTP 계약](docs/api/README.md), 관광 자료는 [데이터 갱신 절차](docs/development/data-and-tests.md)를 확인한다.

## 변경 규칙

- 동작을 바꿀 때는 관련 명세를 먼저 갱신하고 테스트를 함께 수정한다.
- 관광지 자료의 검토 상태와 출처, 사진의 저작자와 라이선스 표시를 유지한다. 코드 작성 전 아래 Next.js 지침을 따른다.

## 실행과 검증

루트에서 `mise tasks`로 [작업 목록](mise.toml)을 확인하고 `mise run check`로 기본 검사를 실행한다. DB는 아래 테스트 전용 설정을 사용한다.

[시작하기](README.md#시작하기)와 [테스트](README.md#테스트)를 기준으로 변경 범위에 맞게 검증한다.

루트에서 `TEST_DATABASE_URL` 또는 `DATABASE_URL`에 테스트용 DB를 지정하고 `pnpm test`를 실행한다. [추가 검사](docs/development/data-and-tests.md)는 변경 범위에 맞춰 선택한다.

문서 변경 후 루트에서 `mise run docs`로 링크·제목·등록 여부를 확인한다.

## 완료 기준

[검증 기준](docs/development/verification.md)에 따라 모의 연동과 실제 외부 서비스 호출 결과를 구분한다. 실행한 검사와 결과, 확인하지 못한 항목을 보고한다.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
