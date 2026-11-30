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
  -- 연락처를 가린 뒤의 한마디
  hitokoto       text NOT NULL CHECK (char_length(hitokoto) BETWEEN 1 AND 300),
  eligibility    text NOT NULL CHECK (eligibility IN ('ok', 'no_method', 'off_theme', 'needs_review')),
  -- 6칸 · 이유 · 질문 · 경고 (서버의 Kikakusho 모양 그대로)
  kikakusho      jsonb NOT NULL CHECK (jsonb_typeof(kikakusho) = 'object'),
  -- 복사용 글 (대상일 때만)
  plain_text     text,
  rules_version  text NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS entries_entrant_created_idx ON quest.entries (entrant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS entries_created_idx ON quest.entries (created_at DESC);
