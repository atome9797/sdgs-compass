// 진짜 PostgreSQL 로 확인하는 시험: ① 빈 DB 를 처음 준비하기 ② 연결마다 거는 세션 설정.
// API_TEST_DATABASE_URL 이 없으면 건너뛰어요. ①은 이름이 겹치지 않는 임시 DB 를 만들었다가 끝나면 지워요.
import { readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applySessionSetup, sessionSetupSql } from "./dbSession";
import { setupDatabase } from "./dbSetup";
import { EXAMPLE_OK } from "./kikakusho/rules";
import { normalizeKikakusho } from "./kikakusho/normalize";
import { createPgEntryStore } from "./questEntries";

const url = process.env.API_TEST_DATABASE_URL;
const FILES = {
  schema: readFileSync(new URL("../../../db/schema.sql", import.meta.url), "utf8"),
  seed: readFileSync(new URL("../../../db/seed.sql", import.meta.url), "utf8"),
  quest: readFileSync(new URL("../../../db/quest.sql", import.meta.url), "utf8"),
};

describe.skipIf(!url)("setupDatabase (PostgreSQL)", () => {
  const name = `sdgs_setup_test_${process.pid}_${Date.now()}`;
  let admin: pg.Client;
  let target: pg.Client | undefined;

  beforeAll(async () => {
    admin = new pg.Client({ connectionString: url });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${name}`);
    const targetUrl = new URL(url!);
    targetUrl.pathname = `/${name}`;
    target = new pg.Client({ connectionString: targetUrl.toString() });
    await target.connect();
  });

  afterAll(async () => {
    await target?.end().catch(() => {});
    await admin?.query(`DROP DATABASE IF EXISTS ${name}`).catch(() => {});
    await admin?.end().catch(() => {});
  });

  it("빈 DB 에 진짜 스키마 · 시드 · 응모 기록 표를 올리고, 두 번째에는 응모 기록 표만 (그대로) 확인해요", async () => {
    expect(await setupDatabase(target!, FILES)).toBe("created");
    const { rows } = await target!.query("SELECT count(*)::int AS n FROM sdgs");
    expect(rows[0].n).toBe(17);
    expect((await target!.query("SELECT to_regclass('quest.entries') IS NOT NULL AS ok")).rows[0].ok).toBe(true);
    expect(await setupDatabase(target!, FILES)).toBe("already");
  });

  it("읽기 전용 세션에서도 응모 기록만은 (BEGIN READ WRITE 로) 남기고, 같은 사람은 한 줄이에요", async () => {
    const targetUrl = new URL(url!);
    targetUrl.pathname = `/${name}`;
    const pool = new pg.Pool({ connectionString: targetUrl.toString(), max: 1 });
    applySessionSetup(pool, 5000, () => {});
    const store = createPgEntryStore(pool);
    const kikakusho = normalizeKikakusho(JSON.parse(JSON.stringify(EXAMPLE_OK)));
    // 사람 · 메일은 가짜 값이에요
    const entrant = { sub: "test-sub-1", email: "tester@example.com", name: "テスト 太郎" };
    try {
      await store.save({ entrant, theme: "学食の食べ残しを減らすには？", hitokoto: "ごはんの量を選べるようにする", kikakusho, plainText: "【ひとこと】…", rulesVersion: "test" });
      await store.save({ entrant: { ...entrant, name: "テスト 花子" }, theme: "学食の食べ残しを減らすには？", hitokoto: "小盛りを安くする", kikakusho, plainText: null, rulesVersion: "test" });
      const people = await pool.query("SELECT display_name FROM quest.entrants");
      expect(people.rows).toEqual([{ display_name: "テスト 花子" }]);
      const entries = await pool.query("SELECT eligibility, kikakusho->>'eligibility' AS e2 FROM quest.entries ORDER BY created_at");
      expect(entries.rows).toEqual([
        { eligibility: "ok", e2: "ok" },
        { eligibility: "ok", e2: "ok" },
      ]);
      // 그냥 쓰는 질의는 여전히 거절돼요
      await expect(pool.query("DELETE FROM quest.entries")).rejects.toThrow(/read-only/);
    } finally {
      await pool.end();
    }
  });
});

describe.skipIf(!url)("세션 설정 (PostgreSQL)", () => {
  it("연결마다 읽기 전용 · 질의 시간 제한이 걸려서, 쓰는 질의는 DB 가 거절해요", async () => {
    const pool = new pg.Pool({ connectionString: url, max: 1 });
    const errors: Error[] = [];
    applySessionSetup(pool, 1234, (error) => errors.push(error));
    const client = await pool.connect();
    try {
      expect((await client.query("SHOW default_transaction_read_only")).rows[0].default_transaction_read_only).toBe("on");
      expect((await client.query("SHOW statement_timeout")).rows[0].statement_timeout).toBe("1234ms");
      await expect(client.query("CREATE TABLE ro_check (x int)")).rejects.toThrow(/read-only/);
    } finally {
      client.release();
      await pool.end();
    }
    expect(errors).toEqual([]);
  });

  it("시간 제한은 0 이상의 정수만 받아요", () => {
    expect(sessionSetupSql(5000)).toBe("SET default_transaction_read_only = on; SET statement_timeout = 5000");
    expect(() => sessionSetupSql(-1)).toThrow();
    expect(() => sessionSetupSql(1.5)).toThrow();
  });
});
