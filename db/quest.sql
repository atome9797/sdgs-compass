-- ============================================================================
-- 퀘스트 응모 기록 (시험 서버 전용) — 2026-11-30
-- ----------------------------------------------------------------------------
-- 웹의 「ひとことを企画書に」 버튼으로 만든 한마디 · 기획서와, Google 로그인한 사람의 이름(프로필 이름 그대로) · 메일.
-- 입상 연락과 상품 안내에만 써요. 2027-01-31 까지 지워요 (docs/ai-kikakusho.md 의 「응모 기록」).
-- 본 설계(db/schema.sql 의 users · oauth_accounts …)와 섞지 않으려고 quest 스키마에 따로 둬요.
-- 몇 번을 올려도 같은 결과(IF NOT EXISTS)라서, 배포할 때마다 db:setup 이 올려요.
-- 서버는 읽기 전용 세션이라, 여기에 쓸 때만 BEGIN READ WRITE 로 트랜잭션을 열어요 (apps/api/src/questEntries.ts).
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS quest;

-- Google 로그인한 사람 (기획서를 한 번이라도 만든 사람만)
CREATE TABLE IF NOT EXISTS quest.entrants (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Google 계정의 바뀌지 않는 번호 (ID 토큰의 sub)
  google_sub    text NOT NULL UNIQUE CHECK (google_sub <> ''),
  email         text NOT NULL CHECK (position('@' IN email) > 1),
  -- Google 계정의 프로필 이름 그대로 (따로 받지 않아요)
  display_name  text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 100),
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_seen_at  timestamptz NOT NULL DEFAULT now()
);

-- 버튼을 누를 때마다 한 건 (같은 사람이 고쳐 쓰면 여러 건 — 운영팀이 골라요)
CREATE TABLE IF NOT EXISTS quest.entries (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entrant_id     uuid NOT NULL REFERENCES quest.entrants(id) ON DELETE CASCADE,
  theme          text NOT NULL CHECK (char_length(theme) BETWEEN 1 AND 100),
  -- 연락처를 가린 뒤의 한마디 (3000자까지 — 2026-12-02 에 300 에서 늘렸어요. 이미 있는 표는 아래의 「한마디의 글자 수」가 고쳐요)
  hitokoto       text NOT NULL CHECK (char_length(hitokoto) BETWEEN 1 AND 3000),
  eligibility    text NOT NULL CHECK (eligibility IN ('ok', 'no_method', 'off_theme', 'needs_review')),
  -- 6칸 · 이유 · 질문 · 경고 (서버의 Kikakusho 모양 그대로). 본인이 확인 화면에서 고쳤으면 edited(고친 칸) · original(고치기 전의 AI 의 칸)도
  kikakusho      jsonb NOT NULL CHECK (jsonb_typeof(kikakusho) = 'object'),
  -- 복사용 글 (대상일 때만)
  plain_text     text,
  rules_version  text NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS entries_entrant_created_idx ON quest.entries (entrant_id, created_at DESC);

-- 응모 전에 확인하는 기획서(초안) — 웹의 확인 화면 (2026-12-02 추가)
-- 무료 서버는 15분 동안 요청이 없으면 잠들고, 메모리에 둔 초안은 그때 사라졌어요. 그래서 DB 에 둬요.
-- - 60분 동안만 쓰고, 응모하면 지워요. 지난 초안은 다음에 맡기거나 지울 때 치워요 (apps/api/src/kikakusho/drafts.ts)
-- - 이름 · 메일은 두지 않아요 (확정할 때 로그인에서 다시 받아요). Google 의 sub 와 기획서(한마디 · 6칸)만
CREATE TABLE IF NOT EXISTS quest.drafts (
  -- 128비트 난수 (base64url)
  id          text PRIMARY KEY CHECK (id ~ '^[A-Za-z0-9_-]{16,64}$'),
  -- 맡긴 사람 (Google 의 sub). 같은 사람이어야 응모할 수 있어요
  owner_sub   text NOT NULL CHECK (char_length(owner_sub) BETWEEN 1 AND 255),
  -- 테마 · 한마디 · 기획서 · 복사용 글 · 규칙 버전 (서버의 DraftContent 모양 그대로)
  content     jsonb NOT NULL CHECK (jsonb_typeof(content) = 'object'),
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS drafts_owner_idx ON quest.drafts (owner_sub);
CREATE INDEX IF NOT EXISTS drafts_expires_idx ON quest.drafts (expires_at);

-- 한마디의 글자 수 (2026-12-02): 300자 → 3000자. 위의 CREATE TABLE 은 이미 있는 표를 바꾸지 않아서, 조건을 바꿔 달아요.
-- 이름은 PostgreSQL 이 붙인 그대로(entries_hitokoto_check). 이미 3000 이면 아무것도 하지 않아요 (배포할 때마다 올려도 같은 결과)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'quest.entries'::regclass AND conname = 'entries_hitokoto_check' AND pg_get_constraintdef(oid) LIKE '%3000%'
  ) THEN
    ALTER TABLE quest.entries DROP CONSTRAINT IF EXISTS entries_hitokoto_check;
    ALTER TABLE quest.entries ADD CONSTRAINT entries_hitokoto_check CHECK (char_length(hitokoto) BETWEEN 1 AND 3000);
  END IF;
END
$$;
CREATE INDEX IF NOT EXISTS entries_created_idx ON quest.entries (created_at DESC);

-- ----------------------------------------------------------------------------
-- 근거 보고서 (2026-11-30 추가): 대상(ok)인 기획서마다 AI(Claude + 웹 검색)가 근거 · 자료를 모아 써요.
-- 기업용 화면(접속 코드)에서만 보여요. 응모자에게는 보이지 않고, 이름 · 메일은 기업에게 보내지 않아요.
-- 줄이 없는 ok 기획서 = 아직 조사하지 않은 것. 서버가 하나씩 꺼내서 조사해요 (apps/api/src/researchStore.ts).
-- 기획서(quest.entries)를 지우면 함께 지워져요.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS quest.research (
  entry_id       uuid PRIMARY KEY REFERENCES quest.entries(id) ON DELETE CASCADE,
  -- queued: 다시 할 차례를 기다려요 · running: 조사 중 · done: 끝 · failed: 조사하지 못했어요
  -- skipped: 같은 사람이 곧바로 고쳐 쓴 새 기획서가 있어서 새 것만 조사했어요
  -- hidden: 운영팀이 뺀 것 (시험 응모 등) — 조사하지 않고, 기업용 화면에도 보이지 않아요
  status         text NOT NULL CHECK (status IN ('queued', 'running', 'done', 'failed', 'skipped', 'hidden')),
  attempts       integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  -- 이때부터 (다시) 해요. 실패한 뒤에는 잠깐 쉬어요
  run_after      timestamptz NOT NULL DEFAULT now(),
  started_at     timestamptz,
  finished_at    timestamptz,
  model          text,
  effort         text,
  -- 근거의 강도 (AI 의 판단)
  strength       text CHECK (strength IN ('strong', 'medium', 'weak')),
  -- 보고서 (일본어. 「## 見出し」 · 「- 箇条書き」 · 출처 번호 [1])
  report         text CHECK (report IS NULL OR char_length(report) <= 20000),
  -- 출처 [{ "n": 1, "url": "https://…", "title": "…" }]
  sources        jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(sources) = 'array'),
  searches       integer NOT NULL DEFAULT 0,
  input_tokens   bigint NOT NULL DEFAULT 0,
  output_tokens  bigint NOT NULL DEFAULT 0,
  -- 실패의 종류만 남겨요 (내용 · 요청은 남기지 않아요)
  error          text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS research_status_run_after_idx ON quest.research (status, run_after);
CREATE INDEX IF NOT EXISTS research_started_idx ON quest.research (started_at);
CREATE INDEX IF NOT EXISTS entries_ok_created_idx ON quest.entries (created_at) WHERE eligibility = 'ok';
