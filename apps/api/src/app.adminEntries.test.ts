// 운영팀의 응모 목록 주소(GET /v1/admin/quest/entries): 관리자 토큰 · 틀린 횟수 제한 · 기록에 개인 정보 없음 · 브라우저(CORS)에 열지 않음
import { describe, expect, it } from "vitest";
import { ADMIN_ENTRIES_PATH, ADMIN_MAX_FAILURES, COMPANY_KIKAKUSHO_PATH, createApp } from "./app";
import { type AdminEntriesReader, type AdminEntryRow, ENTRY_COLUMNS, MAX_EXPORT_ROWS } from "./adminEntries";
import { normalizeKikakusho } from "./kikakusho/normalize";
import { EXAMPLE_OK } from "./kikakusho/rules";
import { createMemoryRepo } from "./repo";
import { createMemoryResearchStore } from "./researchStore";

// 토큰 · 사람은 모두 가짜 값이에요
const TOKEN = "test-admin-token-0123456789abcdef0123456789";
const ORIGIN = "https://app.example";
const OK = normalizeKikakusho(JSON.parse(JSON.stringify(EXAMPLE_OK)));
const ROW: AdminEntryRow = {
  id: "0a000000-0000-4000-8000-000000000001",
  createdAt: new Date("2026-11-30T10:41:00Z"),
  entrantId: "abcdef12-entrant",
  entrant: "ABCDEF",
  name: "テスト 花子",
  email: "hanako@example.com",
  eligibility: "ok",
  hitokoto: "マイボトルを持ち歩く",
  kikakusho: OK,
  researchStatus: "done",
  researchStrength: "strong",
};

function setup(options: { configured?: boolean; now?: () => number } = {}) {
  const limits: number[] = [];
  const reader: AdminEntriesReader = {
    async list(limit) {
      limits.push(limit);
      return { rows: [ROW], total: 1 };
    },
  };
  const logs: Record<string, unknown>[] = [];
  const app = createApp({
    repo: createMemoryRepo([]),
    corsOrigins: [ORIGIN],
    log: (entry) => logs.push({ ...entry }),
    // 기업용 화면은 CORS 가 그대로인지 보려고 함께 켜요
    company: { reader: createMemoryResearchStore(), accessCode: "test-company-code-0123456789abcdef" },
    adminEntries: options.configured === false ? undefined : { reader, adminToken: TOKEN, now: options.now ?? (() => Date.parse("2026-12-01T01:00:00Z")) },
  });
  return { app, logs, limits };
}

type App = ReturnType<typeof setup>["app"];
const get = (app: App, token: string | null = TOKEN, extra: Record<string, string> = {}) =>
  app.request(ADMIN_ENTRIES_PATH, { headers: { ...(token === null ? {} : { Authorization: `Bearer ${token}` }), ...extra } });

describe("GET /v1/admin/quest/entries", () => {
  it("관리자 토큰이 맞으면 시트에 붙일 표 (요약 · 열 · 줄). 기록에는 건수만", async () => {
    const { app, logs, limits } = setup();
    const res = await get(app);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = (await res.json()) as { summary: string; columns: string[]; rows: string[][]; total: number; inPeriod: number; entrants: number; truncated: boolean; generatedAt: string };
    expect(body.columns).toEqual(ENTRY_COLUMNS);
    expect(body.rows).toHaveLength(1);
    expect(body.rows[0]).toContain("テスト 花子");
    expect(body.rows[0]).toContain("hanako@example.com");
    expect(body).toMatchObject({ total: 1, inPeriod: 1, entrants: 1, truncated: false, generatedAt: "2026-12-01T01:00:00.000Z" });
    expect(body.summary.startsWith("最終更新 2026/12/01 10:00（日本時間）")).toBe(true);
    expect(limits).toEqual([MAX_EXPORT_ROWS]);

    const line = logs.find((log) => log.msg === "admin_entries");
    expect(line).toMatchObject({ rows: 1, total: 1, inPeriod: 1 });
    // 이름 · 메일 · 한마디 · 토큰은 기록에 남기지 않아요
    const all = JSON.stringify(logs);
    for (const secret of ["花子", "hanako@example.com", "マイボトル", TOKEN]) expect(all).not.toContain(secret);
  });

  it("토큰이 없거나 틀리면 401 (내용 · 토큰은 응답 · 기록에 없어요). 설정이 없으면 503", async () => {
    const { app, logs } = setup();
    const missing = await get(app, null);
    expect(missing.status).toBe(401);
    expect(missing.headers.get("www-authenticate")).toBe('Bearer realm="admin"');
    const wrong = await get(app, "wrong-token-wrong-token-wrong-token-0000");
    expect(wrong.status).toBe(401);
    const text = await wrong.text();
    expect(text).not.toContain("花子");
    expect(text).not.toContain("hanako");
    expect(JSON.stringify(logs)).not.toContain("wrong-token");
    expect(logs.filter((log) => log.msg === "admin_auth_failed")).toHaveLength(2);
    // 기업용 접속 코드로는 열리지 않아요
    expect((await get(app, "test-company-code-0123456789abcdef")).status).toBe(401);

    expect((await get(setup({ configured: false }).app)).status).toBe(503);
  });

  it(`15분에 ${ADMIN_MAX_FAILURES}번 틀리면 그 15분이 끝날 때까지 맞는 토큰도 막아요`, async () => {
    let t = Date.parse("2026-12-01T00:00:00Z");
    const { app } = setup({ now: () => t });
    for (let i = 0; i < ADMIN_MAX_FAILURES; i += 1) expect((await get(app, `guess-${i}`)).status).toBe(401);
    const blocked = await get(app);
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
    t += 15 * 60 * 1000;
    expect((await get(app)).status).toBe(200);
  });

  it("브라우저(CORS)에는 열지 않아요: 허용한 주소에서도 CORS 머리말이 없어요 (기업용 화면은 그대로)", async () => {
    const { app } = setup();
    const preflight = await app.request(ADMIN_ENTRIES_PATH, {
      method: "OPTIONS",
      headers: { Origin: ORIGIN, "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "authorization" },
    });
    expect(preflight.headers.get("access-control-allow-origin")).toBeNull();
    const res = await get(app, TOKEN, { Origin: ORIGIN });
    expect(res.status).toBe(200);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();

    const company = await app.request(COMPANY_KIKAKUSHO_PATH, { method: "OPTIONS", headers: { Origin: ORIGIN, "Access-Control-Request-Method": "GET" } });
    expect(company.headers.get("access-control-allow-origin")).toBe(ORIGIN);
  });
});
