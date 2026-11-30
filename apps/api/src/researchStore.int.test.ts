// 근거 보고서 저장소를 진짜 PostgreSQL 로 확인해요 (읽기 전용 세션 · 차례 · 하루 한도 · 고쳐 쓴 옛 기획서 · 기업용 질의).
// API_TEST_DATABASE_URL 이 없으면 건너뛰어요. 이름이 겹치지 않는 임시 DB 를 만들었다가 끝나면 지워요. 사람 · 메일은 가짜 값이에요.
import { readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { applySessionSetup } from "./dbSession";
import { setupDatabase } from "./dbSetup";
import { normalizeKikakusho } from "./kikakusho/normalize";
import { EXAMPLE_OK } from "./kikakusho/rules";
import { createPgResearchStore, MAX_ATTEMPTS, STALE_MINUTES } from "./researchStore";

const url = process.env.API_TEST_DATABASE_URL;
const FILES = {
  schema: readFileSync(new URL("../../../db/schema.sql", import.meta.url), "utf8"),
  seed: readFileSync(new URL("../../../db/seed.sql", import.meta.url), "utf8"),
  quest: readFileSync(new URL("../../../db/quest.sql", import.meta.url), "utf8"),
};
const OK = normalizeKikakusho(JSON.parse(JSON.stringify(EXAMPLE_OK)));
const SETTINGS = { dailyLimit: 30, settleMinutes: 10 };

describe.skipIf(!url)("research store (PostgreSQL)", () => {
  const name = `sdgs_research_test_${process.pid}_${Date.now()}`;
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

  let n = 0;
  /** 시험용 기획서 한 건 (minutesAgo 분 전에 들어온 것). 돌려주는 값 = entry id */
  async function addEntry(sub: string, minutesAgo: number, eligibility = "ok"): Promise<string> {
    n += 1;
    const entrant = await target.query(
      `INSERT INTO quest.entrants (google_sub, email, display_name) VALUES ($1, $2, $3)
       ON CONFLICT (google_sub) DO UPDATE SET last_seen_at = now() RETURNING id`,
      [sub, `${sub}@example.com`, `テスト ${sub}`],
    );
    const kikakusho = eligibility === "ok" ? OK : { ...OK, eligibility };
    const entry = await target.query(
      `INSERT INTO quest.entries (entrant_id, theme, hitokoto, eligibility, kikakusho, plain_text, rules_version, created_at)
       VALUES ($1, 'テーマ', $2, $3, $4::jsonb, NULL, 'test', now() - make_interval(mins => $5::int)) RETURNING id`,
      [entrant.rows[0].id, `ひとこと${n}`, eligibility, JSON.stringify(kikakusho), minutesAgo],
    );
    return String(entry.rows[0].id);
  }

  const done = {
    report: "根拠の強さ：ふつう\n## 要点\n- 調べた[1]",
    sources: [{ n: 1, url: "https://www.env.go.jp/a", title: "環境省" }],
    strength: "medium" as const,
    model: "claude-opus-5-5",
    effort: "max",
    searches: 3,
    inputTokens: 120_000,
    outputTokens: 9_000,
  };

  it("읽기 전용 세션에서도 오래된 ok 기획서부터 꺼내 조사하고 남겨요 (settle 전 · ok 아닌 것은 꺼내지 않아요)", async () => {
    const store = createPgResearchStore(pool);
    const older = await addEntry("a", 60);
    const newer = await addEntry("b", 30);
    await addEntry("c", 40, "no_method");
    await addEntry("d", 3);

    const first = await store.claimNext(SETTINGS);
    expect(first).toMatchObject({ kind: "job", job: { entryId: older, attempts: 1, theme: "テーマ" } });
    if (first.kind !== "job") throw new Error("unreachable");
    expect(first.job.kikakusho.fields.summary.text).toBe(OK.fields.summary.text);
    await store.finish(older, done);

    const second = await store.claimNext(SETTINGS);
    expect(second).toMatchObject({ kind: "job", job: { entryId: newer } });
    await store.finish(newer, done);

    // d 는 들어온 지 3분: 7분 뒤가 차례
    const third = await store.claimNext(SETTINGS);
    expect(third.kind).toBe("idle");
    if (third.kind !== "idle" || third.nextAt === null) throw new Error("expected nextAt");
    const wait = third.nextAt.getTime() - Date.now();
    expect(wait).toBeGreaterThan(6 * 60_000);
    expect(wait).toBeLessThan(8 * 60_000);

    const rows = await target.query("SELECT status, input_tokens::int AS tokens, sources FROM quest.research ORDER BY started_at");
    expect(rows.rows).toEqual([
      { status: "done", tokens: 120_000, sources: done.sources },
      { status: "done", tokens: 120_000, sources: done.sources },
    ]);
  });

  it("같은 사람이 settle 분 안에 고쳐 쓴 옛 기획서는 건너뛰어요 (다른 사람 · 시간이 많이 떨어진 것은 그대로)", async () => {
    const store = createPgResearchStore(pool);
    const draft = await addEntry("a", 60);
    const revised = await addEntry("a", 55);
    const later = await addEntry("a", 20);
    const other = await addEntry("b", 59);

    const claimed: string[] = [];
    for (;;) {
      const claim = await store.claimNext(SETTINGS);
      if (claim.kind !== "job") break;
      claimed.push(claim.job.entryId);
      await store.finish(claim.job.entryId, done);
    }
    expect(claimed).toEqual([other, revised, later]);
    const skipped = await target.query("SELECT entry_id::text AS id, error FROM quest.research WHERE status = 'skipped'");
    expect(skipped.rows).toEqual([{ id: draft, error: "superseded" }]);
  });

  it("하루(24시간) 한도에 닿으면 capped (다시 할 수 있는 때와 함께)", async () => {
    const store = createPgResearchStore(pool);
    await addEntry("a", 60);
    await addEntry("b", 50);
    const first = await store.claimNext({ ...SETTINGS, dailyLimit: 1 });
    expect(first.kind).toBe("job");
    const capped = await store.claimNext({ ...SETTINGS, dailyLimit: 1 });
    expect(capped.kind).toBe("capped");
    if (capped.kind !== "capped") throw new Error("unreachable");
    expect(capped.nextAt.getTime() - Date.now()).toBeGreaterThan(23 * 60 * 60_000);
  });

  it("실패: 다시 할 때가 있으면 queued, 없으면 failed. 멈춘 것(release)은 세지 않아요", async () => {
    const store = createPgResearchStore(pool);
    const a = await addEntry("a", 60);
    const b = await addEntry("b", 50);
    const c = await addEntry("c", 40);

    expect(await store.claimNext(SETTINGS)).toMatchObject({ kind: "job", job: { entryId: a } });
    await store.fail(a, "upstream_529", new Date(Date.now() + 15 * 60_000));
    expect(await store.claimNext(SETTINGS)).toMatchObject({ kind: "job", job: { entryId: b } });
    await store.fail(b, "refusal", null);
    expect(await store.claimNext(SETTINGS)).toMatchObject({ kind: "job", job: { entryId: c } });
    await store.release(c);

    const rows = await target.query("SELECT entry_id::text AS id, status, attempts, error, run_after > now() + interval '10 minutes' AS later FROM quest.research");
    const byId = new Map(rows.rows.map((row) => [row.id, row]));
    expect(byId.get(a)).toMatchObject({ status: "queued", attempts: 1, error: "upstream_529", later: true });
    expect(byId.get(b)).toMatchObject({ status: "failed", attempts: 1, error: "refusal" });
    expect(byId.get(c)).toMatchObject({ status: "queued", attempts: 0, later: false });

    // 멈춘 c 가 다시 첫 차례 (a 는 15분 뒤)
    expect(await store.claimNext(SETTINGS)).toMatchObject({ kind: "job", job: { entryId: c, attempts: 1 } });
  });

  it("running 인 채 오래 멈춘 것은 다시 꺼내고, 여러 번 멈춘 것은 failed(stalled)", async () => {
    const store = createPgResearchStore(pool);
    const a = await addEntry("a", 120);
    const b = await addEntry("b", 110);
    await target.query(
      `INSERT INTO quest.research (entry_id, status, attempts, started_at) VALUES
         ($1, 'running', 1, now() - make_interval(mins => $3::int)),
         ($2, 'running', $4::int, now() - make_interval(mins => $3::int))`,
      [a, b, STALE_MINUTES + 5, MAX_ATTEMPTS],
    );
    expect(await store.claimNext(SETTINGS)).toMatchObject({ kind: "job", job: { entryId: a, attempts: 2 } });
    const stalled = await target.query("SELECT status, error FROM quest.research WHERE entry_id = $1", [b]);
    expect(stalled.rows).toEqual([{ status: "failed", error: "stalled" }]);
  });

  it("운영팀이 뺀 것(hidden)은 조사하지 않고 기업용 질의에도 나오지 않아요", async () => {
    const store = createPgResearchStore(pool);
    const hidden = await addEntry("operator", 60);
    const shown = await addEntry("b", 50);
    await target.query("INSERT INTO quest.research (entry_id, status, finished_at) VALUES ($1, 'hidden', now())", [hidden]);

    expect(await store.claimNext(SETTINGS)).toMatchObject({ kind: "job", job: { entryId: shown } });
    expect((await store.claimNext(SETTINGS)).kind).toBe("idle");
    const page = await store.list({ limit: 20, offset: 0 });
    expect(page.items.map((item) => item.id)).toEqual([shown]);
    expect(page.counts.entries).toBe(1);
    expect(await store.get(hidden)).toBeNull();
  });

  it("기업용 질의: ok 기획서만 새것부터, 이름 · 메일 없이 · 보고서는 다 된 것만", async () => {
    const store = createPgResearchStore(pool);
    const a = await addEntry("a", 60);
    const b = await addEntry("b", 30);
    await addEntry("c", 20, "needs_review");
    const claim = await store.claimNext(SETTINGS);
    if (claim.kind !== "job") throw new Error("expected a job");
    await store.finish(a, done);

    const page = await store.list({ limit: 1, offset: 0 });
    expect(page.hasMore).toBe(true);
    expect(page.counts).toEqual({ entries: 2, researched: 1 });
    expect(page.items).toHaveLength(1);
    expect(page.items[0]).toMatchObject({ id: b, research: { status: "pending", strength: null } });
    expect(page.items[0].entrant).toMatch(/^[0-9A-F]{6}$/);
    expect(page.items[0].summary).toBe(OK.fields.summary.text);
    const second = await store.list({ limit: 1, offset: 1 });
    expect(second.items[0]).toMatchObject({ id: a, research: { status: "done", strength: "medium" } });
    expect(second.hasMore).toBe(false);

    const detail = await store.get(a);
    expect(detail).toMatchObject({ id: a, theme: "テーマ", research: { status: "done", strength: "medium", report: done.report, sources: done.sources, searches: 3 } });
    expect(detail?.fields.action).toEqual(OK.fields.action);
    expect(await store.get(b)).toMatchObject({ research: { status: "pending", report: null, sources: [] } });

    const all = JSON.stringify([page, second, detail]);
    expect(all).not.toContain("@example.com");
    expect(all).not.toContain("テスト");
    expect(all).not.toContain("google");

    // ok 가 아닌 것 · 없는 것은 null
    const hidden = await target.query("SELECT id::text FROM quest.entries WHERE eligibility <> 'ok'");
    expect(await store.get(hidden.rows[0].id)).toBeNull();
    expect(await store.get("00000000-0000-4000-8000-000000000000")).toBeNull();
  });
});
