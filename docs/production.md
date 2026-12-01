# 운영 서버 — 데모에서 실제 서비스로 (첫 조각, 2026-11-28)

> 이 문서는 설계 메모와 지금 들어 있는 코드의 설명이에요. **법률 자문이 아니고**, 개인정보·약관에 관한 부분은 실제 운영 전에 전문가의 확인을 받을 예정이에요(아래 [전문가에게 확인할 것](#전문가에게-확인할-것)).
> 서버는 2026-11-30 부터 **Render 무료 웹 서비스 + Neon 무료 DB** 에 올려요 ([무료로 배포하기](#무료로-배포하기-render--neon)). 비밀값과 실제 데이터는 저장소에 없고, 시험에 쓰는 사람·기업·과제는 모두 가상이에요.

## 한 줄 요약

데모 앱은 서버 없이 샘플 데이터로 움직여요. 다른 회사에 서비스를 소개하려면 **실제 계정과 실제 과제가 여러 기기에서 같은 데이터로 보여야** 해서, 운영 서버를 `feat/production-server` 브랜치에서 만들기 시작했어요.
첫 조각은 **읽기만 하는 작은 API**(`apps/api`)예요. PostgreSQL(`db/schema.sql`)에서 공개된 과제를 읽어서, 화면이 지금 쓰는 것과 **같은 모양**(`packages/core` 의 `Challenge`)으로 돌려줘요.

## 지금 들어 있는 것

| 파일 | 하는 일 |
| --- | --- |
| `apps/api/src/config.ts` | 환경 변수 읽기와 확인. 값이 틀리면 서버를 띄우기 전에 멈추고, 오류 문장에 접속 주소를 싣지 않아요 |
| `apps/api/src/challenges.ts` | DB 의 한 줄 → 앱의 `Challenge` 모양 (순수 함수). `packages/core` 의 타입이 바뀌면 컴파일이 안 돼요 |
| `apps/api/src/repo.ts` | 데이터를 읽는 창구(`ApiRepo`)와 시험용 메모리 구현 |
| `apps/api/src/pgRepo.ts` | PostgreSQL 질의. 값은 모두 자리표(`$1`)로 넘겨요 |
| `apps/api/src/app.ts` | HTTP 층(Hono): 요청 확인, JSON 응답, CORS, 오류 처리, 기록 |
| `apps/api/src/server.ts` | 서버 띄우기: DB 연결(연결마다 읽기 전용), 끝낼 때 정리 |
| `apps/api/src/dbSession.ts` | 연결마다 거는 세션 설정: 읽기 전용 + 질의 시간 제한 (`SET` 으로 보내서 Neon 같은 관리형 DB 에서도 같게 동작해요) |
| `apps/api/src/dbSetup.ts` · `src/cli/db-setup.ts` | DB 를 처음 한 번 준비하는 명령(`npm run db:setup -w @sdgs-compass/api`): 표가 없을 때만 `db/schema.sql` · `db/seed.sql` 을 한 트랜잭션으로 올려요 |
| `apps/api/.env.example` | 환경 변수 예시 (값을 채운 `.env` 는 커밋하지 않아요) |
| `apps/api/src/kikakusho/` | 한마디 → 6칸 기획서 AI(Claude API): 규칙 · 결과 확인 · 연락처 가리기 · 글 만들기 ([ai-kikakusho.md](ai-kikakusho.md)) |
| `apps/api/src/cli/kikakusho.ts` | 운영팀이 내 컴퓨터에서 쓰는 명령(`npm run kikakusho`). 서버 · DB 없이 돌아요 |

### 주소

| 주소 | 하는 일 | 응답 |
| --- | --- | --- |
| `GET /healthz` | 프로세스가 살아 있는지 (DB 를 보지 않아요) | `200 {"status":"ok"}` |
| `GET /readyz` | DB 에 닿는지 | `200 {"status":"ok"}` · `503 {"status":"unavailable"}` |
| `GET /v1/challenges?limit=20&offset=0` | 공개된 과제 목록 (모집 중 → 심사 중 → 종료, 마감이 가까운 순) | `200 {"items":[Challenge…],"limit":20,"offset":0,"hasMore":false}` |
| `GET /v1/challenges/:id` | 공개된 과제 하나 | `200 Challenge` · `404` · `400`(UUID 가 아닐 때) |
| `POST /v1/admin/kikakusho` | (관리자) 한마디 → 기획서. `Authorization: Bearer <ADMIN_API_TOKEN>`, 본문 `{"hitokoto","theme"}` | `200` · `400` · `401` · `413` · `429` · `502` · `503`(설정 없음) |
| `GET /v1/kikakusho` | (공개) 웹의 버튼을 쓸 수 있는지 · 테마 · Google 클라이언트 ID | `200` |
| `POST /v1/kikakusho` | (공개) 한마디 → 기획서 + 퀘스트 응모 기록. `Authorization: Bearer <Google ID 토큰>`, 본문 `{"hitokoto"}`, 테마는 서버가 정해요. 사람 · 한 시간 · 하루 횟수 한도 | `200` · `400` · `401` · `413` · `429` · `502` · `503`(꺼짐) |
| `GET /v1/company/kikakusho?limit=20&offset=0` | (기업용) 대상 기획서 목록 + 근거 보고서의 상태 · 강도. `Authorization: Bearer <COMPANY_ACCESS_CODE>`. 이름 · 메일은 싣지 않아요 | `200` · `400` · `401` · `429` · `503`(코드 설정 없음) |
| `GET /v1/company/kikakusho/:id` | (기업용) 기획서 6칸 + AI 의 근거 보고서 · 출처 | `200` · `400` · `401` · `404` · `429` · `503` |
| `GET /v1/admin/quest/entries` | (관리자) 퀘스트 응모 목록 — 구글 스프레드시트에 붙이는 표(이름 · 메일 포함). `Authorization: Bearer <ADMIN_API_TOKEN>`. 브라우저(CORS)에는 열지 않아요 ([ai-kikakusho.md](ai-kikakusho.md#응모-목록을-구글-스프레드시트로-보기-2026-12-01-추가)) | `200` · `401` · `429` · `503`(토큰 설정 없음) |

- `limit` 은 1~50, `offset` 은 0~10000 이에요. 벗어나면 `400` 이에요.
- 오류는 `{"error":{"code":"…","message":"…"}}` 모양이에요. `code` 는 `invalid_request` · `not_found` · `unavailable` · `internal` 이고, 관리자 주소에는 `unauthorized` · `rate_limited` · `upstream_error` 가 더 있어요.
- **공개 조건**: 과제가 `open` · `judging` · `closed` 상태이고, 낸 기업이 승인(`approved`)된 기업일 때만 나가요. 초안 · 승인 대기 · 가림 처리된 과제는 나가지 않아요.
- 글(제목 · 요약 등)은 쓴 언어 그대로 나가고, `content_translations` 에 반대 언어가 있으면 `{"ja":"…","ko":"…"}` 한 쌍으로 나가요.
- 날짜(`opensOn` · `closesOn`)는 일본 시간(JST) 기준의 `YYYY-MM-DD` 예요.
- DB 에 아직 열이 없는 값(`rewardItem` · `prizeItem` · `foe`)은 나가지 않아요. 화면에서는 선택 항목이에요.

## 구조

```mermaid
flowchart LR
  web["웹 (apps/web)"] --> api["API (apps/api)"]
  mobile["앱 (apps/mobile)"] --> api
  api --> db[("PostgreSQL<br/>db/schema.sql")]
  core["packages/core<br/>도메인 타입 · 규칙"] -.같은 모양.-> web
  core -.같은 모양.-> mobile
  core -.타입만.-> api
```

- 화면은 아직 API 에 연결하지 않았어요. 지금은 `packages/data` 의 샘플을 그대로 써요.
- 서버는 `packages/core` 에서 **타입만** 가져와요. 화면용 문구·그림 코드를 서버에 함께 싣지 않으려는 거예요.
- 스키마(`db/schema.sql`)는 이번에 바꾸지 않았어요.

## 지키는 원칙

- **비밀값은 저장소에 넣지 않아요.** 접속 주소는 실행 환경에서만 주고(`DATABASE_URL`), `.gitignore` 가 `.env` 를 막아요.
- **읽기 전용으로 두 번 막아요.** 서버는 연결마다 세션을 읽기 전용(`SET default_transaction_read_only = on`)으로 걸고, DB 사용자도 읽기 권한만 주는 걸 권해요. (무료 배포의 첫 단계는 DB 소유자 사용자 하나로 시작해요 — [무료로 배포하기](#무료로-배포하기-render--neon))
- **값은 자리표로만 넘겨요.** SQL 문장에 값을 이어 붙이지 않아요.
- **허용한 주소의 브라우저만 읽을 수 있어요.** `CORS_ORIGINS` 에 적은 주소에만 CORS 머리말을 붙이고, `*` 는 받지 않아요. 운영에서는 https 주소만 받아요.
- **오류 응답에 내부 사정을 싣지 않아요.** 자세한 내용은 서버 기록에만 남겨요.
- **기록에는 방법 · 경로 · 상태 · 걸린 시간만 남겨요.** 주소의 `?` 뒤와 IP 는 남기지 않아요.
- **AI 에는 테마와 한마디만 보내요.** 메일 · URL · @계정 · 전화번호는 보내기 전에 가리고, 서버 기록에는 한마디와 결과를 남기지 않아요(판정 · 경고 · 토큰 수만). 관리자 주소는 토큰이 있어야 하고, 한 시간에 부를 수 있는 횟수를 정해 둬요 ([ai-kikakusho.md](ai-kikakusho.md)).
- **서버는 돈을 맡지 않아요.** 상금은 기업이 학생에게 직접 지급한다는 지금의 전제([fees.md](fees.md))를 그대로 지켜요. `リワード残高`(#25)의 표는 쓰지 않아요.

읽기 전용 DB 사용자를 만드는 예예요(비밀번호는 예시이고, 실제 값은 저장소에 적지 않아요).

```sql
CREATE ROLE sdgs_api LOGIN PASSWORD '여기에_긴_비밀번호';
GRANT CONNECT ON DATABASE sdgs_compass TO sdgs_api;
GRANT USAGE ON SCHEMA public TO sdgs_api;
GRANT SELECT ON challenges, companies, challenge_sdgs, challenge_skills,
                challenge_deliverables, challenge_rewards, proposals, content_translations TO sdgs_api;
```

## 내 컴퓨터에서 실행

PostgreSQL 16 이 필요해요.

```bash
npm install
createdb sdgs_compass
psql -d sdgs_compass -v ON_ERROR_STOP=1 -f db/schema.sql -f db/seed.sql

cp apps/api/.env.example apps/api/.env      # DATABASE_URL 을 내 DB 에 맞게 고쳐요
npm run api                                 # http://127.0.0.1:8787
curl http://127.0.0.1:8787/readyz
curl "http://127.0.0.1:8787/v1/challenges?limit=5"
```

`db/seed.sql` 은 참조 데이터(SDGs · 스킬 등)만 넣어요. 과제는 들어 있지 않아서 처음에는 목록이 비어 있어요.

## 시험

```bash
npm test -w @sdgs-compass/api               # 단위 시험 (DB 없이 돌아요)

# DB 까지 시험할 때: 스키마와 시드를 올린 빈 DB 의 주소를 줘요
API_TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/sdgs_compass_api_test \
  npm test -w @sdgs-compass/api
```

- 단위 시험은 설정 · 모양 바꾸기 · HTTP 층을 메모리 구현으로 확인해요.
- DB 시험(`pgRepo.int.test.ts`)은 진짜 PostgreSQL 에 가상의 기업과 과제를 넣고 읽어 봐요. 모두 트랜잭션 안에서 하고 `ROLLBACK` 해서 DB 에 남지 않아요. `API_TEST_DATABASE_URL` 이 없으면 건너뛰어요.
- CI 의 `api` 작업(`.github/workflows/ci.yml`)이 타입 검사와 두 시험을 모두 돌려요. CI 에서는 DB 시험이 건너뛰어지면 실패해요(`API_TEST_REQUIRE_DB=1`).

## 무료로 배포하기 (Render + Neon)

2026-11-30 에 정한 첫 배포예요. 돈이 들지 않는 대신, 아래의 한계가 있어요.

| 무엇 | 어디 | 메모 |
| --- | --- | --- |
| API (`apps/api`) | [Render](https://render.com/docs/free) 무료 웹 서비스, 싱가포르 | 15분 동안 요청이 없으면 잠들고, 다시 깨어나는 데 최대 1분쯤 걸려요. 무료 시간(한 달 750시간)은 워크스페이스 전체가 나눠 써요 |
| DB | [Neon](https://neon.com/faqs/managed-postgres-databases-free-tier) 무료 플랜, AWS 싱가포르(`aws-ap-southeast-1`) | 기간 제한 없음, 프로젝트당 1GB. 5분 동안 쓰지 않으면 꺼지고, 다음 요청에서 깨어나요 |
| AI | Claude API | 쓴 만큼 내요 ([ai-kikakusho.md](ai-kikakusho.md)) |

Render 의 무료 Postgres 는 만든 지 30일 뒤에 만료돼서 쓰지 않아요.

**깨워 두기**: GitHub Actions(`.github/workflows/keep-render-awake.yml`)가 12월 5일(일본 · 한국 시간)까지 10분마다 `/healthz` 를 불러서 API 가 잠들지 않게 해요. 12월 6일부터는 아무것도 하지 않아요. 11/30~12/5 동안 약 150시간이라, 같은 워크스페이스의 다른 무료 서비스와 합쳐도 한 달 750시간에 넉넉히 들어가요 (넘으면 모든 무료 웹 서비스가 다음 달까지 멈춰요). 오래 깨워 둬야 할 때는 Render 가 권하는 유료 인스턴스(Starter, 잠들지 않음)로 옮겨요. 다 쓴 뒤에는 Actions 탭에서 그 워크플로를 Disable 해요.

### Render 설정

| 항목 | 값 |
| --- | --- |
| Build Command | `npm ci --no-audit --no-fund -w @sdgs-compass/api && if [ "$DB_AUTO_SETUP" = "1" ]; then npm run db:setup -w @sdgs-compass/api; fi` |
| Start Command | `npm run start -w @sdgs-compass/api` |
| Branch · Auto-Deploy | `main` · 끔 (main 에는 웹 · 앱 커밋도 많아서, API 를 바꿨을 때만 손으로 배포해요) |
| Region · Plan | Singapore · Free |
| Health Check Path | `/healthz` (대시보드의 Settings 에서) |

`-w @sdgs-compass/api` 로 API 와 그 의존성만 설치해요 (웹 · 앱은 설치하지 않아요). Node 버전은 `.nvmrc` 를 따라요.

### 환경 변수

| 이름 | 값 | 메모 |
| --- | --- | --- |
| `NODE_ENV` | `production` | |
| `HOST` | `0.0.0.0` | `PORT` 는 Render 가 넣어 줘요 |
| `CORS_ORIGINS` | `https://atome9797.github.io` | 웹 데모(GitHub Pages) |
| `DATABASE_URL` | Neon 의 **직접 연결** 주소 | 비밀값. Render 대시보드에서만 넣어요. Neon 의 Connect 창에서 Connection pooling 을 끄면 나오는, 호스트 이름에 `-pooler` 가 없는 주소예요 |
| `DB_AUTO_SETUP` | `1` | 처음 한 번 표를 만들어요. 이미 있으면 아무것도 하지 않아서 그대로 둬도 되고, 지워도 돼요 |
| `ANTHROPIC_API_KEY` · `ADMIN_API_TOKEN` | (선택) | 관리자 주소 `POST /v1/admin/kikakusho` 를 켤 때만 ([ai-kikakusho.md](ai-kikakusho.md)). `ADMIN_API_TOKEN` 만 있어도 응모 목록 `GET /v1/admin/quest/entries`(구글 스프레드시트)를 켜요 |
| `KIKAKUSHO_PUBLIC` · `GOOGLE_CLIENT_ID` (+ `KIKAKUSHO_PUBLIC_*`) | (선택) | `on` 이고 Google 클라이언트 ID 가 있으면 웹의 버튼이 부르는 공개 주소 `POST /v1/kikakusho` 를 켜요 (`ANTHROPIC_API_KEY` 도 필요). 응모는 `quest` 스키마(db/quest.sql)에 남아요 ([ai-kikakusho.md](ai-kikakusho.md)) |
| `KIKAKUSHO_RESEARCH_*` | (선택) | 근거 보고서: `ANTHROPIC_API_KEY` 가 있으면 기본으로 켜져요(`KIKAKUSHO_RESEARCH=off` 로 꺼요). 대상 기획서마다 Opus 5.5 · effort max · 웹 검색, 하루 30건까지. 결과는 `quest.research` ([ai-kikakusho.md](ai-kikakusho.md#근거-보고서-기업용-2026-11-30-추가)) |
| `COMPANY_ACCESS_CODE` | (선택) | 비밀값 (24자 이상, `openssl rand -hex 16`). 있으면 기업용 주소 `GET /v1/company/kikakusho` 를 켜요. 웹의 `/b2b/kikakusho/` 에서 이 코드로 봐요 |

**직접 연결 주소를 쓰는 까닭**: 서버는 연결마다 `SET` 으로 읽기 전용 · 시간 제한을 걸어요. Neon 의 풀러(`-pooler`) 주소는 트랜잭션마다 실제 연결을 바꿔서 `SET` 이 유지되지 않아요. 이 서버는 연결을 5개까지만 열어서 직접 연결로 충분해요.

### 순서

1. Render 에 웹 서비스를 만들어요 (위의 설정, `DATABASE_URL` 은 아직 임시 값). `/healthz` 는 200, `/readyz` 는 DB 가 없어서 503 이에요.
2. Neon 에 가입하고 프로젝트를 만들어요 (지역: AWS Asia Pacific (Singapore)). 직접 연결 주소를 복사해요.
3. Render 대시보드의 Environment 에서 `DATABASE_URL` 을 그 주소로 바꾸고 `DB_AUTO_SETUP=1` 을 넣은 뒤, Save, rebuild, and deploy.
4. 빌드 기록에 「DB 를 준비했어요」가 나오고, `/readyz` 가 200 이면 끝이에요.
5. 이 단계에서는 Neon 의 소유자 사용자 하나로 시작해요. 쓰기 기능을 넣기 전에 [읽기 전용 사용자](#지키는-원칙)를 만들어 `DATABASE_URL` 을 바꾸고, 표 만들기용 주소는 따로 둬요.

## 남은 단계 (v1.0 첫 공개 출시)

1. **읽기 넓히기**: 기업, 과제의 Q&A, 팀 모집 글.
2. **화면 연결**: `packages/data` 에 서버에서 읽는 어댑터를 추가하고, 데모(샘플) 모드는 그대로 남겨요.
3. **로그인과 본인 확인**: 이메일 · 소셜 로그인(`users` · `oauth_accounts`).
4. **쓰기**: 과제 출제와 관리자 승인, 응모(파일 저장 포함), 심사와 수상.
5. **운영**: 배포, 백업과 복구 연습, 모니터링, 요청 수 제한, 관리자 화면.
6. **스토어 등록**: Google Play.

쓰기 기능을 넣을 때는 쓰기용 DB 연결과 권한을 읽기용과 따로 둬요.

## 정해야 할 것

| 주제 | 지금 | 정할 내용 |
| --- | --- | --- |
| 서버 프레임워크 | Hono + `pg` 로 얇게 시작했어요 | 스키마 주석에 적었던 NestJS · FastAPI 안과 달라요. 이대로 갈지 정해요 (지금은 파일 6개라 바꾸기 쉬워요) |
| 호스팅 | Render 무료(API) + Neon 무료(DB), 둘 다 싱가포르로 시작했어요 (2026-11-30) | 사용자가 늘 때의 유료 전환, 일본 리전, 백업 |
| 서버 코드의 공개 범위 | 이 공개 저장소에 있어요 | 그대로 공개로 둘지, 서버만 비공개 저장소로 나눌지 |
| 로그인 방식 | 없어요 | 이메일 링크 · 소셜(스키마의 `oauth_provider` 는 google · kakao · apple) 중 무엇부터 할지 |
| 실행 방식 | `tsx` 로 TypeScript 를 바로 실행해요 | 호스팅을 정할 때 번들 · 컨테이너 방식을 정해요 |
| 도메인 · 메일 | 없어요 | 서비스 주소와, 인증 메일을 보낼 주소 |
| Claude API 키 | 없어요 (명령줄은 각자의 `.env`) | 누구의 계정(조직)으로 만들지, 월 사용 한도, 키를 바꾸는 주기 |

## 전문가에게 확인할 것

- 個人情報保護法: 모으는 항목, 이용 목적, 보관 기간, 호스팅 지역(국외 이전)에 따른 고지.
- 利用規約 · プライバシーポリシー 의 내용과 동의를 받는 방법.
- 18세 미만 이용자를 어떻게 다룰지.
- 응모 문장을 외부 AI 서비스(Claude API)에 보내는 것을 어디까지 알릴지 (모집 요강에는 「生成AIを使います」가 있어요), 그 서비스의 데이터 보관.
- 수수료를 받기 시작할 때 特定商取引法 에 따른 표시가 필요한지.
- 돈의 흐름과 職業紹介 에 관한 전제는 [fees.md](fees.md) 의 질문 목록을 그대로 이어 가요.
