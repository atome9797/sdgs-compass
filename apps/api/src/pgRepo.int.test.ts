// 진짜 PostgreSQL 에 db/schema.sql · db/seed.sql 을 올린 DB 로 돌리는 시험이에요.
// API_TEST_DATABASE_URL 이 없으면 건너뛰어요 (CI 의 api 작업과, 내 컴퓨터에서 DB 를 띄웠을 때만 돌아요).
// 모든 줄은 트랜잭션 안에서 넣고 끝나면 ROLLBACK 해서, DB 에 아무것도 남기지 않아요.
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPgRepo } from "./pgRepo";

const url = process.env.API_TEST_DATABASE_URL;

// 알아보기 쉬운 고정 id (가상의 사람·기업·과제)
const ADMIN = "e0000000-0000-0000-0000-0000000000a1";
const OWNER = "e0000000-0000-0000-0000-0000000000b1";
const JUDGE = "e0000000-0000-0000-0000-0000000000b2";
const STUDENT = "e0000000-0000-0000-0000-0000000000c1";
const COMPANY = "e0000000-0000-0000-0000-0000000000d1";
const OPEN = "e0000000-0000-0000-0000-000000000001";
const JUDGING = "e0000000-0000-0000-0000-000000000002";
const DRAFT = "e0000000-0000-0000-0000-000000000003";
const PENDING = "e0000000-0000-0000-0000-000000000004";
const MINE = [OPEN, JUDGING, DRAFT, PENDING];

// CI 에서는 DB 시험이 조용히 건너뛰어지지 않게 해요: API_TEST_REQUIRE_DB=1 인데 주소가 없으면 실패해요
describe.runIf(process.env.API_TEST_REQUIRE_DB === "1")("CI 설정", () => {
  it("API_TEST_DATABASE_URL 이 있어요 (DB 시험을 건너뛰지 않아요)", () => {
    expect(url ?? "").not.toBe("");
  });
});

describe.skipIf(!url)("pgRepo (PostgreSQL)", () => {
  let client: pg.Client;

  beforeAll(async () => {
    client = new pg.Client({ connectionString: url });
    await client.connect();
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO users (id, email, role, status, locale, email_verified_at) VALUES
         ($1, 'admin@api-test.example',   'admin', 'active', 'ja', now()),
         ($2, 'owner@api-test.example',   'b2b',   'active', 'ja', now()),
         ($3, 'judge@api-test.example',   'b2b',   'active', 'ja', now()),
         ($4, 'student@api-test.example', 'b2c',   'active', 'ja', now())`,
      [ADMIN, OWNER, JUDGE, STUDENT],
    );
    await client.query(
      `INSERT INTO student_profiles (user_id, nickname, university_name, faculty, grad_year, scoutable, portfolio_visibility)
       VALUES ($1, 'Tester', 'サンプル大学', '経営学部', 2028, false, 'private')`,
      [STUDENT],
    );
    await client.query(
      `INSERT INTO companies (id, owner_id, name, status, approved_at, approved_by, industry, region, source_lang)
       VALUES ($1, $2, 'テスト海洋フーズ（架空）', 'approved', now(), $3, '食品', '神奈川県', 'ja')`,
      [COMPANY, OWNER, ADMIN],
    );
    await client.query(`INSERT INTO company_members (company_id, user_id, member_role) VALUES ($1, $2, 'owner'), ($1, $3, 'judge')`, [COMPANY, OWNER, JUDGE]);

    // 과제 4개: 모두 초안으로 만든 뒤, 스키마의 상태 전이 규칙대로 올려요 (draft → pending_review → open → judging)
    // OPEN 의 날짜는 일본 시간으로 바꾸면 하루가 넘어가는 시각으로 정해서, 날짜를 JST 로 자르는지도 같이 봐요.
    await client.query(
      `INSERT INTO challenges (id, company_id, created_by, title, summary, background, mission, skill_name, impact_points, cover_hue, created_at, opens_at, closes_at) VALUES
         ($1, $5, $6, 'テスト課題A', '要約A', '背景A', '課題A', '包装デザイン', 150, 180, '2099-03-01T00:00:00Z', '2026-01-10T16:30:00Z', '2099-03-31T15:30:00Z'),
         ($2, $5, $6, 'テスト課題B', '要約B', NULL, NULL, NULL, 120, 200, now() - interval '2 days', now() - interval '2 days', now() + interval '10 days'),
         ($3, $5, $6, 'テスト課題C（下書き）', '要約C', NULL, NULL, NULL, 120, 200, now() - interval '2 days', now() - interval '2 days', now() + interval '10 days'),
         ($4, $5, $6, 'テスト課題D（承認待ち）', '要約D', NULL, NULL, NULL, 120, 200, now() - interval '2 days', now() - interval '2 days', now() + interval '10 days')`,
      [OPEN, JUDGING, DRAFT, PENDING, COMPANY, OWNER],
    );
    await client.query(`INSERT INTO challenge_sdgs (challenge_id, position, sdg_id) VALUES ($1, 1, 14), ($1, 2, 12), ($2, 1, 13), ($3, 1, 14), ($4, 1, 14)`, [OPEN, JUDGING, DRAFT, PENDING]);
    await client.query(`INSERT INTO challenge_skills (challenge_id, skill_code) VALUES ($1, 'research'), ($1, 'design')`, [OPEN]);
    await client.query(`INSERT INTO challenge_deliverables (challenge_id, position, body) VALUES ($1, 2, '動画 URL（任意）'), ($1, 1, '企画書 PDF')`, [OPEN]);
    await client.query(`INSERT INTO challenge_rewards (challenge_id, kind, amount_yen) VALUES ($1, 'prize', 100000), ($1, 'internship', NULL)`, [OPEN]);
    await client.query(`INSERT INTO challenge_judges (challenge_id, company_id, user_id) VALUES ($1, $2, $3)`, [JUDGING, COMPANY, JUDGE]);
    await client.query(`UPDATE challenges SET status = 'pending_review' WHERE id = ANY($1::uuid[])`, [[OPEN, JUDGING, PENDING]]);
    await client.query(`UPDATE challenges SET status = 'open', approved_by = $2, approved_at = now() WHERE id = ANY($1::uuid[])`, [[OPEN, JUDGING], ADMIN]);
    await client.query(`UPDATE challenges SET status = 'judging' WHERE id = $1`, [JUDGING]);

    await client.query(
      `INSERT INTO content_translations (entity, entity_id, field, locale, body) VALUES
         ('challenge', $1, 'title', 'ko', '시험 과제 A'),
         ('challenge', $1, 'skill_name', 'ko', '포장 디자인')`,
      [OPEN],
    );
    // 응모 1건 (제출 건에는 파일이 꼭 있어야 해서 버전 1 도 같이 넣어요)
    const proposal = "e0000000-0000-0000-0000-0000000000f1";
    await client.query(`INSERT INTO proposals (id, challenge_id, submitter_id, team_name, title, summary) VALUES ($1, $2, $3, 'チームA', '提案', '概要')`, [proposal, OPEN, STUDENT]);
    await client.query(`INSERT INTO proposal_versions (proposal_id, file_key, file_name, mime_type, size_bytes, sha256) VALUES ($1, 'files/api-test', 'plan.pdf', 'application/pdf', 1024, repeat('a', 64))`, [proposal]);
  });

  afterAll(async () => {
    await client.query("ROLLBACK");
    await client.end();
  });

  it("DB 에 닿아요", async () => {
    await expect(createPgRepo(client).ping()).resolves.toBeUndefined();
  });

  it("과제 하나를 앱의 모양으로 읽어요 (딸린 표 · 번역 · 응모 수 · JST 날짜)", async () => {
    const challenge = await createPgRepo(client).getChallenge(OPEN);
    expect(challenge).toEqual({
      id: OPEN,
      companyId: COMPANY,
      title: { ja: "テスト課題A", ko: "시험 과제 A" },
      summary: "要約A",
      background: "背景A",
      mission: "課題A",
      deliverables: ["企画書 PDF", "動画 URL（任意）"],
      sdgIds: [14, 12],
      skills: ["design", "research"],
      prizeYen: 100000,
      rewards: ["prize", "internship"],
      skillName: { ja: "包装デザイン", ko: "포장 디자인" },
      participation: "both",
      impactPoints: 150,
      // 2026-01-10 16:30 UTC = 2026-01-11 01:30 JST, 2099-03-31 15:30 UTC = 2099-04-01 00:30 JST
      opensOn: "2026-01-11",
      closesOn: "2099-04-01",
      status: "open",
      applicants: 1,
      hue: 180,
    });
  });

  it("상금이 없으면 0, 딸린 줄이 없으면 빈 배열", async () => {
    const challenge = await createPgRepo(client).getChallenge(JUDGING);
    expect(challenge).toMatchObject({ id: JUDGING, status: "judging", prizeYen: 0, rewards: [], skills: [], deliverables: [], sdgIds: [13], applicants: 0, background: "", mission: "" });
    expect(challenge).not.toHaveProperty("skillName");
  });

  it("초안 · 승인 대기 과제는 읽을 수 없어요", async () => {
    const repo = createPgRepo(client);
    expect(await repo.getChallenge(DRAFT)).toBeNull();
    expect(await repo.getChallenge(PENDING)).toBeNull();
    expect(await repo.getChallenge("e0000000-0000-0000-0000-000000000999")).toBeNull();
  });

  it("목록은 공개된 것만, 모집 중이 심사 중보다 먼저", async () => {
    const page = await createPgRepo(client).listChallenges({ limit: 50, offset: 0 });
    expect(page.items.map((item) => item.id).filter((id) => MINE.includes(id))).toEqual([OPEN, JUDGING]);
  });

  it("한 줄 더 읽어서 '더 있는지'를 알려 줘요", async () => {
    const repo = createPgRepo(client);
    const first = await repo.listChallenges({ limit: 1, offset: 0 });
    expect(first.items).toHaveLength(1);
    expect(first.hasMore).toBe(true);
    const far = await repo.listChallenges({ limit: 50, offset: 10_000 });
    expect(far).toEqual({ items: [], hasMore: false });
  });

  it("승인이 풀린(정지된) 기업의 과제는 목록에서 빠져요", async () => {
    await client.query("SAVEPOINT suspended");
    await client.query(`UPDATE companies SET status = 'suspended' WHERE id = $1`, [COMPANY]);
    const repo = createPgRepo(client);
    expect(await repo.getChallenge(OPEN)).toBeNull();
    const page = await repo.listChallenges({ limit: 50, offset: 0 });
    expect(page.items.map((item) => item.id).filter((id) => MINE.includes(id))).toEqual([]);
    await client.query("ROLLBACK TO SAVEPOINT suspended");
    expect(await repo.getChallenge(OPEN)).not.toBeNull();
  });

  it("id 는 값으로만 넘어가요 (SQL 문장에 섞이지 않아요)", async () => {
    // UUID 가 아닌 값은 HTTP 층(app.ts)에서 먼저 막지만, 여기까지 와도 DB 가 값으로 받아서 거절해요
    await client.query("SAVEPOINT bad_id");
    await expect(createPgRepo(client).getChallenge("' OR 1=1 --")).rejects.toThrow(/uuid/i);
    await client.query("ROLLBACK TO SAVEPOINT bad_id");
    expect((await client.query("SELECT count(*)::int AS n FROM challenges WHERE id = ANY($1::uuid[])", [MINE])).rows[0].n).toBe(4);
  });
});
