# 한마디 → 기획서 AI (Claude API) — 2026-11-30

> 퀘스트에 온 한마디(1~2문장)를 **6칸 기획서**로 정리하는 AI 예요. 규칙은 팀이 퀘스트 #01 을 운영하며 써 온 자료에서 뽑았어요.
> 지금은 **운영팀이 쓰는 도구**(명령줄 · 관리자 주소)예요. 학생이 직접 쓰는 화면은 아직 없어요 — 「AI 로 정리하고, 운영팀이 확인해서 돌려준다」는 지금의 설명 그대로예요.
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
| `400` · `413` | 본문이 JSON 이 아니거나, 한마디가 비었거나 300자를 넘거나, 테마가 100자를 넘거나, 본문이 8KB 를 넘을 때 |
| `401` | 토큰이 없거나 틀릴 때 |
| `429` | 한 시간의 횟수(`KIKAKUSHO_HOURLY_LIMIT`)를 넘었을 때. `Retry-After` 머리말을 봐요 |
| `502` | Claude API 가 실패했거나 답을 쓸 수 없을 때 (자세한 내용은 서버 기록에 상태 번호만) |
| `503` | 키나 토큰이 설정되지 않았을 때 |

브라우저(CORS)에는 이 주소를 열지 않았어요. 관리자 화면을 만들 때 로그인과 함께 다시 정해요.

### 웹의 「企画書にする」 버튼 (Google 로그인 · 응모 기록, 2026-11-30 추가)

시험 서버 기간 동안 **Google 로 로그인한 누구나** 웹의 버튼으로 한마디를 기획서로 만들 수 있고, 만든 기획서는 **퀘스트 응모로 기록**돼요. 입상하면 그 Google 메일로 연락해요.

- 화면: 웹 `/kikakusho/` (홈의 「ひとことを企画書に」 카드). 앱(APK)의 같은 카드는 이 웹 화면을 휴대폰 브라우저로 열어요 (앱 안에 Google 로그인을 넣으려면 Android 용 설정 · 서명 키가 더 필요해서요).
- 따로 입력하는 것은 없어요. 이름은 **Google 계정의 프로필 이름 그대로**, 메일은 **입상 연락 · 상품 안내에만** 써요. 로그인은 그 탭에서만 기억해요(탭을 닫으면 사라져요).
- 관리자 토큰은 웹에 넣지 않았어요 — 공개 저장소와 브라우저에서 그대로 보이기 때문이에요. 대신 서버가 Google 의 ID 토큰을 확인해요(서명 · 받는 쪽 = 우리 클라이언트 ID · 발급자 · 만료 · 메일 확인). `apps/api/src/kikakusho/googleAuth.ts`
- 켜기: `ANTHROPIC_API_KEY` · `GOOGLE_CLIENT_ID` 가 있고 `KIKAKUSHO_PUBLIC=on` 일 때만. 하나라도 없으면 꺼져 있고(웹은 「いまは試験版をお休みしています。」), 서버 기록에 무엇이 빠졌는지 남겨요.
- 기획서 형식으로만 답해요
  - 테마는 서버가 정해요(`KIKAKUSHO_PUBLIC_THEME`, 기본은 퀘스트 #01 의 테마). 요청에서는 **한마디(300자)만** 받아요.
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
- CORS: 공개 주소만 허용한 주소(`CORS_ORIGINS`)의 브라우저에 `POST` 를 열었어요. 머리말은 `Content-Type` · `Authorization` 만 받고 쿠키는 받지 않아요. 웹이 429 의 `Retry-After` 를 읽을 수 있게 열어 뒀어요.

```bash
curl https://<API 주소>/v1/kikakusho
# {"enabled":true,"theme":"…","maxLength":300,"login":"google","googleClientId":"…apps.googleusercontent.com"}
curl -X POST https://<API 주소>/v1/kikakusho -H "Content-Type: application/json" \
  -H "Authorization: Bearer <Google 의 ID 토큰>" -d '{"hitokoto":"…"}'
```

| 응답 | 뜻 |
| --- | --- |
| `200` | `kikakusho`(판정 · 이유 · 6칸 · 질문 · 경고), `plainText`(복사용, 대상일 때만), `hitokoto`(가린 뒤), `maskedInInput`, `theme`, `rulesVersion`, `recorded`(응모로 남았는지) — 모델 이름 · 토큰 수 · 메일은 싣지 않아요 |
| `400` · `413` | 본문이 JSON 이 아니거나, 한마디가 비었거나 300자를 넘거나, 본문이 4KB 를 넘을 때 (횟수를 쓰지 않아요) |
| `401` | 로그인하지 않았거나 ID 토큰이 틀리거나 지났을 때 (`error.code` = `login_required`, `error.reason` = `missing` · `invalid` · `expired` · `unverified_email`) |
| `429` | 횟수 한도. `error.scope` = `user` · `hourly` · `daily` |
| `502` | Claude API 가 실패했거나 답을 쓸 수 없을 때 (응모로 남기지 않아요) |
| `503` | 꺼져 있을 때 |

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
- 응모 기간(12/3 23:59 JST) 뒤에 만든 것은 버튼이 그대로 기록하지만, 선정할 때 날짜로 걸러요. 기록은 **2027-01-31 까지** 지워요.

Neon 의 SQL Editor 에서 보기 (선정용):

```sql
SELECT e.created_at AT TIME ZONE 'Asia/Tokyo' AS jst, p.display_name, p.email, e.eligibility, e.hitokoto, e.plain_text
  FROM quest.entries e JOIN quest.entrants p ON p.id = e.entrant_id
 WHERE e.created_at < '2026-12-04 00:00+09'
 ORDER BY e.created_at;
```

지울 때: 한 사람은 `DELETE FROM quest.entrants WHERE email = '…';`(그 사람의 응모도 함께 지워져요), 모두는 `DROP SCHEMA quest CASCADE;` (SQL Editor 는 읽기 전용 세션이 아니에요).

## 환경 변수

| 이름 | 필요할 때 | 기본값 | 설명 |
| --- | --- | --- | --- |
| `ANTHROPIC_API_KEY` | AI 를 쓸 때 | — | 비밀값. 저장소에 넣지 않아요 |
| `ADMIN_API_TOKEN` | 관리자 주소를 켤 때 | — | 32자 이상의 무작위 문자열 (`openssl rand -hex 32`). 명령줄에는 필요 없어요 |
| `KIKAKUSHO_MODEL` | | `claude-sonnet-5-5` | `claude-` 로 시작하는 모델 ID |
| `KIKAKUSHO_EFFORT` | | `medium` | `low` · `medium` · `high` ([effort](https://platform.claude.com/docs/en/build-with-claude/effort)) |
| `KIKAKUSHO_HOURLY_LIMIT` | | `60` | 관리자 주소가 한 시간에 AI 를 부르는 최대 횟수 (1~1000) |
| `KIKAKUSHO_PUBLIC` | 버튼을 켤 때 | `off` | `on` 이면 웹의 공개 주소(`/v1/kikakusho`)를 켜요 (`GOOGLE_CLIENT_ID` 도 필요) |
| `GOOGLE_CLIENT_ID` | 버튼을 켤 때 | — | Google 로그인의 웹 클라이언트 ID (`…apps.googleusercontent.com`, 공개값) |
| `KIKAKUSHO_PUBLIC_THEME` | | 퀘스트 #01 의 테마 | 공개 주소가 쓰는 테마 (한 줄, 100자 이하) |
| `KIKAKUSHO_PUBLIC_PER_USER_HOURLY` | | `10` | 같은 사람(Google 계정)이 한 시간에 (1~1000) |
| `KIKAKUSHO_PUBLIC_HOURLY_LIMIT` | | `60` | 모두 합쳐 한 시간에 (1~1000) |
| `KIKAKUSHO_PUBLIC_DAILY_LIMIT` | | `200` | 모두 합쳐 하루에 — 하루 비용의 상한 (1~10000) |

## 모델과 비용 (2026-11-30 에 공식 문서로 확인)

- 기본 모델은 **Claude Sonnet 5.5** 예요. 공식 문서는 「속도와 품질의 가장 좋은 조합」이라고 소개하고, 값은 입력 100만 토큰에 $2, 출력 100만 토큰에 $10 이에요. 더 싸게 하려면 `claude-haiku-5-5`, 더 꼼꼼하게 하려면 `claude-opus-5-5`($4 / $20) ([모델 목록](https://platform.claude.com/docs/en/models/overview), [요금](https://platform.claude.com/docs/en/about-claude/pricing)).
- **어림**: 한 건에 입력 약 3,000토큰(규칙과 견본) + 출력 약 500~1,500토큰(생각 포함) → 약 $0.01~0.02 예요. 이어서 여러 건을 만들면 규칙 부분은 [프롬프트 캐시](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)에서 읽어서 입력 값이 더 내려가요. 어림이니, 실제 값은 명령이 마지막에 보여 주는 토큰 수로 확인해요.
- 결과의 모양은 [Structured Outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)(`output_config.format`)로 맞추고, 받은 뒤 `normalize.ts` 가 약속(대상이 아니면 칸 비우기, ③에 보태지 않기 등)을 한 번 더 지켜요.
- SDK 는 `@anthropic-ai/sdk` 1.x 예요 ([TypeScript SDK](https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/typescript)).

## 개인정보와 안전

- AI 에는 **테마와 한마디만** 보내요. 메일 · URL · @계정 · 전화번호는 보내기 전에 가려요.
- 서버 기록에는 한마디와 결과를 남기지 않아요. 판정 · 경고 · 모델 · 토큰 수 · 걸린 시간만 남겨요.
- 관리자 주소는 토큰이 있어야 하고(해시끼리 비교), 한 시간에 부를 수 있는 횟수가 정해져 있어요.
- 공개 주소(버튼)는 Google 로그인한 사람만 쓰고, 사람 · 한 시간 · 하루 횟수를 세요. 서버 기록(로그)에는 이름 · 메일 · 한마디를 남기지 않아요.
- 로그인 전에 「ログインすると、Googleアカウントの名前とメールアドレスを、入賞のご連絡と賞品のご案内のためだけに使います。ボタンを押したひとことと企画書は、クエストの応募として記録します（受付期間内のものが対象。2027年1月末までに消します）。」와 「ボタンを押すと、入力した文がAI（米国Anthropic社のClaude）に送られます。名前・連絡先・学校名などは書かないでください。」를 보여 줘요.
- 이름 · 메일 · 응모는 Neon(DB)에 남아요. 모집 요강 · 응모 규약에도 웹 응모 경로와 이 쓰임새를 적어요 (전문가 확인: 아래 「전문가에게 확인할 것」).
- 명령줄 · 관리자 주소로 만든 결과는 저장하지 않아요(그 응모 기록은 지금처럼 운영팀의 시트). 웹의 버튼으로 만든 것만 `quest` 스키마에 응모로 남아요.

## 시험

```bash
npm test -w @sdgs-compass/api      # API 키 · 네트워크 없이 돌아요
```

- `rules.test.ts`: 규칙에 운영 자료의 약속이 들어 있는지, 스키마가 Structured Outputs 가 받지 않는 제약을 쓰지 않는지
- `scrub.test.ts` · `normalize.test.ts` · `render.test.ts` · `generate.test.ts`: 가리기 · 결과 확인 · 글 만들기 · 흐름(가짜 AI)
- `claude.test.ts`: 진짜 SDK 로 만든 요청(모델 · 규칙 캐시 · `output_config` 의 format 과 effort)을 HTTP 만 가짜로 바꿔서 확인
- `app.kikakusho.test.ts`: 관리자 주소의 401 · 400 · 413 · 429 · 502 · 503, 기록에 글이 남지 않는지

## 한계와 남은 일

- **진짜 API 로는 아직 돌려 보지 않았어요** (키가 없어서요). 요청의 모양은 SDK 와 가짜 HTTP 로 확인했어요. 첫 실행에서 견본 2~3건으로 품질을 보고 규칙을 다듬어요.
- 대상 판정은 참고값이에요. 정하는 건 운영팀이에요.
- 학생이 직접 쓰는 화면, 결과 저장, 관리자 화면은 아직 없어요.

## 전문가에게 확인할 것

- 응모 문장을 외부 AI 서비스(Claude API)에 보내는 것을 모집 요강 · 이용 약관에 어디까지 적을지 (지금 모집 요강에는 「運営は…生成AIを使います」와 「個人情報は入力しません」이 있어요).
- 그 서비스의 데이터 보관 · 처리 조건 (운영 전에 Anthropic 의 약관과 데이터 정책을 확인해요).
- (웹의 버튼 · Google 로그인) 이름 · 메일을 모으는 것의 이용 목적 통지 · 공표(개인정보보호법), 보관 기간(2027-01-31 까지)과 지워 달라는 요청을 받는 방법, DB(Neon)와 AI(Anthropic, 미국)가 해외에 있다는 것을 어떻게 알릴지.
- 퀘스트 기간 중에 응모 경로(웹의 버튼)를 더하는 것: 모집 요강 · 응모 규약을 고치고 알리는 방법, 기존 SNS 응모자와의 공평성.
