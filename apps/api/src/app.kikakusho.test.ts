import { describe, expect, it } from "vitest";
import { type KikakushoDeps, MAX_KIKAKUSHO_BODY_BYTES, createApp } from "./app";
import { type KikakushoModel, KikakushoUpstreamError, type ModelResult } from "./kikakusho/generate";
import { EXAMPLE_OK } from "./kikakusho/rules";
import { createMemoryRepo } from "./repo";

// 토큰 · 한마디는 모두 가짜 값이에요
const TOKEN = "test-admin-token-0123456789abcdef0123";
const THEME = "学食の食べ残しを減らすには？";
const HITOKOTO = "ごはんの量を、注文のときに3段階で選べるようにする";
const USAGE = { inputTokens: 2100, outputTokens: 420, cacheReadTokens: 1900, cacheWriteTokens: 0 };

function setup(options: { model?: KikakushoModel; hourlyLimit?: number; configured?: boolean; now?: () => number } = {}) {
  const logs: Record<string, unknown>[] = [];
  let calls = 0;
  const model: KikakushoModel = options.model ?? {
    async generate(): Promise<ModelResult> {
      calls += 1;
      return { output: JSON.parse(JSON.stringify(EXAMPLE_OK)), stopReason: "end_turn", model: "claude-test", usage: USAGE };
    },
  };
  const kikakusho: KikakushoDeps | undefined = options.configured === false ? undefined : { model, adminToken: TOKEN, hourlyLimit: options.hourlyLimit ?? 60, now: options.now };
  const app = createApp({ repo: createMemoryRepo([]), corsOrigins: ["https://app.example"], log: (entry) => logs.push({ ...entry }), kikakusho });
  return { app, logs, calls: () => calls };
}

function post(app: ReturnType<typeof setup>["app"], body: unknown, token: string | null = TOKEN, raw?: string) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token !== null) headers.Authorization = `Bearer ${token}`;
  return app.request("/v1/admin/kikakusho", { method: "POST", headers, body: raw ?? JSON.stringify(body) });
}

describe("POST /v1/admin/kikakusho", () => {
  it("설정되지 않았으면 503", async () => {
    const res = await post(setup({ configured: false }).app, { hitokoto: HITOKOTO, theme: THEME });
    expect(res.status).toBe(503);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("unavailable");
  });

  it("토큰이 없거나 틀리면 401 이고, AI 를 부르지 않아요", async () => {
    const s = setup();
    for (const token of [null, "wrong-token", `${TOKEN}x`]) {
      const res = await post(s.app, { hitokoto: HITOKOTO, theme: THEME }, token);
      expect(res.status).toBe(401);
      expect(res.headers.get("WWW-Authenticate")).toContain("Bearer");
    }
    expect(s.calls()).toBe(0);
  });

  it("본문이 틀리면 400, 너무 크면 413", async () => {
    const { app } = setup();
    expect((await post(app, null, TOKEN, "{not json")).status).toBe(400);
    expect((await post(app, [HITOKOTO])).status).toBe(400);
    expect((await post(app, { hitokoto: "", theme: THEME })).status).toBe(400);
    expect((await post(app, { hitokoto: HITOKOTO })).status).toBe(400);
    expect((await post(app, { hitokoto: "あ".repeat(MAX_KIKAKUSHO_BODY_BYTES), theme: THEME })).status).toBe(413);
  });

  it("맞으면 200: 기획서와 DM 용 글. 기록에는 한마디 · 결과를 남기지 않아요", async () => {
    const { app, logs } = setup();
    const res = await post(app, { hitokoto: HITOKOTO, theme: THEME });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { kikakusho: { eligibility: string }; plainText: string; usage: unknown };
    expect(body.kikakusho.eligibility).toBe("ok");
    expect(body.plainText).toContain(`【ひとこと】${HITOKOTO}`);
    expect(body.usage).toEqual(USAGE);
    const entry = logs.find((log) => log.msg === "kikakusho");
    expect(entry).toMatchObject({ eligibility: "ok", model: "claude-test", inputTokens: 2100, outputTokens: 420 });
    const all = JSON.stringify(logs);
    expect(all).not.toContain("ごはん");
    expect(all).not.toContain("学食");
  });

  it("한 시간의 횟수를 넘으면 429 (Retry-After), 한 시간이 지나면 다시 돼요", async () => {
    let now = 1_000_000;
    const { app } = setup({ hourlyLimit: 2, now: () => now });
    expect((await post(app, { hitokoto: HITOKOTO, theme: THEME })).status).toBe(200);
    expect((await post(app, { hitokoto: HITOKOTO, theme: THEME })).status).toBe(200);
    const res = await post(app, { hitokoto: HITOKOTO, theme: THEME });
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
    now += 60 * 60 * 1000;
    expect((await post(app, { hitokoto: HITOKOTO, theme: THEME })).status).toBe(200);
  });

  it("Claude API 가 실패하면 502 (자세한 내용은 응답에 싣지 않아요)", async () => {
    const failing: KikakushoModel = {
      async generate() {
        throw new KikakushoUpstreamError("Claude API error (RateLimitError)", 429);
      },
    };
    const { app, logs } = setup({ model: failing });
    const res = await post(app, { hitokoto: HITOKOTO, theme: THEME });
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: { code: "upstream_error", message: "the AI could not make a kikakusho; try again later" } });
    expect(logs.find((log) => log.msg === "kikakusho failed")).toMatchObject({ error: "KikakushoUpstreamError", upstreamStatus: 429 });
  });

  it("브라우저에는 POST 를 열지 않아요 (CORS 사전 요청에 POST 가 없어요)", async () => {
    const { app } = setup();
    const res = await app.request("/v1/admin/kikakusho", { method: "OPTIONS", headers: { Origin: "https://app.example", "Access-Control-Request-Method": "POST" } });
    expect(res.headers.get("Access-Control-Allow-Methods") ?? "").not.toContain("POST");
  });
});
