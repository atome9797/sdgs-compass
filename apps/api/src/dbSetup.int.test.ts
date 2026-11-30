// 진짜 PostgreSQL 로 확인하는 시험: ① 빈 DB 를 처음 준비하기 ② 연결마다 거는 세션 설정.
// API_TEST_DATABASE_URL 이 없으면 건너뛰어요. ①은 이름이 겹치지 않는 임시 DB 를 만들었다가 끝나면 지워요.
import { readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applySessionSetup, sessionSetupSql } from "./dbSession";
import { setupDatabase } from "./dbSetup";

const url = process.env.API_TEST_DATABASE_URL;
const FILES = {
  schema: readFileSync(new URL("../../../db/schema.sql", import.meta.url), "utf8"),
  seed: readFileSync(new URL("../../../db/seed.sql", import.meta.url), "utf8"),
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

  it("빈 DB 에 진짜 스키마 · 시드를 올리고, 두 번째에는 아무것도 하지 않아요", async () => {
    expect(await setupDatabase(target!, FILES)).toBe("created");
    const { rows } = await target!.query("SELECT count(*)::int AS n FROM sdgs");
    expect(rows[0].n).toBe(17);
    expect(await setupDatabase(target!, FILES)).toBe("already");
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
