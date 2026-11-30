import { describe, expect, it } from "vitest";
import { type SqlRunner, setupDatabase } from "./dbSetup";

const FILES = { schema: "CREATE TABLE challenges (id int);", seed: "INSERT INTO sdgs VALUES (1);", quest: "CREATE TABLE IF NOT EXISTS quest.entries (id int);" };

/** 가짜 DB: 받은 질의를 기억하고, 준비 여부와 실패할 질의를 정해 둬요 */
function fakeDb(options: { ready: boolean; failOn?: string }) {
  const sent: string[] = [];
  const db: SqlRunner = {
    async query(sql) {
      sent.push(sql);
      if (options.failOn !== undefined && sql === options.failOn) throw new Error("boom");
      if (sql.startsWith("SELECT to_regclass")) return { rows: [{ ready: options.ready }] };
      return { rows: [] };
    },
  };
  return { db, sent };
}

describe("setupDatabase", () => {
  it("이미 준비된 DB 에는 퀘스트 응모 기록 표만 올려요 (몇 번을 올려도 같아요)", async () => {
    const { db, sent } = fakeDb({ ready: true });
    expect(await setupDatabase(db, FILES)).toBe("already");
    expect(sent.slice(1)).toEqual(["BEGIN", FILES.quest, "COMMIT"]);
  });

  it("빈 DB 에는 스키마 → 시드 → 퀘스트 응모 기록 표를 한 트랜잭션으로 올려요", async () => {
    const { db, sent } = fakeDb({ ready: false });
    expect(await setupDatabase(db, FILES)).toBe("created");
    expect(sent.slice(1)).toEqual(["BEGIN", FILES.schema, FILES.seed, FILES.quest, "COMMIT"]);
  });

  it("중간에 실패하면 되돌리고(ROLLBACK) 오류를 그대로 던져요", async () => {
    const { db, sent } = fakeDb({ ready: false, failOn: FILES.seed });
    await expect(setupDatabase(db, FILES)).rejects.toThrow("boom");
    expect(sent.slice(1)).toEqual(["BEGIN", FILES.schema, FILES.seed, "ROLLBACK"]);
    const already = fakeDb({ ready: true, failOn: FILES.quest });
    await expect(setupDatabase(already.db, FILES)).rejects.toThrow("boom");
    expect(already.sent.slice(1)).toEqual(["BEGIN", FILES.quest, "ROLLBACK"]);
  });
});
