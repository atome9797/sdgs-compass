# 한마디 → 기획서 AI (Claude API) — 2026-11-30

> 퀘스트에 온 한마디(1~2문장)를 **6칸 기획서**로 정리하는 AI 예요. 규칙은 팀이 퀘스트 #01 을 운영하며 써 온 자료에서 뽑았어요.
> 쓰는 곳: 운영팀의 명령줄 · 관리자 주소, 웹의 「企画書にする」 버튼(Google 로그인 · 응모 기록), 그리고 대상 기획서마다 AI 가 웹 검색으로 근거를 모으는 **근거 보고서**(기업용 화면에서만 — [근거 보고서](#근거-보고서-기업용-2026-11-30-추가)).
> 법률 자문이 아니에요. 개인정보에 관한 부분은 [전문가에게 확인할 것](#전문가에게-확인할-것)에 모아 뒀어요.

## 한 줄 요약

`테마 + 한마디` → Claude API(Structured Outputs) → `①~⑥ 6칸 + 대상 판정(참고) + 응모자에게 물어볼 질문` → DM 에 붙여 넣는 글.
AI 는 **정리만** 해요. 한마디에 없는 案을 보태면 그 문장에 「（AIが足した案）」를 붙이고, 숫자 · 회사명은 만들지 않고 「〔要確認〕」로 비워 둬요.

## 규칙은 어디서 왔나

| 규칙 | 근거 (팀의 운영 자료) |
| --- | --- |
| 6칸: ① だれが困っている？ ② 何に困っている？（いまはどうしている？） ③ ひとことで言うと？ ④ どうする？ ⑤ まず試す一歩 ⑥ うまくいったと言える数字 | 운영 가이드 7 「AI プロンプト」, 모집 요강의 견본 표 |
| 쓴 사람의 생각을 바꾸지 않아요. 한마디에 없는 것을 보탠 문장에는 「（AIが足した案）」 | 운영 가이드 7, 모집 요강 「ひとことが企画書になるまで」 |
| 숫자 · 통계 · 회사명 · 상품명 · 법률 이름을 만들지 않아요. 필요하면 「〔要確認〕」 | 운영 가이드 7 |
| 쉬운 말, 한 칸 1~2문장, 전체 300자쯤 | 운영 가이드 7 |
| ⑤ 는 학생이 1주일 안에, 거의 돈 없이 할 수 있는 것 | 운영 가이드 7, 심사 기준 「試しやすさ」의 5점 |
| ⑥ 은 스스로 셀 수 있는 것 하나 (해 보기 전과 비교) | 운영 가이드 7, 모집 요강의 견본 |
| 「使わない」「がまんする」처럼 그만두기만 하면 대상 밖, 망설여지면 대상 | 모집 요강 「ひとことの書き方」, 운영 가이드 8 의 대상 판정 |
| AI 에는 한마디 문장만 (계정 이름 · 닉네임 · 대화는 넣지 않아요) | 모집 요강 「AIの使い方」, 운영 가이드 5 · 13 |
| 특정한 사람 · 회사를 나쁘게 말하지 않아요. 마지막에 「この企画書は、応募者のひとことをもとに、運営がAIを使って整えました。」 | 운영 가이드 7 의 확인 목록 |
| AI 는 정리만 하고, 고치는 건 본인 | 팀의 설명 (기업은 AI 의 글이 아니라 본인이 고친 흔적으로 골라요) |

규칙 문장은 `apps/api/src/kikakusho/rules.ts` 에 있어요. 바꿀 때는 `RULES_VERSION` 을 올리고 이 문서도 함께 고쳐요. `rules.test.ts` 가 위의 약속이 규칙에 들어 있는지 확인해요.

### 이번에 새로 정한 것 (자료에 없던 것)

- **「보탠 案」의 뜻**: 한마디에 없는 새 장치 · 조건 · 덤(할인, 포인트, 새 도구, 다른 장소로 넓히기 등). 칸을 채우기 위한 당연한 전제(누가 곤란한지, 시험 범위, 셀 것)는 보탠 것이 아니에요. 모집 요강의 견본에서 ④의 「小は少し安くする」에만 표시가 붙은 것과 맞췄어요.
- **대상 판정은 참고값 4가지**: `ok` · `no_method`(방법이 없음) · `off_theme`(테마와 상관없음) · `needs_review`(위험 · 상처 주는 내용 등, 운영팀이 먼저 읽기). `ok` 가 아니면 6칸을 비워요 — 방법을 AI 가 대신 만들면 그 사람의 아이디어가 아니게 되니까요. 정하는 건 운영팀이에요.
- **응모자에게 물어볼 질문 0~2개**: `no_method` 일 때는 방법을 보태는 계기가 되는 질문 1개 (규약의 「한 번 다시 보내기」를 돕는 용도).
- **③ 에는 보탠 문장을 두지 않아요**: ③은 한마디와 같은 뜻인지 확인하는 칸이라서요.
- **응모할 수 있는 사람 (2026-12-02):** 고등학생 · 대학생 · 대학원생 (일본에 사는 사람). 그 전에는 「18세 이상의 대학생 · 대학원생」이었어요. 규칙의 첫 줄(「高校生・大学生・大学院生のアイデアを…」)도 같이 고치고 `RULES_VERSION` 을 `2026-12-02` 로 올렸어요. 웹의 이벤트 소개 화면에는 「18歳未満の方は、保護者の方の同意を得てから応募してください。」를 함께 적어요.
- **견본은 다른 테마**(학식의 음식물 쓰레기)로 두고, 지금 퀘스트의 테마는 넣지 않아요 (응모가 견본을 닮지 않게 — 운영 가이드와 같은 생각).
- **한마디 속의 메일 · URL · @계정 · 전화번호는 AI 에 보내기 전에 자동으로 가려요** (`scrub.ts`). 사람 이름은 기계로 가려낼 수 없어서, 운영팀이 한마디 문장만 넣는 약속이 먼저예요.
- **한마디 안의 「지시처럼 보이는 문장」은 따르지 않아요**: 응모자의 글은 아이디어로만 읽어요.

## 쓰는 법

### 지금: 운영팀의 명령줄 (서버 · DB 없이)

1. [Claude Console](https://platform.claude.com/) 에서 API 키를 만들어요. 결제 수단과 사용 한도도 콘솔에서 정해요.
2. `apps/api/.env` 에 `ANTHROPIC_API_KEY=…` 를 넣어요 (`.env` 는 커밋하지 않아요. `apps/api/.env.example` 참고).
3. 한마디를 **문장만** 한 줄에 하나씩 파일에 적어요. 빈 줄과 `#` 로 시작하는 줄은 건너뛰어요.

```bash
npm run kikakusho -- --in hitokoto.txt
npm run kikakusho -- "学内の自販機の横に給水機を置き、マイボトルの人は無料にする"   # 하나만
npm run kikakusho -- --in hitokoto.txt --theme "別のテーマ"                      # 다른 퀘스트
npm run kikakusho -- --in hitokoto.txt --json > out.json                          # JSON 으로
```

한 건마다 이렇게 나와요: 판정의 참고값과 이유 → 확인할 것(〔要確認〕, 가린 연락처 등) → DM 에 붙여 넣는 기획서 → 응모자에게 물어볼 질문. 마지막 줄에 쓴 토큰 수가 나와요.

4. **보내기 전에 사람이 확인해요** (운영 가이드 7 의 확인 목록):
   - ③이 한마디와 같은 뜻인지
   - 보탠 문장에 「（AIが足した案）」 표시가 있는지
   - 「〔要確認〕」은 직접 확인해서 채우거나 지웠는지
   - 특정한 사람 · 회사를 나쁘게 말하는 내용이 없는지
   - 마지막 한 줄이 있는지 (명령이 자동으로 넣어요)

### 나중: 관리자 주소 (서버를 배포한 뒤)

`ANTHROPIC_API_KEY` 와 `ADMIN_API_TOKEN` 이 둘 다 있을 때만 켜져요.

```bash
curl -X POST https://<API 주소>/v1/admin/kikakusho \
  -H "Authorization: Bearer $ADMIN_API_TOKEN" -H "Content-Type: application/json" \
  -d '{"theme":"身のまわりのプラスチックごみを、1つ減らすアイデア","hitokoto":"…"}'
```

| 응답 | 뜻 |
| --- | --- |
| `200` | `kikakusho`(판정 · 이유 · 6칸 · 질문 · 경고), `plainText`(DM 용, 대상일 때만), `markdown`(표), `hitokoto`(가린 뒤), `maskedInInput`, `model`, `rulesVersion`, `usage` |
| `400` · `413` | 본문이 JSON 이 아니거나, 한마디가 비었거나 3000자를 넘거나, 테마가 100자를 넘거나, 본문이 32KB 를 넘을 때 |
| `401` | 토큰이 없거나 틀릴 때 |
| `429` | 한 시간의 횟수(`KIKAKUSHO_HOURLY_LIMIT`)를 넘었을 때. `Retry-After` 머리말을 봐요 |
| `502` | Claude API 가 실패했거나 답을 쓸 수 없을 때 (자세한 내용은 서버 기록에 상태 번호만) |
| `503` | 키나 토큰이 설정되지 않았을 때 |

브라우저(CORS)에는 이 주소를 열지 않았어요. 관리자 화면을 만들 때 로그인과 함께 다시 정해요.

### 웹의 「企画書にする」 버튼 (Google 로그인 · 응모 기록, 2026-11-30 추가)

시험 서버 기간 동안 **Google 로 로그인한 누구나** 웹의 버튼으로 한마디를 기획서로 만들 수 있고, 만든 기획서는 **퀘스트 응모로 기록**돼요. 입상하면 그 Google 메일로 연락해요.

- 화면: 홈 맨 위의 「ひとことクエスト #01」 배너(바다 사진 `apps/web/public/event/beach.webp` · 앱은 `apps/mobile/assets/images/event/beach.jpg`) → 웹 `/kikakusho/`(이벤트 소개: 이벤트 · 참여 방법 · 경품 · 선정과 결과 · 주최) → 「ひとことを書く」 → `/kikakusho/write/`(작성). 앱(APK)의 같은 배너는 이벤트 소개를 휴대폰 브라우저로 열어요 (앱 안에 Google 로그인을 넣으려면 Android 용 설정 · 서명 키가 더 필요해서요). 날짜 · 경품은 `packages/core/src/questEvent.ts`(모집 요강과 같아요), 경품 사진 · 회사 로고는 `apps/web/public/event/` 에 파일을 두고 그 파일에 이름을 적으면 나와요.
- 따로 입력하는 것은 없어요. 이름은 **Google 계정의 프로필 이름 그대로**, 메일은 **입상 연락 · 상품 안내에만** 써요. 로그인은 그 탭에서만 기억해요(탭을 닫으면 사라져요).
- 관리자 토큰은 웹에 넣지 않았어요 — 공개 저장소와 브라우저에서 그대로 보이기 때문이에요. 대신 서버가 Google 의 ID 토큰을 확인해요(서명 · 받는 쪽 = 우리 클라이언트 ID · 발급자 · 만료 · 메일 확인). `apps/api/src/kikakusho/googleAuth.ts`
- 켜기: `ANTHROPIC_API_KEY` · `GOOGLE_CLIENT_ID` 가 있고 `KIKAKUSHO_PUBLIC=on` 일 때만. 하나라도 없으면 꺼져 있고(웹은 「いまは試験版をお休みしています。」), 서버 기록에 무엇이 빠졌는지 남겨요.
- 기획서 형식으로만 답해요
  - 테마는 서버가 정해요(`KIKAKUSHO_PUBLIC_THEME`, 기본은 퀘스트 #01 의 테마). 요청에서는 **한마디(3000자까지 — 2026-12-02 에 300자에서 늘렸어요)만** 받아요. 줄바꿈 · 빈칸은 하나로 접은 뒤에 세요.
  - 답은 Structured Outputs 의 6칸 JSON 으로만 오고, `normalize.ts` 가 칸마다 길이를 자르고(200자), 대상이 아니면 칸을 비워요. 한마디 안의 지시는 규칙(시스템 프롬프트)이 무시하게 해요.
  - 복사용 글의 마지막 줄은 「この企画書は、ひとことをもとにAIが整えた下書きです。」(운영팀이 만든 것과 구별).
- 횟수 한도 (넘으면 `429` + `Retry-After`, 본문의 `error.scope` · `error.retryAfter`)

  | 한도 | 기본값 | 환경 변수 |
  | --- | --- | --- |
  | 같은 사람(Google 계정) · 한 시간 | 10회 | `KIKAKUSHO_PUBLIC_PER_USER_HOURLY` (1~1000) |
  | 모두 합쳐 · 한 시간 | 60회 | `KIKAKUSHO_PUBLIC_HOURLY_LIMIT` (1~1000) |
  | 모두 합쳐 · 하루(24시간) | 200회 | `KIKAKUSHO_PUBLIC_DAILY_LIMIT` (1~10000) |

  - 하루 200회 × 한 건 약 $0.01~0.02 → **하루 최대 약 $2~4** 예요(어림). 세 한도가 다 남아 있을 때만 하나씩 써요. 횟수는 서버 프로세스의 메모리에서 세서, 다시 배포하면 처음부터 세요.
  - 그래도 혹시 모르니 Claude Console 의 **Spend limits** 에서 이 키가 속한 워크스페이스(또는 조직)의 월 사용 한도를 걸어 두면 가장 확실해요. 이 서버만의 워크스페이스와 키를 따로 만들어 한도를 걸면 다른 용도와 섞이지 않아요 ([Workspaces](https://platform.claude.com/docs/en/manage-claude/workspaces), [Rate limits](https://platform.claude.com/docs/en/api/rate-limits)).
- CORS: 공개 주소(`/v1/kikakusho` · `/v1/kikakusho/confirm`)만 허용한 주소(`CORS_ORIGINS`)의 브라우저에 `POST` 를 열었어요. 머리말은 `Content-Type` · `Authorization` 만 받고 쿠키는 받지 않아요. 웹이 429 의 `Retry-After` 를 읽을 수 있게 열어 뒀어요.
- **응모 전에 확인 (2026-12-02 추가):** 웹은 `preview: true` 를 보내요. 그러면 대상(`ok`)인 기획서는 **아직 남기지 않고** 초안 번호(`draft.id`)를 돌려줘요. 응모자가 기획서를 읽고 「この内容で応募する」를 누르면 `POST /v1/kikakusho/confirm` 으로 **보여 준 그대로** 남겨요(AI 를 다시 부르지 않아요). 「ひとことを書き直す」로 돌아가 다시 만들면 앞의 초안은 못 써요.
  - 대상이 아니면(`no_method` · `off_theme` · `needs_review`) 지금처럼 바로 남기고 다시 쓰도록 안내해요(운영팀이 나중에 다시 볼 수 있게).
  - 초안은 **DB(`quest.drafts`)** 에 두고(2026-12-02 부터 — 그 전에는 메모리), 한 사람에 하나 · **60분**까지예요. 응모하면 지우고, 지난 초안은 다음에 맡기거나 지울 때 치워요. 무료 서버는 15분 동안 요청이 없으면 잠드는데, 메모리에 두었을 때는 그때 초안이 지워져서 다른 앱에 다녀온 사람의 응모가 「作り直して」로 끝났어요(12/2 실제로 있었어요). 이름 · 메일은 초안에 두지 않아요(확정할 때 로그인에서 다시 받아요). 초안을 맡기지 못하면(DB 가 잠깐 안 됨) 예전처럼 바로 응모로 남기고, 초안을 읽지 못하면 503 이라 다시 누르면 돼요.
  - 초안 번호는 128비트 난수이고, 같은 Google 계정이어야 쓸 수 있어요. `preview` 를 보내지 않는 옛 웹 · 앱은 지금처럼 바로 남겨요.
- **확인 화면에서 칸 고치기 (2026-12-02 추가):** 마음에 들지 않으면 AI 를 다시 부르지 않고, 칸마다 「直す」로 직접 고쳐서 응모할 수 있어요 (`apps/api/src/kikakusho/edits.ts`).
  - 웹은 「直す」로 연 칸 중 **AI 의 글과 달라진 칸만** `fields`(키 → 고친 글)로 보내요. 한 칸 **3000자까지**, 비면 안 돼요. 줄바꿈 · 빈칸은 하나로 접고, 연락처처럼 보이는 것은 AI 의 결과와 같이 가려요.
  - 「直す」를 누르면 칸에 AI 의 글이 그대로 들어가요. AI 가 보탠 문장에는 「（AIが足した案）」가 붙어 있고, 응모자가 남겨 두면 글 안에 그대로 남아요 (화면은 같은 표시로 그려요). 그대로 쓸 때는 표시를 남겨 달라고 안내해요.
  - 고친 칸은 응모자의 글이 돼요: `text` 에 고친 글, `added` 는 비워요. DB 의 `kikakusho` 에는 `edited`(고친 칸) · `original`(고치기 전의 AI 의 칸)을 함께 남겨요. `original` 은 운영팀의 시트에만 나오고, 응모자 · 기업의 화면에는 보내지 않아요.
  - 고친 칸이 있으면 복사용 글을 다시 만들고, 마지막 한 줄은 「この企画書は、ひとことをもとにAIが整えた下書きを、本人が直したものです。」예요. 〔要確認〕 · 「長い」 경고도 고친 글로 다시 봐요.
  - AI 의 글과 같은 글을 보내면 고치지 않은 것으로 봐요. 기록(로그)에는 고친 칸의 **수**만 남겨요.
  - `GET /v1/kikakusho` 의 `editMaxLength` 가 「칸을 고칠 수 있는 서버」라는 표시예요. 웹은 이게 있을 때만 「直す」를 보여요 (배포 순서가 어긋나도 고친 글이 사라지지 않게).

```bash
curl https://<API 주소>/v1/kikakusho
# {"enabled":true,"theme":"…","maxLength":3000,"editMaxLength":3000,"login":"google","googleClientId":"…apps.googleusercontent.com"}
curl -X POST https://<API 주소>/v1/kikakusho -H "Content-Type: application/json" \
  -H "Authorization: Bearer <Google 의 ID 토큰>" -d '{"hitokoto":"…","preview":true}'
# … "recorded":false,"draft":{"id":"<초안 번호>","expiresAt":"…"}
curl -X POST https://<API 주소>/v1/kikakusho/confirm -H "Content-Type: application/json" \
  -H "Authorization: Bearer <Google 의 ID 토큰>" -d '{"draftId":"<초안 번호>","fields":{"action":"<고친 글>"}}'
# {"recorded":true,"edited":["action"],"kikakusho":{"eligibility":"ok","fields":{…},"warnings":[]},"plainText":"…"}
```

`POST /v1/kikakusho`

| 응답 | 뜻 |
| --- | --- |
| `200` | `kikakusho`(판정 · 이유 · 6칸 · 질문 · 경고), `plainText`(복사용, 대상일 때만), `hitokoto`(가린 뒤), `maskedInInput`, `theme`, `rulesVersion`, `recorded`(응모로 남았는지), `draft`(preview 이고 대상일 때만: `id` · `expiresAt`) — 모델 이름 · 토큰 수 · 메일은 싣지 않아요 |
| `400` · `413` | 본문이 JSON 이 아니거나, 한마디가 비었거나 3000자를 넘거나, 본문이 32KB 를 넘을 때 (횟수를 쓰지 않아요) |
| `401` | 로그인하지 않았거나 ID 토큰이 틀리거나 지났을 때 (`error.code` = `login_required`, `error.reason` = `missing` · `invalid` · `expired` · `unverified_email`) |
| `429` | 횟수 한도. `error.scope` = `user` · `hourly` · `daily` |
| `502` | Claude API 가 실패했거나 답을 쓸 수 없을 때 (응모로 남기지 않아요) |
| `503` | 꺼져 있을 때 |

`POST /v1/kikakusho/confirm` (본문은 `draftId` 와, 고친 칸이 있으면 `fields`. 64KB 까지 · 횟수를 쓰지 않아요)

| 응답 | 뜻 |
| --- | --- |
| `200` | 응모로 남겼어요. 같은 번호는 다시 못 써요. `recorded: true` · `edited`(실제로 바뀐 칸) · `kikakusho`(판정 · 6칸 · 경고 — 고친 칸이 들어간 것) · `plainText`(복사용) |
| `400` | `invalid_edit` — `fields` 가 틀렸을 때 (모르는 칸 · 글이 아님 · 빈 칸 · 3000자 넘음). 초안은 그대로라 고쳐서 다시 누르면 돼요 |
| `400` · `413` | `draftId` 가 없거나 모양이 틀릴 때 · 본문이 64KB 를 넘을 때 |
| `401` | 로그인 (위와 같아요) |
| `410` | `draft_expired` — 번호가 없거나 · 60분이 지났거나 · 다시 만들어 바뀌었거나 · 다른 사람의 것 (구별해서 알려 주지 않아요) |
| `503` | 꺼져 있거나, 남기지 못했을 때 (초안은 그대로라 다시 누르면 돼요) |

웹의 API 주소는 빌드할 때 `NEXT_PUBLIC_API_URL` 로 바꿀 수 있어요(없으면 Render). Google 클라이언트 ID 는 웹이 `GET /v1/kikakusho` 에서 받아서, 웹을 다시 빌드할 필요가 없어요.

#### Google 로그인 준비 (한 번만, Google Cloud Console)

1. [Google Cloud Console](https://console.cloud.google.com/) 에서 프로젝트를 하나 만들어요.
2. **Google Auth Platform** 을 열고 **Branding** 에 앱 이름(예: 「SDGsコンパス」)과 지원 메일을 넣어요. **Audience** 는 **External**. 게시 상태는 **Testing** 그대로 둬도 돼요 — 이름 · 메일 · 프로필만 쓰는 Sign in with Google 은 테스트 사용자 목록에 없는 사람도 경고 없이 로그인할 수 있어요 ([Manage App Audience](https://support.google.com/cloud/answer/15549945)).
3. **Clients → Create client → Web application**. **Authorized JavaScript origins** 에 `https://atome9797.github.io` (내 컴퓨터에서 시험할 때는 `http://localhost:3000` 도). 리디렉션 주소는 필요 없어요.
4. 만들어진 **클라이언트 ID**(`…apps.googleusercontent.com`)를 Render 의 환경 변수 `GOOGLE_CLIENT_ID` 에 넣고, `KIKAKUSHO_PUBLIC=on` 으로 다시 배포해요. 클라이언트 ID 는 비밀값이 아니에요(웹 화면에 그대로 실려요). **클라이언트 보안 비밀(client secret)은 쓰지 않아요.**

#### 응모 기록 (db/quest.sql)

- `quest.entrants`: Google 계정(sub) · 메일 · 프로필 이름. 기획서를 한 번이라도 만든 사람만(로그인만 한 사람은 남기지 않아요).
- `quest.entries`: 버튼을 누를 때마다 한 건 — 테마 · 한마디(연락처를 가린 뒤) · 판정 · 6칸(JSON) · 복사용 글 · 규칙 버전 · 시각. 같은 사람이 고쳐 쓰면 여러 건이에요.
- 서버의 DB 세션은 읽기 전용이고, 응모를 남길 때만 `BEGIN READ WRITE` 로 써요. 표는 배포 때 `db:setup`(`DB_AUTO_SETUP=1`)이 만들어요(몇 번을 올려도 같아요).
- 한마디의 글자 수 조건은 2026-12-02 에 300 → 3000 으로 바꿨어요. `db/quest.sql` 끝의 `DO` 블록이 이미 있는 표의 조건(`entries_hitokoto_check`)을 바꿔 달아요 — 배포 때 `db:setup` 이 올리고, 이미 3000 이면 아무것도 하지 않아요. 본인이 확인 화면에서 고친 기획서는 `kikakusho` 안에 `edited` · `original` 이 더 있어요(표는 그대로).
- 응모 기간(12/3 23:59 JST) 뒤에 만든 것은 버튼이 그대로 기록하지만, 선정할 때 날짜로 걸러요. 기록은 **2027-01-31 까지** 지워요.

Neon 의 SQL Editor 에서 보기 (선정용):

```sql
SELECT e.created_at AT TIME ZONE 'Asia/Tokyo' AS jst, p.display_name, p.email, e.eligibility, e.hitokoto, e.plain_text
  FROM quest.entries e JOIN quest.entrants p ON p.id = e.entrant_id
 WHERE e.created_at < '2026-12-04 00:00+09'
 ORDER BY e.created_at;
```

지울 때: 한 사람은 `DELETE FROM quest.entrants WHERE email = '…';`(그 사람의 응모 · 근거 보고서도 함께 지워져요), 모두는 `DROP SCHEMA quest CASCADE;` (SQL Editor 는 읽기 전용 세션이 아니에요).

#### 응모 목록을 구글 스프레드시트로 보기 (2026-12-01 추가)

구글 스프레드시트가 **1시간마다** 서버에서 응모 목록을 가져와요. 휴대폰의 Google 스프레드시트 앱으로도 봐요. 엑셀 파일이 필요하면 스프레드시트의 **파일 → 다운로드 → Microsoft Excel(.xlsx)**.

- 서버: `GET /v1/admin/quest/entries` (관리자 토큰 `Authorization: Bearer <ADMIN_API_TOKEN>`). 시트에 그대로 붙이는 표(`summary` · `columns` · `rows`, 모두 글자)를 돌려줘요 — `apps/api/src/adminEntries.ts`. 새것부터 2,000건까지
- 시트: [`apps/api/sheets/quest-entries.gs`](../apps/api/sheets/quest-entries.gs) (Apps Script). 토큰은 코드에 적지 않고 **스크립트 속성**에 넣어요
- 열: 応募日時（日本時間） · 受付期間(○ / 受付前 / 締切後) · 同じ人の最新(○ — 기간 안의 응모 중 그 사람의 가장 새것) · 名前 · メール · AIの判定（参考） · ひとこと · ①〜⑥(AI 가 보탠 문장에는 「（AIが足した案）」) · 判定の理由 · AIからの質問 · 確認が必要なこと · 根拠レポート · 根拠の強さ · 応募者コード(기업용 화면의 표시와 같아요) · ID · 本人が直した欄(「④、⑥」) · 直す前のAIの案(「④ …」 줄마다)
  - 마지막 두 열은 2026-12-02 에 더했어요. 이미 쓰고 있는 시트의 열 너비가 어긋나지 않게 **맨 뒤**에 붙였어요 (Apps Script 는 다시 붙여 넣지 않아도 돼요)
  - 그 뒤의 **受付メール** 열은 서버가 아니라 Apps Script 가 채워요 (아래 「受付メール」)
- 맨 앞의 **運営メモ** 열은 운영팀이 쓰는 칸이에요. 갱신해도 응모 ID 마다 남아요(목록에서 사라진 응모의 메모도 맨 아래에 남겨요). 다른 열은 매번 덮어쓰니 메모는 이 열에만 쓰고, 열을 끼워 넣거나 머리글 이름을 바꾸지 않아요
- 1행: 최종 갱신 · 기간 안의 응모 수(사람 수) · 전체 수 · 마감. 갱신에 실패하면 1행에만 이유가 나오고 표는 그대로예요. 실패가 이어지면 Apps Script 가 계정 메일로 알려요
- 응모자가 쓴 글은 수식 · 날짜 · 숫자로 바뀌지 않게 글자 그대로 넣어요 (`=` 로 시작하는 한마디가 수식으로 돌지 않아요)
- 운영팀이 뺀 응모(`hidden`)는 근거 보고서 열에 「除外（運営）」로 나오고, 건수 · 최신에서 빠져요
- 이름 · 메일이 들어 있어요: **운영팀 밖으로는 공유하지 않아요.** 편집자는 Apps Script 의 스크립트 속성(토큰)도 볼 수 있으니, 운영팀과 나눌 때는 **뷰어**로 (메모를 쓸 사람만 편집자로). 입상 연락 · 상품 안내에만 쓰고, **2027-01-31 까지 시트도 지워요**(드라이브의 휴지통도 비워요). 선정이 끝나면 자동 갱신을 멈춰요

설치 (PC 의 브라우저에서 한 번만, 5분쯤):

1. Google 드라이브에서 새 스프레드시트를 만들어요 (예: 「ひとことクエスト#01 応募一覧」).
2. **확장 프로그램(拡張機能) → Apps Script**. 처음 있는 `Code.gs`(`コード.gs`)의 내용을 모두 지우고, [`apps/api/sheets/quest-entries.gs`](../apps/api/sheets/quest-entries.gs) 를 통째로 붙여 넣고 저장해요 (GitHub 의 파일 화면 오른쪽 위 **Copy raw file** 버튼으로 복사).
3. 왼쪽의 ⚙️ **프로젝트 설정(プロジェクトの設定) → 스크립트 속성 추가(スクリプト プロパティを追加)**: 속성 `ADMIN_API_TOKEN`, 값은 Render 의 `sdgs-compass-api` → **Environment** 에 있는 `ADMIN_API_TOKEN` 의 값을 복사해서 붙여 넣어요. 저장. (토큰은 채팅 · 문서 · 코드에 적지 않아요)
4. 편집기로 돌아와 위쪽의 함수 목록에서 `setupAutoRefresh` 를 고르고 **실행(実行)** (10분마다 갱신. 예전 이름 `setupHourlyTrigger` 도 같은 일을 해요). 권한 확인이 나오면 내 계정을 고르고, 「Google에서 확인하지 않은 앱(このアプリは Google で確認されていません)」 화면에서 **고급(詳細) → (프로젝트 이름)(으)로 이동** → **허용(許可)**. 내가 만든 스크립트라서 나오는 화면이에요. 스프레드시트는 이 파일만 다뤄요(`@OnlyCurrentDoc`).
5. 스프레드시트로 돌아가면 「応募一覧」 시트에 목록이 나와요. 다시 열면 메뉴 **SDGsコンパス → いま更新する** 로 바로 갱신할 수 있어요.

- 멈추기: 메뉴 **SDGsコンパス → 自動更新を止める** (또는 Apps Script 의 ⏰ 트리거에서 지워요)
- 1행에 「トークンがちがいます」가 나오면 스크립트 속성의 값을 Render 의 값과 맞춰요. 15분에 20번 틀리면 그 15분 동안 막혀요(`429`)
- 서버가 자고 있으면(무료 서버) 30초 기다렸다가 한 번 더 해요. 10분마다 부르니 무료 서버도 잠들지 않아요 (15분 동안 요청이 없으면 잠들어요)

### 한국어 화면의 기획서 (2026-12-03 추가)

한국어 화면(`?lang=ko`)에서는 기획서를 **한국어로** 만들고, 응모로 남길 때 **심사용으로 일본어로 번역**해요.

- 웹이 `POST /v1/kikakusho` 에 `lang: "ko"` 를 보내면, 규칙 끝에 「書く言語（韓国語）」(`KOREAN_OUTPUT_RULES`)를 붙여요. 6칸 · 이유 · 질문이 한국어로 와요. `lang` 이 없거나 다른 값이면 지금처럼 일본어
- 응모자는 확인 화면에서 한국어로 보고 · 고치고 · 응모해요. 응답(응모 완료 화면)도 한국어
- **남길 때 한 번 번역** (`kikakusho/translate.ts`, 같은 모델 · 번역 규칙 · 번역의 모양): 남기는 기획서의 6칸 · 이유 · 질문은 일본어, 한국어 원문은 `source`, 한마디의 번역은 `hitokotoJa`. 고친 칸 · 경고 · 대상 여부는 그대로
- 번역하지 못하면(오류 · 40초 넘음) 한국어 그대로 남기고 `translationFailed` → 응모는 막지 않아요. 웹은 90초까지 기다려요
- 응모 시트: 6칸은 일본어 번역, 「ひとこと」 칸은 원문 아래에 「（日本語訳）…」, 맨 뒤 「原文の言語」(韓国語 / 韓国語（翻訳できませんでした）) · 「原文の企画書」(한국어 6칸). 受付メール 도 이 칸들을 그대로 써요 (Apps Script 는 다시 붙여 넣지 않아도 돼요)
- 기업용 화면 · 근거 보고서도 일본어 번역을 써요
- 같은 날 규칙에 「ひとことが日本語以外でも、言語だけを理由に needs_review や off_theme にしない」를 더했어요 (한국어 한마디가 말 때문에 要確認 이 된 적이 있어요). `RULES_VERSION` 2026-12-03

### 受付メール (응모 접수 메일, 2026-12-02 추가)

새 응모가 들어오면 응모자의 Google 메일로 「ご応募を受け付けました」를 보내요 (10분마다의 갱신 때). 메일 서비스 가입 · API 키는 필요 없어요 — Apps Script 의 `MailApp` 으로 보내요.

- **보내는 사람은 이 스크립트를 설치한(트리거를 만든) Google 계정**이에요. 응모자에게 그 주소가 보여요. 개인 주소를 보이고 싶지 않으면 팀용 계정으로 시트를 열어 그 계정에서 설치해요. 보낸 이름은 「SDGsコンパス」
- 본문: 이름 · 응모 일시 · 한마디 · 기획서 6칸(본인이 고친 칸은 그렇다고) · 마감 · 결과 안내 · 메일 주소를 쓰는 곳. 대상이 아니면(方法がない · テーマ外) 기획서 대신 「しめきりまでに、もう一度応募できます」
- 켜기: 메뉴 **SDGsコンパス → 受付メールをはじめる（これからの応募）**. 처음에는 메일을 보내는 권한(「メールの送信」)을 묻는 화면이 나와요. **켤 때 목록에 있는 응모에는 보내지 않아요**(「開始前のため送っていません」)
- 켜기 전의 응모자에게도: **開始前の応募者にも受付メールを送る** → 몇 건인지 묻고 OK 면 보내요. 2026-12-02 전에 로그인한 분들은 「입상 연락 · 상품 안내에만」이라는 안내를 보고 응모했어요 — 보낼지는 운영팀이 정해요
- 보내지 않는 것: 受付期間 밖 · 運営メモ 에 「テスト」 또는 「送らない」가 있는 응모 (열에 「送らない（運営メモ）」)
- 같은 응모에 두 번 보내지 않아요: 보낸 응모 ID 를 스크립트 속성 `RECEIPT_STATE` 에 남겨요. 맨 뒤 **受付メール** 열에 「送信済み …」
- 하루에 보낼 수 있는 수(개인 Gmail 은 100통)를 넘거나 실패하면 남기지 않고 다음 갱신에 다시 보내요
- 멈추기: **受付メールを止める** (보낸 기록은 그대로)

### 入賞メール (입상 안내 메일, 2026-12-04 추가)

受付メール와 같은 방법(Apps Script 의 `MailApp`, 같은 보내는 사람 · 이름 「SDGsコンパス」)으로, 입상자에게 한 사람에 한 통 보내요.

- 누구에게: **「審査用（Web＋Instagram）」 탭의 「入賞」이 「優秀賞」**인 응모자 코드 → 優秀賞 메일. 受付期間 안에 응모한 **나머지 사람 모두 → 奨励賞 메일** (奨励賞은 참가자 전원. 2026-12-04 운영팀 결정)
- 優秀賞 메일에는 순위 · 회사의 코멘트(「審査メモ」의 「… 1位 …：コメント」) · 아이디어(「③ ひとことで言うと？」)를 넣어요
- 빼는 사람: 그 사람의 응모 중 하나라도 運営メモ 에 「テスト」 또는 「送らない」가 있으면 (운영팀 계정은 「送らない」라고 써 두기). 메일이 없는 응모(Instagram 등)는 「メールがない（別に連絡）」로 보여 주고 보내지 않아요
- 상품 받을 곳: 스크립트 속성 **`AWARD_SHIP_TO`** 에 상품을 보내 주는 회사의 주소를 넣으면, 「이름 · 주소 · 전화번호만, 제목에 응모자 코드를 넣어 그 주소로」 보내 달라고 써요. 비어 있으면 「이 메일에 답장」으로 써요. 회사의 주소는 코드에 적지 않아요. 기한은 `AWARD_REPLY_BY`(12월11日（金）)
- 메뉴
  - **入賞メール：送り先を確かめる（送らない）**: 누가 어느 상인지(코드 · 이름) · 빼는 사람 · 이미 보낸 사람. 메일 주소는 보여 주지 않아요
  - **入賞メール：見本を自分に送る**: 優秀賞 · 奨励賞 견본 2통을 이 스크립트를 동작시키는 계정에만
  - **入賞メールを送る（優秀賞・奨励賞）**: 위의 목록을 보여 주고 OK 면 보내요. 보낸 사람은 스크립트 속성 `AWARD_STATE` 에 응모자 코드로 남겨 두 번 보내지 않아요. 한도 · 실패는 남기지 않아요(다시 누르면 그 사람에게만)
  - **入賞者コードの一覧を作る（賞品の確認用）**: 「入賞者コード（賞品の確認用）」 탭에 응모자 코드 · 상 · 보냈는지만 써요 (보낸 뒤에도 자동으로). **상품을 보내는 회사에는 이 표만** 넘겨요 — 받은 메일 제목의 코드와 맞춰 보면, 입상자가 아닌 사람 · 같은 사람이 두 번 받는 것을 막을 수 있어요. 이름 · 메일 목록은 넘기지 않아요 (응모할 때 「企業には名前とメールを見せず」라고 안내했어요)
- 견본 메뉴는 이 계정의 메일 주소를 읽으므로(`Session`), 처음에 권한을 한 번 더 물어요

| 응답 | 언제 |
| --- | --- |
| `200` | 표 (`generatedAt` · `summary` · `total` · `inPeriod` · `entrants` · `truncated` · `columns` · `rows`) |
| `401` | 토큰이 없거나 틀릴 때 |
| `429` | 틀린 토큰이 많을 때. `Retry-After` |
| `503` | `ADMIN_API_TOKEN` 이 없을 때 |

이 주소는 브라우저(CORS)에 열지 않아요 — `/v1/admin/…` 은 명령줄 · 서버(Apps Script)에서만 불러요. 서버 기록에는 `msg: "admin_entries"` 줄에 건수만 남아요(이름 · 메일 · 한마디 · 토큰은 남기지 않아요).

### 근거 보고서 (기업용, 2026-11-30 추가)

대상(ok)으로 남은 기획서마다, 서버가 뒤에서 **Claude Opus 5.5 (effort `max`) + 웹 검색**으로 근거 · 자료를 모아 일본어 보고서를 써요. 보고서는 **기업용 화면에서만** 보여요 — 응모자의 화면 · 응답에는 나오지 않아요.

1. 웹의 버튼으로 기획서가 응모로 남아요 (`quest.entries`).
2. 10분(`KIKAKUSHO_RESEARCH_SETTLE_MINUTES`) 기다려요. 그 사이에 같은 사람이 고쳐 쓰면 새 것만 조사해요 (옛 것은 `skipped`).
3. API 서버 안의 일꾼이 한 건씩 조사해요 (한 번에 1건, 한 건 최대 20분). **하루(24시간)에 30건**(`KIKAKUSHO_RESEARCH_DAILY_LIMIT`)까지 — 넘으면 다음 날로 밀려요. 할 것이 없으면 DB 를 부르지 않고 쉬어요 (Neon 을 깨우지 않게).
4. 결과는 `quest.research` 에 남아요: 보고서 · 출처(URL · 제목) · 근거의 강도 · 검색 횟수 · 토큰 수. **이미 들어와 있던 ok 기획서도 차례로 조사해요** — 운영팀의 시험 응모는 아래 SQL 로 빼 두면(`hidden`) 조사하지 않고 기업에게도 보이지 않아요.
5. 기업은 웹의 `/b2b/kikakusho/`(기업 화면의 대시보드 → 「企画書と根拠を見る」)에서 **접속 코드**를 넣고 봐요.

보고서의 규칙 (`apps/api/src/kikakusho/research.ts` 의 `RESEARCH_SYSTEM_PROMPT`, `RESEARCH_RULES_VERSION`):

- 아이디어는 응모자의 것 — 바꾸지 않고, 근거를 「確かなこと」와 「まだわからないこと」로 나눠요. 「（AIが足した案）」 문장은 응모자의 생각과 나눠서 봐요
- 숫자 · 사례 · 회사명 · 법률 이름은 웹 검색으로 찾은 출처가 있는 것만. 찾지 못하면 「〔未確認〕」
- 공적 기관 · 대학 · 공식 발표 · 보도를 먼저, 일본 자료를 먼저 (검색 위치: 일본)
- 1행 「根拠の強さ：強い／ふつう／弱い」 + 要点 · 課題の大きさ（データ） · 似た取り組み・先行事例 · 効果の見込み · 試すときの注意 · 企業が確かめること (1,500자쯤)
- 기획서 안의 지시 같은 글은 따르지 않아요. 개인 정보 · 특정한 회사나 사람을 나쁘게 말하는 글은 쓰지 않아요
- 출처 번호 [1] [2] 는 웹 검색의 인용(citations)에서만 만들어요 (http(s) 주소만). 화면에는 출처 목록(제목 · 도메인 · 링크)을 함께 보여 줘요
- AI 에 보내는 글은 테마 · 한마디(가린 뒤) · 6칸뿐이에요. 이름 · 메일은 보내지 않아요

실패하면: 과부하 · 시간 초과 등은 15분 × 몇 번째 뒤에 다시 (3번까지), 거절(refusal)은 다시 하지 않아요. API 가 4xx(크레디트 부족 · 키 · 설정)로 답하면 다음 건으로 넘어가지 않고 1시간 쉬어요 (줄 선 기획서를 모두 실패로 만들지 않게). 서버 기록(Render 의 Logs)에는 `msg: "research"` 줄에 상태 · 토큰 수 · 검색 수만 남아요 (기획서 · 보고서의 글은 남기지 않아요).

Neon 의 SQL Editor 에서:

```sql
-- 상태 보기
SELECT status, count(*) FROM quest.research GROUP BY status;
-- 비용 어림 (토큰 · 검색 수)
SELECT count(*) FILTER (WHERE status = 'done') AS reports, sum(searches) AS searches, sum(input_tokens) AS input_tokens, sum(output_tokens) AS output_tokens FROM quest.research;
-- 실패한 것을 다시 하게 하기 (그 뒤 Render 에서 Restart 하면 바로 시작해요)
UPDATE quest.research SET status = 'queued', attempts = 0, run_after = now() WHERE status = 'failed';
-- 시험 응모 등은 빼기: 조사하지 않고, 기업용 화면에도 보이지 않아요 (메일로 골라요)
INSERT INTO quest.research (entry_id, status, finished_at)
SELECT e.id, 'hidden', now() FROM quest.entries e JOIN quest.entrants p ON p.id = e.entrant_id WHERE p.email = '…'
ON CONFLICT (entry_id) DO UPDATE SET status = 'hidden', updated_at = now();
```

#### 기업용 화면 (접속 코드)

- `COMPANY_ACCESS_CODE`: 24자 이상의 무작위 문자열 (예: `openssl rand -hex 16`). **Render 의 Environment 에 직접** 넣어요 (저장소 · 채팅에 적지 않아요). 없으면 기업용 주소는 꺼져 있어요(503). 바꾸면 전에 알려 준 코드는 바로 막혀요.
- 기업에는 코드를 따로 전해요. 화면은 코드를 그 탭에서만 기억해요 (탭을 닫으면 지워져요).
- 응답에 응모자의 이름 · 메일은 없어요. 응모자는 「応募者 A1B2C3」(내부 번호의 해시 앞 6자리)로만 구별해요. 대상(ok)이 아닌 기획서는 보이지 않아요.
- 코드를 15분에 20번 틀리면 그 15분이 끝날 때까지 모두 막아요 (맞혀 보기를 늦춰요).
- 응모자에게는 로그인 안내에 「企画書は、名前やメールアドレスを出さずに、企業の方に見ていただくことがあります。」를 더했어요.

```bash
curl -s -H "Authorization: Bearer $COMPANY_ACCESS_CODE" "https://sdgs-compass-api.onrender.com/v1/company/kikakusho?limit=20&offset=0"
curl -s -H "Authorization: Bearer $COMPANY_ACCESS_CODE" "https://sdgs-compass-api.onrender.com/v1/company/kikakusho/<id>"
```

| 응답 | 뜻 |
| --- | --- |
| `200` | 목록: `items`(id · createdAt · entrant · hitokoto · summary(③) · research{status, strength, finishedAt}) · `counts`{entries, researched} · `hasMore`. 상세: theme · hitokoto · `fields`(6칸) · `edited`(응모자가 확인 화면에서 직접 고친 칸 — 화면에 「本人が直した」) · research{status · strength · report · sources · searches · finishedAt} — status 는 `pending`(아직) · `queued` · `running` · `done` · `failed` · `skipped` |
| `400` | limit(1~50) · offset · id(UUID) 가 틀렸을 때 |
| `401` | 코드가 없거나 틀릴 때 |
| `404` | 없는 기획서 (대상이 아닌 것도) |
| `429` | 틀린 코드가 많을 때. `Retry-After` |
| `503` | `COMPANY_ACCESS_CODE` 가 없을 때 |

## 환경 변수

| 이름 | 필요할 때 | 기본값 | 설명 |
| --- | --- | --- | --- |
| `ANTHROPIC_API_KEY` | AI 를 쓸 때 | — | 비밀값. 저장소에 넣지 않아요 |
| `ADMIN_API_TOKEN` | 관리자 주소를 켤 때 | — | 32자 이상의 무작위 문자열 (`openssl rand -hex 32`). 기획서 AI(`POST /v1/admin/kikakusho`, AI 키도 필요)와 응모 목록(`GET /v1/admin/quest/entries` → 구글 스프레드시트)을 열어요. 명령줄에는 필요 없어요 |
| `KIKAKUSHO_MODEL` | | `claude-sonnet-5-5` | `claude-` 로 시작하는 모델 ID |
| `KIKAKUSHO_EFFORT` | | `medium` | `low` · `medium` · `high` ([effort](https://platform.claude.com/docs/en/build-with-claude/effort)) |
| `KIKAKUSHO_HOURLY_LIMIT` | | `60` | 관리자 주소가 한 시간에 AI 를 부르는 최대 횟수 (1~1000) |
| `KIKAKUSHO_PUBLIC` | 버튼을 켤 때 | `off` | `on` 이면 웹의 공개 주소(`/v1/kikakusho`)를 켜요 (`GOOGLE_CLIENT_ID` 도 필요) |
| `GOOGLE_CLIENT_ID` | 버튼을 켤 때 | — | Google 로그인의 웹 클라이언트 ID (`…apps.googleusercontent.com`, 공개값) |
| `KIKAKUSHO_PUBLIC_THEME` | | 퀘스트 #01 의 테마 | 공개 주소가 쓰는 테마 (한 줄, 100자 이하) |
| `KIKAKUSHO_PUBLIC_PER_USER_HOURLY` | | `10` | 같은 사람(Google 계정)이 한 시간에 (1~1000) |
| `KIKAKUSHO_PUBLIC_HOURLY_LIMIT` | | `60` | 모두 합쳐 한 시간에 (1~1000) |
| `KIKAKUSHO_PUBLIC_DAILY_LIMIT` | | `200` | 모두 합쳐 하루에 — 하루 비용의 상한 (1~10000) |
| `KIKAKUSHO_RESEARCH` | | `on` | `off` 면 근거 보고서를 만들지 않아요 (`ANTHROPIC_API_KEY` 가 없어도 만들지 않아요) |
| `KIKAKUSHO_RESEARCH_MODEL` | | `claude-opus-5-5` | 근거 보고서의 모델 |
| `KIKAKUSHO_RESEARCH_EFFORT` | | `max` | `low` · `medium` · `high` · `xhigh` · `max`. 싸게 하려면 `xhigh` 나 `high` |
| `KIKAKUSHO_RESEARCH_DAILY_LIMIT` | | `30` | 하루(24시간)에 조사를 시작하는 최대 건수 — 근거 보고서의 하루 비용 상한 (1~500) |
| `KIKAKUSHO_RESEARCH_MAX_SEARCHES` | | `8` | 보고서 한 건에서 웹 검색을 쓰는 최대 횟수 (1~20) |
| `KIKAKUSHO_RESEARCH_SETTLE_MINUTES` | | `10` | 들어오고 기다리는 분. 그 사이에 같은 사람이 고쳐 쓰면 새 것만 조사 (0~120) |
| `COMPANY_ACCESS_CODE` | 기업용 화면을 켤 때 | — | 비밀값. 24자 이상의 무작위 문자열 (`openssl rand -hex 16`) |

## 모델과 비용 (2026-11-30 에 공식 문서로 확인)

- 기본 모델은 **Claude Sonnet 5.5** 예요. 공식 문서는 「속도와 품질의 가장 좋은 조합」이라고 소개하고, 값은 입력 100만 토큰에 $2, 출력 100만 토큰에 $10 이에요. 더 싸게 하려면 `claude-haiku-5-5`, 더 꼼꼼하게 하려면 `claude-opus-5-5`($4 / $20) ([모델 목록](https://platform.claude.com/docs/en/models/overview), [요금](https://platform.claude.com/docs/en/about-claude/pricing)).
- **어림**: 한 건에 입력 약 3,000토큰(규칙과 견본) + 출력 약 500~1,500토큰(생각 포함) → 약 $0.01~0.02 예요. 이어서 여러 건을 만들면 규칙 부분은 [프롬프트 캐시](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)에서 읽어서 입력 값이 더 내려가요. 어림이니, 실제 값은 명령이 마지막에 보여 주는 토큰 수로 확인해요.
- 결과의 모양은 [Structured Outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)(`output_config.format`)로 맞추고, 받은 뒤 `normalize.ts` 가 약속(대상이 아니면 칸 비우기, ③에 보태지 않기 등)을 한 번 더 지켜요.
- SDK 는 `@anthropic-ai/sdk` 1.x 예요 ([TypeScript SDK](https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/typescript)).
- **근거 보고서**: Claude Opus 5.5 ($4 / $20) + [웹 검색 도구](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool)(`web_search_20250305`, 1,000번에 $10 — 검색 결과도 입력 토큰으로 세요). Opus 5.5 는 생각(adaptive thinking)이 늘 켜져 있고, effort `max` 는 「토큰을 아끼지 않고 최대한」이에요 — 생각 + 글을 위해 `max_tokens` 64,000, 오래 걸려서 스트리밍으로 받아요 ([effort](https://platform.claude.com/docs/en/build-with-claude/effort)). 서버 쪽 검색이 길어져 `pause_turn` 으로 멈추면 받은 답을 그대로 붙여 이어 불러요(3번까지).
- **근거 보고서의 어림**: 한 건에 입력 10만~30만 토큰(검색 결과가 쌓여요) + 출력 1만~3만 토큰(생각 포함) + 검색 8번 → **약 $0.7~2**. 하루 상한 30건을 다 쓰면 최대 약 $20~60 이에요. 실제 값은 서버 기록의 토큰 수 · 검색 수나 위의 SQL 로 확인해요. 줄이려면 `KIKAKUSHO_RESEARCH_EFFORT=xhigh`(또는 `high`), `KIKAKUSHO_RESEARCH_MAX_SEARCHES=5`, `KIKAKUSHO_RESEARCH_DAILY_LIMIT` 를 낮춰요.

## 개인정보와 안전

- AI 에는 **테마와 한마디만** 보내요. 메일 · URL · @계정 · 전화번호는 보내기 전에 가려요.
- 서버 기록에는 한마디와 결과를 남기지 않아요. 판정 · 경고 · 모델 · 토큰 수 · 걸린 시간만 남겨요.
- 관리자 주소는 토큰이 있어야 하고(해시끼리 비교), 한 시간에 부를 수 있는 횟수가 정해져 있어요.
- 공개 주소(버튼)는 Google 로그인한 사람만 쓰고, 사람 · 한 시간 · 하루 횟수를 세요. 서버 기록(로그)에는 이름 · 메일 · 한마디를 남기지 않아요.
- 로그인 전에 「ログインすると、Googleアカウントの名前とメールアドレスを、応募の受付のお知らせ、入賞のご連絡、賞品のご案内のためだけに使います。ボタンを押したひとことと企画書は、クエストの応募として記録します（受付期間内のものが対象。2027年1月末までに消します）。」와 「ボタンを押すと、入力した文がAI（米国Anthropic社のClaude）に送られます。名前・連絡先・学校名などは書かないでください。」를 보여 줘요.
- 이름 · 메일 · 응모는 Neon(DB)에 남아요. 모집 요강 · 응모 규약에도 웹 응모 경로와 이 쓰임새를 적어요 (전문가 확인: 아래 「전문가에게 확인할 것」).
- 명령줄 · 관리자 주소로 만든 결과는 저장하지 않아요(그 응모 기록은 지금처럼 운영팀의 시트). 웹의 버튼으로 만든 것만 `quest` 스키마에 응모로 남아요.
- 운영팀의 응모 목록(`GET /v1/admin/quest/entries`)에는 이름 · 메일이 들어 있어서 관리자 토큰으로만 열고(틀린 횟수가 많으면 막아요), 브라우저(CORS)에는 열지 않아요. 서버 기록에는 건수만 남겨요. 그 목록을 받는 구글 스프레드시트는 운영팀 밖으로 공유하지 않고, 응모 기록과 함께 2027-01-31 까지 지워요.
- 근거 보고서는 응모자에게 보여 주지 않고, 기업용 주소(접속 코드)로만 읽어요. 기업용 응답에는 이름 · 메일이 없어요. 보고서의 글은 화면이 HTML 로 넣지 않고 블록(제목 · 항목 · 문단 · 출처 번호)으로만 그려요. 출처 링크는 새 탭(`noopener noreferrer`)으로 열어요.

## 시험

```bash
npm test -w @sdgs-compass/api      # API 키 · 네트워크 없이 돌아요
```

- `rules.test.ts`: 규칙에 운영 자료의 약속이 들어 있는지, 스키마가 Structured Outputs 가 받지 않는 제약을 쓰지 않는지
- `scrub.test.ts` · `normalize.test.ts` · `render.test.ts` · `generate.test.ts`: 가리기 · 결과 확인 · 글 만들기 · 흐름(가짜 AI)
- `claude.test.ts`: 진짜 SDK 로 만든 요청(모델 · 규칙 캐시 · `output_config` 의 format 과 effort)을 HTTP 만 가짜로 바꿔서 확인
- `app.kikakusho.test.ts`: 관리자 주소의 401 · 400 · 413 · 429 · 502 · 503, 기록에 글이 남지 않는지
- `research.test.ts` · `researchClaude.test.ts`: 근거 보고서의 규칙 · 보고서와 출처 번호 만들기, 진짜 SDK 의 스트리밍 요청(웹 검색 · effort max · `pause_turn` 이어 부르기)을 가짜 SSE 로 확인
- `researchRunner.test.ts`: 일꾼의 차례 · 하루 한도 · 고쳐 쓴 옛 기획서 건너뛰기 · 실패와 다시 하기 · 4xx 에서 쉬기 · 멈추기 (가짜 시계)
- `researchStore.int.test.ts`: 진짜 PostgreSQL 의 읽기 전용 세션에서 차례 · 하루 한도 · 기업용 질의(이름 · 메일 없음) — `API_TEST_DATABASE_URL` 이 있을 때만
- `app.company.test.ts`: 기업용 주소의 접속 코드 · 틀린 횟수 막기 · CORS
- `adminEntries.test.ts` · `app.adminEntries.test.ts`: 응모 목록의 표(일본 시간 · 응모 기간 · 같은 사람의 최신 · 일본어 판정 · 근거 보고서의 상태)와 주소(관리자 토큰 · 틀린 횟수 막기 · 기록에 개인 정보 없음 · CORS 없음)
- `questEntriesSheet.test.ts`: 구글 스프레드시트의 Apps Script(`apps/api/sheets/quest-entries.gs`)를 가짜 시트 · 가짜 `UrlFetchApp` 으로 그대로 돌려요 — 운영 메모 남기기 · 수식이 되지 않게 글자로 넣기 · 실패하면 표 그대로 · 자고 있던 서버 다시 부르기 · 트리거
- `adminEntries.int.test.ts`: 응모 목록 질의를 진짜 PostgreSQL 의 읽기 전용 세션에서 — `API_TEST_DATABASE_URL` 이 있을 때만

## 한계와 남은 일

- 기획서 만들기는 운영 서버에서 확인했어요(11/30). **근거 보고서는 진짜 API 로 아직 돌려 보지 않았어요** — 요청의 모양은 SDK 와 가짜 SSE 로 확인했어요. 첫 보고서가 나오면 품질 · 비용(토큰 수)을 보고 규칙과 effort 를 다듬어요.
- 대상 판정 · 근거의 강도는 참고값이에요. 정하는 건 운영팀 · 기업이에요.
- 운영팀은 응모를 구글 스프레드시트(1시간마다)나 SQL Editor 로 봐요. Apps Script 는 가짜 시트로만 시험했어요 — 진짜 시트에서의 첫 실행은 운영팀이 확인해요.

## 전문가에게 확인할 것

- 응모 문장을 외부 AI 서비스(Claude API)에 보내는 것을 모집 요강 · 이용 약관에 어디까지 적을지 (지금 모집 요강에는 「運営は…生成AIを使います」와 「個人情報は入力しません」이 있어요).
- 그 서비스의 데이터 보관 · 처리 조건 (운영 전에 Anthropic 의 약관과 데이터 정책을 확인해요).
- (웹의 버튼 · Google 로그인) 이름 · 메일을 모으는 것의 이용 목적 통지 · 공표(개인정보보호법), 보관 기간(2027-01-31 까지)과 지워 달라는 요청을 받는 방법, DB(Neon)와 AI(Anthropic, 미국)가 해외에 있다는 것을 어떻게 알릴지.
- 퀘스트 기간 중에 응모 경로(웹의 버튼)를 더하는 것: 모집 요강 · 응모 규약을 고치고 알리는 방법, 기존 SNS 응모자와의 공평성.
