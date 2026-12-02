// 기업용 화면의 주소(GET /v1/company/kikakusho, /:id): 접속 코드 · 틀린 횟수 제한 · 이름 · 메일 없음 · CORS (메모리 저장소)
import { describe, expect, it } from "vitest";
import { COMPANY_KIKAKUSHO_PATH, COMPANY_MAX_FAILURES, createApp } from "./app";
import { applyEdits } from "./kikakusho/edits";
import { normalizeKikakusho } from "./kikakusho/normalize";
import { EXAMPLE_OK } from "./kikakusho/rules";
import { createMemoryRepo } from "./repo";
import { createMemoryResearchStore } from "./researchStore";

// 코드 · 사람은 모두 가짜 값이에요
const CODE = "test-company-code-0123456789abcdef";
const ORIGIN = "https://app.example";
const OK = normalizeKikakusho(JSON.parse(JSON.stringify(EXAMPLE_OK)));
const ID_A = "0a000000-0000-4000-8000-000000000001";
const ID_B = "0b000000-0000-4000-8000-000000000002";

function setup(options: { configured?: boolean; now?: () => number } = {}) {
  const store = createMemoryResearchStore();
  store.entries.push(
    { id: ID_A, entrantId: "abcdef12-entrant", createdAt: new Date("2026-11-30T01:00:00Z"), theme: "テーマ", hitokoto: "ひとことA", kikakusho: OK },
    // B 는 응모자가 확인 화면에서 ④ 를 직접 고친 기획서
    { id: ID_B, entrantId: "fedcba98-entrant", createdAt: new Date("2026-11-30T02:00:00Z"), theme: "テーマ", hitokoto: "ひとことB", kikakusho: applyEdits(OK, { action: "量を選べるようにする。" }).kikakusho },
  );
  store.rows.set(ID_A, {
    status: "done",
    attempts: 1,
    runAfter: new Date(),
    startedAt: new Date(),
    finishedAt: new Date("2026-11-30T03:00:00Z"),
    error: null,
    done: { report: "根拠の強さ：強い\n## 要点\n- ある[1]", sources: [{ n: 1, url: "https://www.env.go.jp/a", title: "環境省" }], strength: "strong", model: "claude-opus-5-5", effort: "max", searches: 4, inputTokens: 1, outputTokens: 1 },
  });
  const logs: Record<string, unknown>[] = [];
  const app = createApp({
    repo: createMemoryRepo([]),
    corsOrigins: [ORIGIN],
    log: (entry) => logs.push({ ...entry }),
    company: options.configured === false ? undefined : { reader: store, accessCode: CODE, now: options.now },
  });
  return { app, logs };
}

type App = ReturnType<typeof setup>["app"];
const get = (app: App, path: string, code: string | null = CODE, extra: Record<string, string> = {}) =>
  app.request(path, { headers: { ...(code === null ? {} : { Authorization: `Bearer ${code}` }), ...extra } });

describe("GET /v1/company/kikakusho", () => {
  it("접속 코드가 맞으면 새것부터 목록 · 개수, 상세에는 6칸과 근거 보고서 · 출처", async () => {
    const { app } = setup();
    const list = await get(app, COMPANY_KIKAKUSHO_PATH);
    expect(list.status).toBe(200);
    expect(list.headers.get("cache-control")).toBe("no-store");
    const body = (await list.json()) as { items: { id: string; entrant: string; research: { status: string; strength: string | null } }[]; counts: unknown; hasMore: boolean; limit: number };
    expect(body.items.map((item) => item.id)).toEqual([ID_B, ID_A]);
    expect(body.items.map((item) => item.research.status)).toEqual(["pending", "done"]);
    expect(body.items[1].research.strength).toBe("strong");
    expect(body.counts).toEqual({ entries: 2, researched: 1 });
    expect(body).toMatchObject({ limit: 20, offset: 0, hasMore: false });

    const detail = await get(app, `${COMPANY_KIKAKUSHO_PATH}/${ID_A}`);
    expect(detail.status).toBe(200);
    expect(await detail.json()).toMatchObject({
      id: ID_A,
      entrant: "ABCDEF",
      theme: "テーマ",
      hitokoto: "ひとことA",
      fields: { summary: OK.fields.summary },
      research: { status: "done", strength: "strong", report: "根拠の強さ：強い\n## 要点\n- ある[1]", sources: [{ n: 1, url: "https://www.env.go.jp/a", title: "環境省" }], searches: 4 },
    });

    // 응모자가 직접 고친 칸은 edited 로 알려요. 고치기 전의 AI 의 글(original)은 보내지 않아요
    const editedDetail = (await (await get(app, `${COMPANY_KIKAKUSHO_PATH}/${ID_B}`)).json()) as { edited: string[]; fields: Record<string, unknown> };
    expect(editedDetail.edited).toEqual(["action"]);
    expect(editedDetail.fields.action).toEqual({ text: "量を選べるようにする。", added: "" });
    expect(JSON.stringify(editedDetail)).not.toContain("original");
    expect(((await (await get(app, `${COMPANY_KIKAKUSHO_PATH}/${ID_A}`)).json()) as { edited: string[] }).edited).toEqual([]);
  });

  it("쪽 나누기 (limit · offset) 와 틀린 값", async () => {
    const { app } = setup();
    const first = (await (await get(app, `${COMPANY_KIKAKUSHO_PATH}?limit=1`)).json()) as { items: { id: string }[]; hasMore: boolean };
    expect(first.items.map((item) => item.id)).toEqual([ID_B]);
    expect(first.hasMore).toBe(true);
    expect((await get(app, `${COMPANY_KIKAKUSHO_PATH}?limit=0`)).status).toBe(400);
    expect((await get(app, `${COMPANY_KIKAKUSHO_PATH}?offset=-1`)).status).toBe(400);
    expect((await get(app, `${COMPANY_KIKAKUSHO_PATH}/not-a-uuid`)).status).toBe(400);
    expect((await get(app, `${COMPANY_KIKAKUSHO_PATH}/00000000-0000-4000-8000-000000000000`)).status).toBe(404);
  });

  it("코드가 없거나 틀리면 401 (기록에는 코드를 남기지 않아요). 설정이 없으면 503", async () => {
    const { app, logs } = setup();
    const missing = await get(app, COMPANY_KIKAKUSHO_PATH, null);
    expect(missing.status).toBe(401);
    expect(missing.headers.get("www-authenticate")).toBe('Bearer realm="company"');
    const wrong = await get(app, `${COMPANY_KIKAKUSHO_PATH}/${ID_A}`, "wrong-code-wrong-code-wrong-code");
    expect(wrong.status).toBe(401);
    expect(JSON.stringify(await wrong.json())).not.toContain("ひとこと");
    expect(JSON.stringify(logs)).not.toContain("wrong-code");
    expect(logs.filter((log) => log.msg === "company_auth_failed")).toHaveLength(2);

    expect((await get(setup({ configured: false }).app, COMPANY_KIKAKUSHO_PATH)).status).toBe(503);
  });

  it(`15분에 ${COMPANY_MAX_FAILURES}번 틀리면 그 15분이 끝날 때까지 맞는 코드도 막아요`, async () => {
    let t = Date.parse("2026-12-01T00:00:00Z");
    const { app } = setup({ now: () => t });
    for (let i = 0; i < COMPANY_MAX_FAILURES; i += 1) expect((await get(app, COMPANY_KIKAKUSHO_PATH, `guess-${i}`)).status).toBe(401);
    const blocked = await get(app, COMPANY_KIKAKUSHO_PATH);
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
    t += 15 * 60 * 1000;
    expect((await get(app, COMPANY_KIKAKUSHO_PATH)).status).toBe(200);
  });

  it("허용한 주소의 브라우저만 읽을 수 있고(Authorization 머리말 허용), 다른 주소에는 CORS 머리말이 없어요", async () => {
    const { app } = setup();
    const preflight = await app.request(COMPANY_KIKAKUSHO_PATH, {
      method: "OPTIONS",
      headers: { Origin: ORIGIN, "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "authorization" },
    });
    expect(preflight.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(preflight.headers.get("access-control-allow-headers")?.toLowerCase()).toContain("authorization");
    expect(preflight.headers.get("access-control-allow-methods")).toBe("GET,HEAD,OPTIONS");

    const other = await get(app, COMPANY_KIKAKUSHO_PATH, CODE, { Origin: "https://evil.example" });
    expect(other.headers.get("access-control-allow-origin")).toBeNull();
  });
});
