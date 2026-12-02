// 확인 화면의 초안을 진짜 PostgreSQL 에 맡겨요 (서버와 같은 읽기 전용 세션 · 서버가 다시 켜져도 남는지 · 지난 것 치우기).
// API_TEST_DATABASE_URL 이 없으면 건너뛰어요. 이름이 겹치지 않는 임시 DB 를 만들었다가 끝나면 지워요. 사람은 가짜 값이에요.
import { readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { applySessionSetup } from "../dbSession";
import { setupDatabase } from "../dbSetup";
import { applyEdits } from "./edits";
import { DRAFT_ID_PATTERN, DRAFT_TTL_MS, type DraftContent, createPgDraftStore } from "./drafts";
import { normalizeKikakusho } from "./normalize";
import { EXAMPLE_OK } from "./rules";

const url = process.env.API_TEST_DATABASE_URL;
const FILES = {
  schema: readFileSync(new URL("../../../../db/schema.sql", import.meta.url), "utf8"),
  seed: readFileSync(new URL("../../../../db/seed.sql", import.meta.url), "utf8"),
  quest: readFileSync(new URL("../../../../db/quest.sql", import.meta.url), "utf8"),
};

function content(hitokoto: string): DraftContent {
  const kikakusho = normalizeKikakusho(JSON.parse(JSON.stringify(EXAMPLE_OK)));
  return { theme: "テーマ", hitokoto, kikakusho, plainText: `【ひとこと】${hitokoto}`, rulesVersion: "test" };
}

describe.skipIf(!url)("pg draft store (PostgreSQL)", () => {
  const name = `sdgs_drafts_test_${process.pid}_${Date.now()}`;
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
    // 서버와 같은 읽기 전용 세션 (쓸 때만 BEGIN READ WRITE)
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
    await target.query("TRUNCATE quest.drafts");
  });

  it("맡긴 초안은 다른 서버(다시 켜진 서버)에서도 찾아요. 맡긴 사람만, 지우기 전까지", async () => {
    const before = createPgDraftStore(pool, () => 1_000_000);
    const draft = await before.put("sub-a", content("A"));
    expect(draft.id).toMatch(DRAFT_ID_PATTERN);
    expect(draft.expiresAt).toBe(1_000_000 + DRAFT_TTL_MS);

    // 잠들었다 깨어난 서버 = 새 store (메모리는 비어 있어요)
    const after = createPgDraftStore(pool, () => 1_000_000 + 30 * 60 * 1000);
    const found = await after.find(draft.id, "sub-a");
    expect(found.kind).toBe("ok");
    if (found.kind !== "ok") return;
    expect(found.draft.content).toEqual(content("A"));
    expect(found.draft.expiresAt).toBe(draft.expiresAt);
    // 다른 사람 · 없는 번호는 같은 답
    expect(await after.find(draft.id, "sub-b")).toEqual({ kind: "missing" });
    expect(await after.find("AAAAAAAAAAAAAAAAAAAAAA", "sub-a")).toEqual({ kind: "missing" });

    await after.remove(draft.id);
    expect(await after.find(draft.id, "sub-a")).toEqual({ kind: "missing" });
    expect((await target.query("SELECT count(*)::int AS n FROM quest.drafts")).rows[0].n).toBe(0);
  });

  it("한 사람에 하나: 새로 맡기면 앞의 초안은 지워요. 다른 사람의 것은 그대로", async () => {
    const store = createPgDraftStore(pool, () => 0);
    const first = await store.put("sub-a", content("A1"));
    const other = await store.put("sub-b", content("B"));
    const second = await store.put("sub-a", content("A2"));
    expect((await store.find(first.id, "sub-a")).kind).toBe("missing");
    expect((await store.find(second.id, "sub-a")).kind).toBe("ok");
    expect((await store.find(other.id, "sub-b")).kind).toBe("ok");
    expect((await target.query("SELECT count(*)::int AS n FROM quest.drafts")).rows[0].n).toBe(2);
  });

  it("60분이 지나면 expired. 다음에 맡기거나 지울 때 지난 초안을 치워요", async () => {
    let now = 0;
    const store = createPgDraftStore(pool, () => now);
    const a = await store.put("sub-a", content("A"));
    const b = await store.put("sub-b", content("B"));
    now = DRAFT_TTL_MS - 1;
    expect((await store.find(a.id, "sub-a")).kind).toBe("ok");
    now = DRAFT_TTL_MS;
    expect(await store.find(a.id, "sub-a")).toEqual({ kind: "expired" });
    // 지울 때도 지난 것들을 치워요
    await store.remove(b.id);
    await store.put("sub-c", content("C"));
    const rows = (await target.query("SELECT owner_sub FROM quest.drafts ORDER BY owner_sub")).rows.map((row) => row.owner_sub);
    expect(rows).toEqual(["sub-c"]);
  });

  it("고친 칸이 있는 기획서 모양(jsonb)도 그대로 돌아와요", async () => {
    const store = createPgDraftStore(pool, () => 0);
    const edited = applyEdits(content("E").kikakusho, { action: "量を選べるようにする。" }).kikakusho;
    const draft = await store.put("sub-e", { ...content("E"), kikakusho: edited });
    const found = await store.find(draft.id, "sub-e");
    expect(found.kind === "ok" ? found.draft.content.kikakusho : null).toEqual(edited);
  });
});
