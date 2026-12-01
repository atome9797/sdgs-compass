// 운영팀의 응모 목록 질의를 진짜 PostgreSQL 로 확인해요 (읽기 전용 세션 · 새것부터 · 전체 건수 · 응모자 표시 · 근거 보고서의 상태).
// API_TEST_DATABASE_URL 이 없으면 건너뛰어요. 이름이 겹치지 않는 임시 DB 를 만들었다가 끝나면 지워요. 사람 · 메일은 가짜 값이에요.
import { readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPgAdminEntriesReader } from "./adminEntries";
import { applySessionSetup } from "./dbSession";
import { setupDatabase } from "./dbSetup";
import { normalizeKikakusho } from "./kikakusho/normalize";
import { EXAMPLE_OK } from "./kikakusho/rules";
import { createPgResearchStore } from "./researchStore";

const url = process.env.API_TEST_DATABASE_URL;
const FILES = {
  schema: readFileSync(new URL("../../../db/schema.sql", import.meta.url), "utf8"),
  seed: readFileSync(new URL("../../../db/seed.sql", import.meta.url), "utf8"),
  quest: readFileSync(new URL("../../../db/quest.sql", import.meta.url), "utf8"),
};
const OK = normalizeKikakusho(JSON.parse(JSON.stringify(EXAMPLE_OK)));

describe.skipIf(!url)("admin entries reader (PostgreSQL)", () => {
  const name = `sdgs_admin_entries_test_${process.pid}_${Date.now()}`;
  let admin: pg.Client;
  let target: pg.Client;
  let pool: pg.Pool;

  beforeAll(async () => {
    admin = new pg.Client({ connectionString: url });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${name}`);
    const targetUrl = new URL(url!);
    targetUrl.pathname = `/${name}`;
    target = new pg.Client({ connectionString: targetUrl.toString() });
    await target.connect();
    await setupDatabase(target, FILES);
    // 서버와 같은 읽기 전용 세션
    pool = new pg.Pool({ connectionString: targetUrl.toString(), max: 2 });
    applySessionSetup(pool, 5000, () => {});
  });

  afterAll(async () => {
    await pool?.end().catch(() => {});
    await target?.end().catch(() => {});
    await admin?.query(`DROP DATABASE IF EXISTS ${name}`).catch(() => {});
    await admin?.end().catch(() => {});
  });

  beforeEach(async () => {
    await target.query("TRUNCATE quest.entrants CASCADE");
  });

  /** 시험용 응모 한 건 (minutesAgo 분 전). 돌려주는 값 = entry id */
  async function addEntry(sub: string, minutesAgo: number, eligibility = "ok"): Promise<string> {
    const entrant = await target.query(
      `INSERT INTO quest.entrants (google_sub, email, display_name) VALUES ($1, $2, $3)
       ON CONFLICT (google_sub) DO UPDATE SET last_seen_at = now() RETURNING id`,
      [sub, `${sub}@example.com`, `テスト ${sub}`],
    );
    const kikakusho = eligibility === "ok" ? OK : { ...OK, eligibility };
    const entry = await target.query(
      `INSERT INTO quest.entries (entrant_id, theme, hitokoto, eligibility, kikakusho, plain_text, rules_version, created_at)
       VALUES ($1, 'テーマ', $2, $3, $4::jsonb, NULL, 'test', now() - make_interval(mins => $5::int)) RETURNING id`,
      [entrant.rows[0].id, `ひとこと ${sub} ${minutesAgo}`, eligibility, JSON.stringify(kikakusho), minutesAgo],
    );
    return String(entry.rows[0].id);
  }

  it("읽기 전용 세션에서 새것부터 · 이름 · 메일 · 기획서 · 근거 보고서의 상태를 읽어요. 응모자 표시는 기업용 화면과 같아요", async () => {
    const older = await addEntry("a", 60);
    const other = await addEntry("b", 50, "no_method");
    const newer = await addEntry("a", 10);
    await target.query(`INSERT INTO quest.research (entry_id, status, strength, finished_at) VALUES ($1, 'done', 'strong', now())`, [older]);

    const reader = createPgAdminEntriesReader(pool);
    const page = await reader.list(10);
    expect(page.total).toBe(3);
    expect(page.rows.map((row) => row.id)).toEqual([newer, other, older]);
    const [first, second, third] = page.rows;
    expect(first).toMatchObject({ name: "テスト a", email: "a@example.com", eligibility: "ok", hitokoto: "ひとこと a 10", researchStatus: null, researchStrength: null });
    expect(first.createdAt).toBeInstanceOf(Date);
    expect(first.entrantId).toBe(third.entrantId);
    expect(first.kikakusho).toEqual(JSON.parse(JSON.stringify(OK)));
    expect(second).toMatchObject({ eligibility: "no_method", researchStatus: null });
    expect(third).toMatchObject({ researchStatus: "done", researchStrength: "strong" });
    expect(first.entrant).toMatch(/^[0-9A-F]{6}$/);

    // 기업용 화면의 응모자 표시와 같아요 (운영팀이 두 화면을 맞춰 볼 수 있게)
    const company = await createPgResearchStore(pool).list({ limit: 10, offset: 0 });
    expect(company.items.find((item) => item.id === older)?.entrant).toBe(third.entrant);
  });

  it("상한(limit)보다 많으면 새것부터 그만큼, total 은 전체 건수. 없으면 빈 목록과 0", async () => {
    const reader = createPgAdminEntriesReader(pool);
    expect(await reader.list(10)).toEqual({ rows: [], total: 0 });
    await addEntry("x", 30);
    const latest = await addEntry("y", 5);
    const page = await reader.list(1);
    expect(page.total).toBe(2);
    expect(page.rows.map((row) => row.id)).toEqual([latest]);
  });
});
