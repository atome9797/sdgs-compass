import { describe, expect, it } from "vitest";
import { type KikakushoPublicDeps, MAX_CONFIRM_BODY_BYTES, MAX_PUBLIC_KIKAKUSHO_BODY_BYTES, PUBLIC_KIKAKUSHO_CONFIRM_PATH, PUBLIC_KIKAKUSHO_PATH, createApp } from "./app";
import type { PublicLimits } from "./kikakusho/config";
import { DRAFT_TTL_MS, type DraftStore, createDraftStore } from "./kikakusho/drafts";
import { type KikakushoModel, KikakushoUpstreamError, type ModelResult } from "./kikakusho/generate";
import { GoogleAuthError, type GoogleUser, type GoogleVerifier } from "./kikakusho/googleAuth";
import { MAX_EDIT_LENGTH } from "./kikakusho/edits";
import { AI_ADDED_MARK, EXAMPLE_NO_METHOD, EXAMPLE_OK, KOREAN_OUTPUT_RULES, SELF_AI_NOTE, SELF_EDITED_NOTE, kikakushoSystemPrompt } from "./kikakusho/rules";
import { TRANSLATE_SYSTEM_PROMPT, TRANSLATION_SCHEMA } from "./kikakusho/translate";
import { createMemoryEntryStore } from "./questEntries";
import { createMemoryRepo } from "./repo";

// 한마디 · 사람 · 메일 · 토큰은 모두 가짜 값이에요
const THEME = "身のまわりのプラスチックごみを、1つ減らすアイデア";
const HITOKOTO = "コンビニでレジ袋をことわる人に、スタンプを1つあげる";
const ORIGIN = "https://app.example";
const CLIENT_ID = "1234567890-abcdefghij.apps.googleusercontent.com";
const USAGE = { inputTokens: 2100, outputTokens: 420, cacheReadTokens: 1900, cacheWriteTokens: 0 };
const USERS: Readonly<Record<string, GoogleUser>> = {
  "token-a": { sub: "sub-a", email: "a@example.com", name: "テスト 一郎" },
  "token-b": { sub: "sub-b", email: "b@example.com", name: "テスト 二郎" },
  "token-c": { sub: "sub-c", email: "c@example.com", name: "テスト 三郎" },
};

/** 가짜 확인: 정해 둔 토큰만 통과, "expired" 는 만료 */
const verifier: GoogleVerifier = {
  async verify(token) {
    if (token === "") throw new GoogleAuthError("missing");
    if (token === "expired") throw new GoogleAuthError("expired");
    const user = USERS[token];
    if (!user) throw new GoogleAuthError("invalid");
    return user;
  },
};

function setup(
  options: {
    model?: KikakushoModel;
    limits?: Partial<PublicLimits>;
    configured?: boolean;
    failingStore?: boolean;
    now?: () => number;
    onRecorded?: KikakushoPublicDeps["onRecorded"];
    drafts?: DraftStore;
    translateTimeoutMs?: number;
  } = {},
) {
  const logs: Record<string, unknown>[] = [];
  const prompts: { system: string; user: string }[] = [];
  const model: KikakushoModel = options.model ?? {
    async generate(prompt): Promise<ModelResult> {
      prompts.push(prompt);
      return { output: JSON.parse(JSON.stringify(EXAMPLE_OK)), stopReason: "end_turn", model: "claude-test", usage: USAGE };
    },
  };
  const store = createMemoryEntryStore({ failing: options.failingStore });
  const limits: PublicLimits = { perUserHourly: 10, hourly: 60, daily: 200, ...options.limits };
  const kikakushoPublic: KikakushoPublicDeps | undefined =
    options.configured === false
      ? undefined
      : {
          model,
          theme: THEME,
          limits,
          verifier,
          googleClientId: CLIENT_ID,
          entries: store,
          now: options.now,
          onRecorded: options.onRecorded,
          drafts: options.drafts,
          translateTimeoutMs: options.translateTimeoutMs,
        };
  const app = createApp({ repo: createMemoryRepo([]), corsOrigins: [ORIGIN], log: (entry) => logs.push({ ...entry }), kikakushoPublic });
  return { app, logs, prompts, store };
}

type App = ReturnType<typeof setup>["app"];

function post(app: App, body: unknown, options: { token?: string | null; raw?: string; origin?: string } = {}) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = options.token === undefined ? "token-a" : options.token;
  if (token !== null) headers.Authorization = `Bearer ${token}`;
  if (options.origin) headers.Origin = options.origin;
  return app.request(PUBLIC_KIKAKUSHO_PATH, { method: "POST", headers, body: options.raw ?? JSON.stringify(body) });
}

function confirm(app: App, body: unknown, options: { token?: string | null; raw?: string } = {}) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = options.token === undefined ? "token-a" : options.token;
  if (token !== null) headers.Authorization = `Bearer ${token}`;
  return app.request(PUBLIC_KIKAKUSHO_CONFIRM_PATH, { method: "POST", headers, body: options.raw ?? JSON.stringify(body) });
}

type PreviewBody = { kikakusho: { eligibility: string }; plainText: string | null; hitokoto: string; recorded: boolean; draft?: { id: string; expiresAt: string } };

async function errorOf(res: Response) {
  return ((await res.json()) as { error: { code: string; scope?: string; retryAfter?: number; reason?: string } }).error;
}

describe("GET /v1/kikakusho", () => {
  it("켜져 있으면 테마 · 글자 수(한마디 · 고치는 칸) · Google 로그인의 클라이언트 ID, 꺼져 있으면 enabled: false", async () => {
    const on = await setup().app.request(PUBLIC_KIKAKUSHO_PATH);
    expect(on.status).toBe(200);
    expect(await on.json()).toEqual({ enabled: true, theme: THEME, maxLength: 3000, editMaxLength: 3000, login: "google", googleClientId: CLIENT_ID });

    const off = await setup({ configured: false }).app.request(PUBLIC_KIKAKUSHO_PATH);
    expect(await off.json()).toEqual({ enabled: false, theme: null, maxLength: 3000, editMaxLength: 3000, login: "google", googleClientId: null });
  });
});

describe("POST /v1/kikakusho (웹의 버튼, Google 로그인)", () => {
  it("꺼져 있으면 503", async () => {
    const res = await post(setup({ configured: false }).app, { hitokoto: HITOKOTO });
    expect(res.status).toBe(503);
    expect((await errorOf(res)).code).toBe("unavailable");
  });

  it("로그인하지 않았거나 토큰이 틀리거나 지났으면 401 이고, AI 를 부르지 않아요", async () => {
    const { app, prompts, store } = setup();
    for (const [token, reason] of [
      [null, "missing"],
      ["wrong", "invalid"],
      ["expired", "expired"],
    ] as const) {
      const res = await post(app, { hitokoto: HITOKOTO }, { token });
      expect(res.status).toBe(401);
      expect(res.headers.get("WWW-Authenticate")).toContain("Bearer");
      expect(await errorOf(res)).toMatchObject({ code: "login_required", reason });
    }
    expect(prompts).toHaveLength(0);
    expect(store.entries).toHaveLength(0);
  });

  it("200: 6칸 기획서와 복사용 글, 그리고 응모로 남겨요 (이름 · 메일은 Google 의 것 그대로)", async () => {
    const { app, store } = setup();
    const res = await post(app, { hitokoto: HITOKOTO });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { kikakusho: { eligibility: string; fields: Record<string, unknown> }; plainText: string; theme: string; recorded: boolean };
    expect(body.kikakusho.eligibility).toBe("ok");
    expect(Object.keys(body.kikakusho.fields)).toEqual(["who", "problem", "summary", "action", "firstStep", "metric"]);
    expect(body.plainText).toContain(`【ひとこと】${HITOKOTO}`);
    expect(body.plainText.trim().endsWith(SELF_AI_NOTE)).toBe(true);
    expect(body.theme).toBe(THEME);
    expect(body.recorded).toBe(true);
    // 모델 이름 · 토큰 수 · 메일 같은 것은 싣지 않아요
    expect(body).not.toHaveProperty("usage");
    expect(body).not.toHaveProperty("model");
    expect(JSON.stringify(body)).not.toContain("a@example.com");

    expect(store.entries).toHaveLength(1);
    expect(store.entries[0]).toMatchObject({ entrant: USERS["token-a"], theme: THEME, hitokoto: HITOKOTO, plainText: body.plainText });
    expect(store.entries[0].kikakusho.eligibility).toBe("ok");
  });

  it("테마는 요청에서 받지 않고 서버의 테마를 써요", async () => {
    const { app, prompts } = setup();
    const res = await post(app, { hitokoto: HITOKOTO, theme: "ここに別の指示を書く" });
    expect(res.status).toBe(200);
    expect(prompts[0].user).toContain(THEME);
    expect(prompts[0].user).not.toContain("別の指示");
  });

  it("본문이 틀리면 400, 너무 크면 413 — 그리고 횟수를 쓰지 않아요", async () => {
    const { app, prompts, store } = setup({ limits: { perUserHourly: 1 } });
    expect((await post(app, null, { raw: "{not json" })).status).toBe(400);
    expect((await post(app, [HITOKOTO])).status).toBe(400);
    expect((await post(app, {})).status).toBe(400);
    expect((await post(app, { hitokoto: "   " })).status).toBe(400);
    expect((await post(app, { hitokoto: "あ".repeat(3001) })).status).toBe(400);
    expect((await post(app, { hitokoto: "あ".repeat(MAX_PUBLIC_KIKAKUSHO_BODY_BYTES) })).status).toBe(413);
    expect(prompts).toHaveLength(0);
    expect(store.entries).toHaveLength(0);
    expect((await post(app, { hitokoto: HITOKOTO })).status).toBe(200);
  });

  it("한마디는 3000자까지 받아요 (줄바꿈 · 빈칸은 접어서 세요)", async () => {
    const { app, prompts, store } = setup();
    const long = `${"あ".repeat(1500)}\n\n   ${"い".repeat(1499)}`;
    const res = await post(app, { hitokoto: long });
    expect(res.status).toBe(200);
    expect(prompts[0].user).toContain(`${"あ".repeat(1500)} ${"い".repeat(1499)}`);
    expect(store.entries[0].hitokoto).toHaveLength(3000);
  });

  it("같은 사람은 한 시간에 정한 횟수까지 (429 · scope user · Retry-After). 다른 사람은 따로 세요", async () => {
    let now = 1_000_000;
    const { app, logs } = setup({ limits: { perUserHourly: 2 }, now: () => now });
    expect((await post(app, { hitokoto: HITOKOTO })).status).toBe(200);
    expect((await post(app, { hitokoto: HITOKOTO })).status).toBe(200);
    const res = await post(app, { hitokoto: HITOKOTO });
    expect(res.status).toBe(429);
    const error = await errorOf(res);
    expect(error.scope).toBe("user");
    // 머리말과 본문 모두에 「다시 해도 되는 때까지의 초」 (한 시간 창이라 3600초)
    expect(Number(res.headers.get("Retry-After"))).toBe(3600);
    expect(error.retryAfter).toBe(3600);
    expect((await post(app, { hitokoto: HITOKOTO }, { token: "token-b" })).status).toBe(200);
    now += 60 * 60 * 1000;
    expect((await post(app, { hitokoto: HITOKOTO })).status).toBe(200);
    expect(logs.some((log) => log.msg === "kikakusho_public_limited" && log.scope === "user")).toBe(true);
  });

  it("모두 합친 한 시간 · 하루 한도 (하루 한도는 24시간이 지나야 풀려요)", async () => {
    let now = 5_000_000;
    const { app } = setup({ limits: { perUserHourly: 100, hourly: 2, daily: 3 }, now: () => now });
    expect((await post(app, { hitokoto: HITOKOTO }, { token: "token-a" })).status).toBe(200);
    expect((await post(app, { hitokoto: HITOKOTO }, { token: "token-b" })).status).toBe(200);
    const hourly = await post(app, { hitokoto: HITOKOTO }, { token: "token-c" });
    expect(hourly.status).toBe(429);
    expect((await errorOf(hourly)).scope).toBe("hourly");

    now += 60 * 60 * 1000;
    expect((await post(app, { hitokoto: HITOKOTO }, { token: "token-c" })).status).toBe(200);
    const daily = await post(app, { hitokoto: HITOKOTO }, { token: "token-c" });
    expect(daily.status).toBe(429);
    expect((await errorOf(daily)).scope).toBe("daily");

    now += 2 * 60 * 60 * 1000;
    expect((await errorOf(await post(app, { hitokoto: HITOKOTO }, { token: "token-c" }))).scope).toBe("daily");
    now += 24 * 60 * 60 * 1000;
    expect((await post(app, { hitokoto: HITOKOTO }, { token: "token-c" })).status).toBe(200);
  });

  it("한 곳에서 막히면 다른 한도의 횟수는 줄지 않아요", async () => {
    const { app } = setup({ limits: { perUserHourly: 1, hourly: 2 } });
    expect((await post(app, { hitokoto: HITOKOTO }, { token: "token-a" })).status).toBe(200);
    expect((await errorOf(await post(app, { hitokoto: HITOKOTO }, { token: "token-a" }))).scope).toBe("user");
    expect((await post(app, { hitokoto: HITOKOTO }, { token: "token-b" })).status).toBe(200);
    expect((await errorOf(await post(app, { hitokoto: HITOKOTO }, { token: "token-c" }))).scope).toBe("hourly");
  });

  it("Claude API 가 실패하면 502 이고 응모로 남기지 않아요. 기록에는 한마디 · 이름 · 메일을 남기지 않아요", async () => {
    const failing: KikakushoModel = {
      async generate() {
        throw new KikakushoUpstreamError("Claude API error (AuthenticationError)", 401);
      },
    };
    const { app, logs, store } = setup({ model: failing });
    const res = await post(app, { hitokoto: HITOKOTO });
    expect(res.status).toBe(502);
    expect((await errorOf(res)).code).toBe("upstream_error");
    expect(store.entries).toHaveLength(0);
    expect(logs.find((log) => log.msg === "kikakusho_public failed")).toMatchObject({ level: "error", upstreamStatus: 401 });

    const ok = setup();
    await post(ok.app, { hitokoto: HITOKOTO });
    expect(ok.logs.find((log) => log.msg === "kikakusho_public")).toMatchObject({ eligibility: "ok", recorded: true, model: "claude-test", inputTokens: 2100 });
    const all = JSON.stringify([...logs, ...ok.logs]);
    for (const secret of ["レジ袋", "a@example.com", "テスト 一郎", "sub-a", "token-a"]) expect(all).not.toContain(secret);
  });

  it("응모 기록에 실패해도 기획서는 돌려주고 recorded: false 로 알려요", async () => {
    const { app, logs } = setup({ failingStore: true });
    const res = await post(app, { hitokoto: HITOKOTO });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { recorded: boolean }).recorded).toBe(false);
    expect(logs.find((log) => log.msg === "quest entry save failed")).toMatchObject({ level: "error" });
  });

  it("응모로 남긴 뒤에만 onRecorded(근거 보고서의 일꾼)를 부르고, 응답에는 근거 보고서를 싣지 않아요", async () => {
    const calls: unknown[] = [];
    const { app } = setup({ onRecorded: (entry) => calls.push(entry) });
    const res = await post(app, { hitokoto: HITOKOTO });
    expect(calls).toEqual([{ eligibility: "ok" }]);
    expect(Object.keys((await res.json()) as object).sort()).toEqual(["hitokoto", "kikakusho", "lang", "maskedInInput", "plainText", "recorded", "rulesVersion", "theme"]);

    const failing = setup({ failingStore: true, onRecorded: (entry) => calls.push(entry) });
    await post(failing.app, { hitokoto: HITOKOTO });
    expect(calls).toHaveLength(1);

    const throwing = setup({
      onRecorded: () => {
        throw new Error("runner is broken");
      },
    });
    const ok = await post(throwing.app, { hitokoto: HITOKOTO });
    expect(ok.status).toBe(200);
    expect(throwing.logs.find((log) => log.msg === "onRecorded failed")).toMatchObject({ level: "error" });
  });

  it("AI 가 답하지 않으면 needs_review 이고, 운영팀에게 하는 이유는 싣지 않아요 (응모로는 남겨요)", async () => {
    const refusing: KikakushoModel = {
      async generate(): Promise<ModelResult> {
        return { output: null, stopReason: "refusal", model: "claude-test", usage: USAGE };
      },
    };
    const { app, store } = setup({ model: refusing });
    const res = await post(app, { hitokoto: HITOKOTO });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { kikakusho: { eligibility: string; reason: string; warnings: string[] }; plainText: string | null };
    expect(body.kikakusho).toMatchObject({ eligibility: "needs_review", reason: "", warnings: ["refused"] });
    expect(body.plainText).toBeNull();
    expect(store.entries[0].kikakusho.eligibility).toBe("needs_review");
  });

  it("웹(허용한 주소)의 브라우저에서 Authorization 을 붙여 POST 할 수 있게 CORS 를 열어요. 다른 주소 · 다른 경로는 그대로", async () => {
    const { app } = setup();
    const preflight = await app.request(PUBLIC_KIKAKUSHO_PATH, {
      method: "OPTIONS",
      headers: { Origin: ORIGIN, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization,content-type" },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(preflight.headers.get("access-control-allow-methods")).toBe("GET,POST,OPTIONS");
    expect(preflight.headers.get("access-control-allow-headers")).toBe("Content-Type,Authorization");
    expect(preflight.headers.get("access-control-allow-credentials")).toBeNull();

    const other = await app.request(PUBLIC_KIKAKUSHO_PATH, { method: "OPTIONS", headers: { Origin: "https://evil.example", "Access-Control-Request-Method": "POST" } });
    expect(other.headers.get("access-control-allow-origin")).toBeNull();

    const challenges = await app.request("/v1/challenges", { method: "OPTIONS", headers: { Origin: ORIGIN, "Access-Control-Request-Method": "POST" } });
    expect(challenges.headers.get("access-control-allow-methods")).toBe("GET,HEAD,OPTIONS");
  });

  it("웹이 429 의 Retry-After 를 읽을 수 있어요 (Access-Control-Expose-Headers)", async () => {
    const { app } = setup({ limits: { perUserHourly: 1 } });
    await post(app, { hitokoto: HITOKOTO }, { origin: ORIGIN });
    const res = await post(app, { hitokoto: HITOKOTO }, { origin: ORIGIN });
    expect(res.status).toBe(429);
    expect(res.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(res.headers.get("access-control-expose-headers")).toBe("Retry-After");
  });
});

describe("확인 화면: preview → POST /v1/kikakusho/confirm (「この内容で応募する」)", () => {
  const NO_METHOD_MODEL: KikakushoModel = {
    async generate(): Promise<ModelResult> {
      return { output: JSON.parse(JSON.stringify(EXAMPLE_NO_METHOD)), stopReason: "end_turn", model: "claude-test", usage: USAGE };
    },
  };

  it("preview 의 대상(ok) 기획서는 아직 남기지 않고 초안 번호를 돌려줘요 → 확정하면 보여 준 그대로 남겨요", async () => {
    const calls: unknown[] = [];
    const { app, store, logs } = setup({ onRecorded: (entry) => calls.push(entry) });
    const res = await post(app, { hitokoto: HITOKOTO, preview: true });
    expect(res.status).toBe(200);
    const body = (await res.json()) as PreviewBody;
    expect(body.kikakusho.eligibility).toBe("ok");
    expect(body.recorded).toBe(false);
    expect(body.draft?.id).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(Date.parse(body.draft?.expiresAt ?? "")).toBeGreaterThan(Date.now());
    expect(store.entries).toHaveLength(0);
    expect(calls).toHaveLength(0);
    expect(logs.find((log) => log.msg === "kikakusho_public")).toMatchObject({ eligibility: "ok", recorded: false, draft: true });

    const done = await confirm(app, { draftId: body.draft?.id });
    expect(done.status).toBe(200);
    expect(await done.json()).toMatchObject({ recorded: true, edited: [], kikakusho: { eligibility: "ok" }, plainText: body.plainText });
    expect(store.entries).toHaveLength(1);
    expect(store.entries[0]).toMatchObject({ entrant: USERS["token-a"], theme: THEME, hitokoto: body.hitokoto, plainText: body.plainText });
    expect(store.entries[0].kikakusho.eligibility).toBe("ok");
    expect(calls).toEqual([{ eligibility: "ok" }]);
    // AI 는 한 번만 불러요
    expect(logs.filter((log) => log.msg === "kikakusho_public")).toHaveLength(1);
    expect(logs.find((log) => log.msg === "kikakusho_confirm")).toMatchObject({ result: "recorded", eligibility: "ok" });

    // 두 번 누르면 410 이고 두 번 남지 않아요
    const again = await confirm(app, { draftId: body.draft?.id });
    expect(again.status).toBe(410);
    expect((await errorOf(again)).code).toBe("draft_expired");
    expect(store.entries).toHaveLength(1);
    // 기록에는 번호 · 한마디 · 이름 · 메일을 남기지 않아요
    const all = JSON.stringify(logs);
    for (const secret of [body.draft?.id ?? "-", "レジ袋", "a@example.com", "テスト 一郎", "sub-a"]) expect(all).not.toContain(secret);
  });

  it("대상이 아니면(no_method 등) preview 여도 지금처럼 바로 남기고, 초안 번호는 없어요", async () => {
    const { app, store } = setup({ model: NO_METHOD_MODEL });
    const res = await post(app, { hitokoto: "レジ袋を使わない", preview: true });
    const body = (await res.json()) as PreviewBody;
    expect(body.kikakusho.eligibility).toBe("no_method");
    expect(body.recorded).toBe(true);
    expect(body).not.toHaveProperty("draft");
    expect(store.entries).toHaveLength(1);
  });

  it("preview 를 보내지 않거나 true 가 아니면 지금처럼 바로 남겨요 (옛 웹 · 앱)", async () => {
    for (const preview of [undefined, false, "true", 1]) {
      const { app, store } = setup();
      const body = (await (await post(app, { hitokoto: HITOKOTO, preview })).json()) as PreviewBody;
      expect(body.recorded).toBe(true);
      expect(body).not.toHaveProperty("draft");
      expect(store.entries).toHaveLength(1);
    }
  });

  it("다른 Google 계정 · 없는 번호 · 60분이 지난 번호 · 새로 만들어 바뀐 번호는 410 이고 남기지 않아요", async () => {
    let now = Date.parse("2026-12-02T03:00:00Z");
    const { app, store } = setup({ now: () => now });
    const first = ((await (await post(app, { hitokoto: HITOKOTO, preview: true })).json()) as PreviewBody).draft?.id;

    expect((await confirm(app, { draftId: first }, { token: "token-b" })).status).toBe(410);
    expect((await confirm(app, { draftId: "AAAAAAAAAAAAAAAAAAAAAA" })).status).toBe(410);

    // 다시 만들면 앞의 번호는 못 써요
    const second = ((await (await post(app, { hitokoto: `${HITOKOTO}。駅前で`, preview: true })).json()) as PreviewBody).draft?.id;
    expect(second).not.toBe(first);
    expect((await confirm(app, { draftId: first })).status).toBe(410);

    now += DRAFT_TTL_MS;
    expect((await confirm(app, { draftId: second })).status).toBe(410);
    expect(store.entries).toHaveLength(0);
  });

  it("남기지 못하면 503 이고 초안은 그대로라 다시 누를 수 있어요", async () => {
    const drafts = createDraftStore(Date.now);
    const { app, logs } = setup({ failingStore: true, drafts });
    const id = ((await (await post(app, { hitokoto: HITOKOTO, preview: true })).json()) as PreviewBody).draft?.id;
    const res = await confirm(app, { draftId: id });
    expect(res.status).toBe(503);
    expect((await errorOf(res)).code).toBe("unavailable");
    expect(drafts.size).toBe(1);
    expect(logs.find((log) => log.msg === "kikakusho_confirm")).toMatchObject({ result: "save_failed" });
  });

  it("로그인 · 본문을 확인해요 (401 · 400 · 413), 꺼져 있으면 503", async () => {
    const { app } = setup();
    const id = ((await (await post(app, { hitokoto: HITOKOTO, preview: true })).json()) as PreviewBody).draft?.id;
    for (const token of [null, "wrong", "expired"]) {
      const res = await confirm(app, { draftId: id }, { token });
      expect(res.status).toBe(401);
      expect((await errorOf(res)).code).toBe("login_required");
    }
    for (const body of [{}, { draftId: 123 }, { draftId: "short" }, { draftId: "../../etc" }]) {
      expect((await confirm(app, body)).status).toBe(400);
    }
    expect((await confirm(app, null, { raw: "{" })).status).toBe(400);
    expect((await confirm(app, null, { raw: JSON.stringify({ draftId: id, pad: "x".repeat(MAX_CONFIRM_BODY_BYTES) }) })).status).toBe(413);
    // 실패한 요청들이 초안을 쓰지 않았어요
    expect((await confirm(app, { draftId: id })).status).toBe(200);

    const off = await confirm(setup({ configured: false }).app, { draftId: id });
    expect(off.status).toBe(503);
  });

  it("웹의 브라우저에서 부를 수 있게 CORS 를 열어요 (POST)", async () => {
    const { app } = setup();
    const preflight = await app.request(PUBLIC_KIKAKUSHO_CONFIRM_PATH, {
      method: "OPTIONS",
      headers: { Origin: ORIGIN, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization,content-type" },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(preflight.headers.get("access-control-allow-methods")).toBe("GET,POST,OPTIONS");
  });
});

describe("초안을 맡기는 곳 (운영 서버는 DB — 서버가 잠들어도 남게)", () => {
  it("서버가 다시 켜져도(새 app) 같은 곳에 맡긴 초안으로 응모할 수 있어요", async () => {
    const drafts = createDraftStore(Date.now);
    const before = setup({ drafts });
    const id = ((await (await post(before.app, { hitokoto: HITOKOTO, preview: true })).json()) as PreviewBody).draft?.id;
    // 잠들었다 깨어난 서버: app · 메모리는 새것, 초안을 맡기는 곳(DB)은 같은 것
    const after = setup({ drafts });
    const res = await confirm(after.app, { draftId: id });
    expect(res.status).toBe(200);
    expect(after.store.entries).toHaveLength(1);
  });

  it("초안을 맡기지 못하면(DB 가 잠깐 안 됨) 예전처럼 바로 응모로 남겨요", async () => {
    const broken: DraftStore = {
      put: async () => {
        throw new Error("db down");
      },
      find: async () => ({ kind: "missing" }),
      remove: async () => {},
    };
    const { app, store, logs } = setup({ drafts: broken });
    const res = await post(app, { hitokoto: HITOKOTO, preview: true });
    expect(res.status).toBe(200);
    const body = (await res.json()) as PreviewBody & { recorded: boolean };
    expect(body.recorded).toBe(true);
    expect(body.draft).toBeUndefined();
    expect(store.entries).toHaveLength(1);
    expect(logs.find((log) => log.msg === "kikakusho_draft_failed")).toMatchObject({ level: "error", error: "Error" });
  });

  it("초안을 읽지 못하면 503 이라 다시 누를 수 있어요. 지우지 못해도 응모는 그대로", async () => {
    const memory = createDraftStore(Date.now);
    let failFind = true;
    const flaky: DraftStore = {
      put: (sub, content) => memory.put(sub, content),
      find: async (id, sub) => {
        if (failFind) throw new Error("db down");
        return memory.find(id, sub);
      },
      remove: async () => {
        throw new Error("db down");
      },
    };
    const { app, store, logs } = setup({ drafts: flaky });
    const id = ((await (await post(app, { hitokoto: HITOKOTO, preview: true })).json()) as PreviewBody).draft?.id;
    const first = await confirm(app, { draftId: id });
    expect(first.status).toBe(503);
    expect((await errorOf(first)).code).toBe("unavailable");
    expect(store.entries).toHaveLength(0);

    failFind = false;
    const second = await confirm(app, { draftId: id });
    expect(second.status).toBe(200);
    expect(store.entries).toHaveLength(1);
    expect(logs.find((log) => log.msg === "kikakusho_draft_remove_failed")).toMatchObject({ level: "error" });
  });
});

describe("확인 화면에서 고친 칸 (confirm 의 fields)", () => {
  type ConfirmBody = {
    recorded: boolean;
    edited: string[];
    kikakusho: { eligibility: string; fields: Record<string, { text: string; added: string }>; warnings: string[] };
    plainText: string | null;
  };
  const SIX = ["who", "problem", "summary", "action", "firstStep", "metric"] as const;
  async function draftOf(app: App) {
    return ((await (await post(app, { hitokoto: HITOKOTO, preview: true })).json()) as PreviewBody).draft?.id;
  }

  it("고친 칸만 바꿔서 남겨요: 고친 칸은 본인의 글(added 없음), 고치기 전의 AI 의 칸은 기록에만, 복사용 글의 마지막 한 줄은 「本人が直したもの」", async () => {
    const { app, store, logs } = setup();
    const id = await draftOf(app);
    const action = "注文のときに\n「小・中・大」を選べるようにする。小は30円引き。";
    const res = await confirm(app, { draftId: id, fields: { action, summary: "量を選べるようにして、食べ残しを減らす。" } });
    expect(res.status).toBe(200);
    const body = (await res.json()) as ConfirmBody;
    expect(body.edited).toEqual(["summary", "action"]);
    expect(body.kikakusho.fields.action).toEqual({ text: "注文のときに 「小・中・大」を選べるようにする。小は30円引き。", added: "" });
    expect(body.kikakusho.fields.who).toEqual(EXAMPLE_OK.who);
    expect(body.plainText).toContain("小は30円引き。");
    expect(body.plainText).not.toContain("小は少し安くする");
    expect(body.plainText?.endsWith(SELF_EDITED_NOTE)).toBe(true);
    // 응모자에게 보내는 답에는 고치기 전의 글이 없어요
    expect(JSON.stringify(body)).not.toContain("original");

    expect(store.entries).toHaveLength(1);
    const saved = store.entries[0];
    expect(saved.plainText).toBe(body.plainText);
    expect(saved.kikakusho).toMatchObject({ edited: ["summary", "action"], original: { action: EXAMPLE_OK.action, summary: EXAMPLE_OK.summary } });
    // 기록에는 고친 칸의 수만 (글은 남기지 않아요)
    expect(logs.find((log) => log.msg === "kikakusho_confirm")).toMatchObject({ result: "recorded", edited: 2 });
    expect(JSON.stringify(logs)).not.toContain("30円引き");
  });

  it("AI 의 글 그대로 보내면 고치지 않은 것 (마지막 한 줄도 그대로)", async () => {
    const { app, store } = setup();
    const id = await draftOf(app);
    const same = `${EXAMPLE_OK.action.text}小は少し安くする${AI_ADDED_MARK}。`;
    const body = (await (await confirm(app, { draftId: id, fields: { action: same } })).json()) as ConfirmBody;
    expect(body.edited).toEqual([]);
    expect(body.kikakusho.fields.action).toEqual(EXAMPLE_OK.action);
    expect(body.plainText?.endsWith(SELF_AI_NOTE)).toBe(true);
    expect(store.entries[0].kikakusho).not.toHaveProperty("edited");
  });

  it(`고친 칸이 틀리면 400 invalid_edit 이고 초안은 그대로 (비었음 · ${MAX_EDIT_LENGTH}자 넘음 · 없는 칸 · 글이 아님)`, async () => {
    const { app, store } = setup();
    const id = await draftOf(app);
    for (const fields of [{ who: "  " }, { who: "あ".repeat(MAX_EDIT_LENGTH + 1) }, { name: "x" }, { who: 1 }, "who", ["who"]]) {
      const res = await confirm(app, { draftId: id, fields });
      expect(res.status).toBe(400);
      expect((await errorOf(res)).code).toBe("invalid_edit");
    }
    expect(store.entries).toHaveLength(0);
    // 6칸을 모두 3000자로 고쳐도 받아요 (본문 한도 안)
    const full = Object.fromEntries(SIX.map((key) => [key, "あ".repeat(MAX_EDIT_LENGTH)]));
    const res = await confirm(app, { draftId: id, fields: full });
    expect(res.status).toBe(200);
    const body = (await res.json()) as ConfirmBody;
    expect(body.edited).toEqual([...SIX]);
    expect(body.kikakusho.warnings).toContain("too_long");
  });

  it("연락처처럼 보이는 것은 가려요", async () => {
    const { app, store } = setup();
    const id = await draftOf(app);
    const body = (await (await confirm(app, { draftId: id, fields: { who: "連絡は test@example.com まで" } })).json()) as ConfirmBody;
    expect(body.kikakusho.fields.who.text).toBe("連絡は 〔メール〕 まで");
    expect(body.kikakusho.warnings).toContain("personal_info_masked");
    expect(JSON.stringify(store.entries[0].kikakusho.fields)).not.toContain("test@example.com");
  });

  it("남기지 못하면 503 이고 초안은 그대로라, 같은 고친 칸으로 다시 누를 수 있어요", async () => {
    const drafts = createDraftStore(Date.now);
    const { app } = setup({ failingStore: true, drafts });
    const id = await draftOf(app);
    expect((await confirm(app, { draftId: id, fields: { metric: "重さ" } })).status).toBe(503);
    expect(drafts.size).toBe(1);
  });
});

describe("웹(packages/core)과 서버의 약속이 같아요", () => {
  it("주소 · 6칸 · 글자 수 · 테마 · 칸 이름", async () => {
    const core = await import("@sdgs-compass/core/kikakusho");
    const { MESSAGES } = await import("@sdgs-compass/core/messages");
    const rules = await import("./kikakusho/rules");
    expect(core.KIKAKUSHO_API_PATH).toBe(PUBLIC_KIKAKUSHO_PATH);
    expect(core.KIKAKUSHO_CONFIRM_PATH).toBe(PUBLIC_KIKAKUSHO_CONFIRM_PATH);
    expect([...core.KIKAKUSHO_FIELD_KEYS]).toEqual([...rules.FIELD_KEYS]);
    expect([...core.KIKAKUSHO_ELIGIBILITIES]).toEqual([...rules.ELIGIBILITIES]);
    expect(core.HITOKOTO_MAX).toBe(rules.MAX_HITOKOTO_LENGTH);
    expect(core.KIKAKUSHO_EDIT_MAX).toBe(MAX_EDIT_LENGTH);
    expect(core.KIKAKUSHO_ADDED_MARK).toBe(rules.AI_ADDED_MARK);
    expect(core.KIKAKUSHO_FALLBACK_THEME).toBe(rules.DEFAULT_THEME);
    for (const key of rules.FIELD_KEYS) expect(MESSAGES[core.KIKAKUSHO_FIELD_LABEL_KEYS[key]].ja).toBe(rules.FIELD_LABELS[key]);
  });
});

// 12/3 추가: 한국어 화면에서는 기획서를 한국어로 만들고, 응모로 남길 때 심사용으로 일본어로 번역해요
describe("한국어 화면 (lang: ko)", () => {
  const KO_HITOKOTO = "편의점에서 비닐봉투를 거절하면 스탬프를 하나 준다";
  const KO_OK = {
    eligibility: "ok",
    reason: "",
    who: { text: "편의점에서 물건을 사는 학생.", added: "" },
    problem: { text: "비닐봉투를 받고 바로 버린다.", added: "" },
    summary: { text: "봉투를 거절하면 스탬프를 줘서 봉투를 줄인다.", added: "" },
    action: { text: "계산할 때 봉투를 거절하면 스탬프를 하나 준다.", added: "10개를 모으면 음료를 하나 준다." },
    firstStep: { text: "1주일 동안 학내 매점 한 곳에서 시험한다.", added: "" },
    metric: { text: "1주일 동안 나간 봉투의 수를 시험 전 1주일과 비교한다.", added: "" },
    questions: ["어느 가게에서 시험하고 싶나요?"],
  };
  const JA = {
    hitokoto: "コンビニでレジ袋をことわったら、スタンプを1つあげる",
    reason: "",
    who: { text: "コンビニで買い物をする学生。", added: "" },
    problem: { text: "レジ袋をもらって、すぐ捨てている。", added: "" },
    summary: { text: "袋をことわるとスタンプがもらえるようにして、袋を減らす。", added: "" },
    action: { text: "会計のときに袋をことわったら、スタンプを1つあげる。", added: "10個集めたら飲み物を1つあげる。" },
    firstStep: { text: "1週間、学内の売店1か所で試す。", added: "" },
    metric: { text: "1週間に出た袋の数を、試す前の1週間とくらべる。", added: "" },
    questions: ["どのお店で試したいですか？"],
  };

  /** 기획서 · 번역을 system 으로 가려서 답하는 가짜 AI. translate 가 "fail" 이면 오류, "hang" 이면 끝나지 않아요 */
  function koModel(options: { translate?: "ok" | "fail" | "hang" } = {}) {
    const calls: { system: string; user: string; schema?: Record<string, unknown> }[] = [];
    const model: KikakushoModel = {
      async generate(prompt): Promise<ModelResult> {
        calls.push(prompt);
        if (prompt.system === TRANSLATE_SYSTEM_PROMPT) {
          if (options.translate === "fail") throw new KikakushoUpstreamError("Claude API error (InternalServerError)", 500);
          if (options.translate === "hang") return new Promise<ModelResult>(() => undefined);
          return { output: JSON.parse(JSON.stringify(JA)), stopReason: "end_turn", model: "claude-test", usage: USAGE };
        }
        return { output: JSON.parse(JSON.stringify(KO_OK)), stopReason: "end_turn", model: "claude-test", usage: USAGE };
      },
    };
    return { model, calls };
  }

  it("만들 때 한국어 규칙을 붙이고, 확인 화면 · 응모 완료는 한국어. 남기는 기획서는 일본어 번역 + 한국어 원문", async () => {
    const { model, calls } = koModel();
    const { app, store, logs } = setup({ model });
    const preview = await post(app, { hitokoto: KO_HITOKOTO, preview: true, lang: "ko" });
    expect(preview.status).toBe(200);
    const body = (await preview.json()) as PreviewBody & { lang: string; kikakusho: { fields: Record<string, { text: string }> } };
    expect(body.lang).toBe("ko");
    expect(body.kikakusho.fields.who.text).toBe(KO_OK.who.text);
    expect(calls[0].system).toBe(kikakushoSystemPrompt("ko"));
    expect(calls[0].system).toContain(KOREAN_OUTPUT_RULES);
    expect(store.entries).toHaveLength(0);

    const res = await confirm(app, { draftId: body.draft?.id, fields: { action: "계산할 때 봉투를 거절하면 스탬프를 준다." } });
    expect(res.status).toBe(200);
    const done = (await res.json()) as { kikakusho: { fields: Record<string, { text: string }> }; edited: string[] };
    // 응모자에게 돌려주는 것은 한국어 (본인이 고친 칸 그대로)
    expect(done.edited).toEqual(["action"]);
    expect(done.kikakusho.fields.action.text).toBe("계산할 때 봉투를 거절하면 스탬프를 준다.");
    expect(done.kikakusho.fields.who.text).toBe(KO_OK.who.text);

    // 번역은 한 번, 고친 칸까지 넣어서
    expect(calls).toHaveLength(2);
    expect(calls[1].system).toBe(TRANSLATE_SYSTEM_PROMPT);
    expect(calls[1].schema).toBe(TRANSLATION_SCHEMA);
    expect(JSON.parse(calls[1].user)).toMatchObject({ hitokoto: KO_HITOKOTO, action: { text: "계산할 때 봉투를 거절하면 스탬프를 준다.", added: "" } });

    expect(store.entries).toHaveLength(1);
    const saved = store.entries[0];
    expect(saved.hitokoto).toBe(KO_HITOKOTO);
    expect(saved.kikakusho.fields.who.text).toBe(JA.who.text);
    expect(saved.kikakusho.questions).toEqual(JA.questions);
    expect(saved.kikakusho.lang).toBe("ko");
    expect(saved.kikakusho.hitokotoJa).toBe(JA.hitokoto);
    expect(saved.kikakusho.source?.fields.action.text).toBe("계산할 때 봉투를 거절하면 스탬프를 준다.");
    expect(saved.kikakusho.source?.fields.who.text).toBe(KO_OK.who.text);
    expect(saved.kikakusho.translationFailed).toBeUndefined();
    // 고친 칸의 기록(edited · original)은 그대로
    expect((saved.kikakusho as { edited?: string[] }).edited).toEqual(["action"]);
    expect(logs.find((log) => log.msg === "kikakusho_translate")).toMatchObject({ result: "ok" });
  });

  it("번역에 실패하거나 시간이 넘으면 한국어 그대로 남기고 표시만 붙여요 (응모는 성공)", async () => {
    for (const translate of ["fail", "hang"] as const) {
      const { model } = koModel({ translate });
      const { app, store, logs } = setup({ model, translateTimeoutMs: 50 });
      const preview = (await (await post(app, { hitokoto: KO_HITOKOTO, preview: true, lang: "ko" })).json()) as PreviewBody;
      const res = await confirm(app, { draftId: preview.draft?.id });
      expect(res.status).toBe(200);
      const saved = store.entries[0];
      expect(saved.kikakusho.fields.who.text).toBe(KO_OK.who.text);
      expect(saved.kikakusho.lang).toBe("ko");
      expect(saved.kikakusho.translationFailed).toBe(true);
      expect(logs.find((log) => log.msg === "kikakusho_translate")).toMatchObject({ level: "error", result: "failed" });
    }
  });

  it("lang 이 없거나 ja · 모르는 값이면 지금처럼 일본어로 만들고 번역하지 않아요", async () => {
    for (const lang of [undefined, "ja", "fr"]) {
      const { model, calls } = koModel();
      const { app, store } = setup({ model });
      const preview = (await (await post(app, { hitokoto: HITOKOTO, preview: true, ...(lang ? { lang } : {}) })).json()) as PreviewBody & { lang: string };
      expect(preview.lang).toBe("ja");
      expect(calls[0].system).toBe(kikakushoSystemPrompt("ja"));
      await confirm(app, { draftId: preview.draft?.id });
      expect(calls).toHaveLength(1);
      expect(store.entries[0].kikakusho.lang).toBeUndefined();
    }
  });
});
