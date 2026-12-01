import { describe, expect, it } from "vitest";
import {
  DEFAULT_API_BASE_URL,
  type FetchLike,
  HITOKOTO_MAX,
  KIKAKUSHO_FALLBACK_THEME,
  KIKAKUSHO_FIELD_KEYS,
  KIKAKUSHO_FIELD_LABEL_KEYS,
  KIKAKUSHO_RESULT_KEYS,
  apiBaseUrl,
  checkHitokoto,
  failureMessage,
  fetchKikakushoStatus,
  hitokotoLength,
  parseKikakushoView,
  requestKikakusho,
  splitSentences,
} from "./kikakusho";
import { MESSAGES } from "./messages";

// 한마디 · 기획서는 모두 가짜 값이에요
const HITOKOTO = "コンビニでレジ袋をことわる人に、スタンプを1つあげる";
const BASE = "https://api.example";
const TOKEN = "header.payload.signature";
const CLIENT_ID = "1234567890-abcdefghij.apps.googleusercontent.com";

function okBody(overrides: Record<string, unknown> = {}) {
  return {
    kikakusho: {
      eligibility: "ok",
      reason: "",
      fields: {
        who: { text: "コンビニでよく買い物をする学生。", added: "" },
        problem: { text: "レジ袋をつい受け取ってしまう。", added: "" },
        summary: { text: "ことわった人にスタンプ。", added: "" },
        action: { text: "レジでことわった人にスタンプを1つ押す。", added: "10個で小さな特典。たとえば〔要確認〕。" },
        firstStep: { text: "", added: "1週間、自分たちで数える。" },
        metric: { text: "", added: "ことわった人の数。" },
      },
      questions: ["どこのコンビニで試しますか？", ""],
      warnings: ["needs_check"],
    },
    hitokoto: HITOKOTO,
    maskedInInput: [],
    plainText: "【ひとこと】…\n\nこの企画書は、ひとことをもとにAIが整えた下書きです。",
    theme: KIKAKUSHO_FALLBACK_THEME,
    rulesVersion: "2026-11-30",
    recorded: true,
    ...overrides,
  };
}

/** 정해진 답을 돌려주는 가짜 fetch. 받은 요청을 기록해요 */
function fakeFetch(status: number, body: unknown, headers: Record<string, string> = {}) {
  const calls: { url: string; init?: Parameters<FetchLike>[1] }[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    calls.push({ url, init });
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: { get: (name: string) => headers[name] ?? headers[name.toLowerCase()] ?? null },
      json: async () => {
        if (body instanceof Error) throw body;
        return body;
      },
    };
  };
  return { fetchImpl, calls };
}

describe("apiBaseUrl", () => {
  it("끝의 / 를 떼고, 비었거나 이상하면 기본 주소", () => {
    expect(apiBaseUrl("https://api.example/")).toBe("https://api.example");
    expect(apiBaseUrl(" http://localhost:8787 ")).toBe("http://localhost:8787");
    expect(apiBaseUrl(undefined)).toBe(DEFAULT_API_BASE_URL);
    expect(apiBaseUrl("")).toBe(DEFAULT_API_BASE_URL);
    expect(apiBaseUrl("javascript:alert(1)")).toBe(DEFAULT_API_BASE_URL);
  });
});

describe("한마디 확인", () => {
  it("서버와 같게 세요: 빈칸 · 줄바꿈은 하나로, 앞뒤는 빼요", () => {
    expect(hitokotoLength("  あい\n\n う  ")).toBe(4);
    expect(checkHitokoto("   \n ")).toBe("empty");
    expect(checkHitokoto("あ".repeat(HITOKOTO_MAX))).toBeNull();
    expect(checkHitokoto("あ".repeat(HITOKOTO_MAX + 1))).toBe("too_long");
  });

  it("문장으로 나눠요", () => {
    expect(splitSentences("A。B！ C？")).toEqual(["A。", "B！", "C？"]);
    expect(splitSentences("")).toEqual([]);
  });
});

describe("parseKikakushoView", () => {
  it("6칸 · 보탠 문장 · 질문 · 〔要確認〕 · 복사용 글", () => {
    const view = parseKikakushoView(okBody());
    expect(view).not.toBeNull();
    expect(Object.keys(view!.fields)).toEqual([...KIKAKUSHO_FIELD_KEYS]);
    expect(view!.fields.action.added).toEqual(["10個で小さな特典。", "たとえば〔要確認〕。"]);
    expect(view!.questions).toEqual(["どこのコンビニで試しますか？"]);
    expect(view!.needsCheck).toBe(true);
    expect(view!.hasAdded).toBe(true);
    expect(view!.masked).toBe(false);
    expect(view!.recorded).toBe(true);
    expect(view!.plainText).toContain("AIが整えた下書き");
    expect(view!.hitokoto).toBe(HITOKOTO);
    expect(parseKikakushoView({ ...okBody(), hitokoto: 3 })!.hitokoto).toBe("");
  });

  it("대상이 아니면 코멘트를 보여 주고 복사용 글은 없어요", () => {
    const empty = { text: "", added: "" };
    const body = okBody({ plainText: null, maskedInInput: ["email"] });
    body.kikakusho = { ...body.kikakusho, eligibility: "no_method", reason: "減らす方法が書かれていません。", fields: Object.fromEntries(KIKAKUSHO_FIELD_KEYS.map((key) => [key, empty])) as never, questions: [] };
    const view = parseKikakushoView(body);
    expect(view).toMatchObject({ eligibility: "no_method", reason: "減らす方法が書かれていません。", plainText: null, masked: true, hasAdded: false });
  });

  it("모양이 틀리면 null", () => {
    expect(parseKikakushoView(null)).toBeNull();
    expect(parseKikakushoView({})).toBeNull();
    expect(parseKikakushoView(okBody({ kikakusho: { eligibility: "great", fields: {} } }))).toBeNull();
    const missing = okBody();
    delete (missing.kikakusho.fields as Record<string, unknown>).metric;
    expect(parseKikakushoView(missing)).toBeNull();
    const allEmpty = okBody();
    allEmpty.kikakusho.fields = Object.fromEntries(KIKAKUSHO_FIELD_KEYS.map((key) => [key, { text: "", added: "" }])) as never;
    expect(parseKikakushoView(allEmpty)).toBeNull();
  });
});

describe("requestKikakusho", () => {
  it("한마디만 JSON 으로, 로그인 토큰은 Authorization 으로 보내고, 200 이면 기획서", async () => {
    const { fetchImpl, calls } = fakeFetch(200, okBody());
    const outcome = await requestKikakusho(`${BASE}/`, HITOKOTO, TOKEN, fetchImpl);
    expect(outcome.ok).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`${BASE}/v1/kikakusho`);
    expect(calls[0].init?.method).toBe("POST");
    expect(calls[0].init?.headers).toEqual({ "Content-Type": "application/json", Authorization: `Bearer ${TOKEN}` });
    expect(JSON.parse(calls[0].init?.body ?? "")).toEqual({ hitokoto: HITOKOTO });
  });

  it("비었거나 너무 길거나 로그인하지 않았으면 보내지 않아요", async () => {
    const { fetchImpl, calls } = fakeFetch(200, okBody());
    expect(await requestKikakusho(BASE, "  ", TOKEN, fetchImpl)).toEqual({ ok: false, failure: { kind: "invalid" } });
    expect(await requestKikakusho(BASE, "あ".repeat(HITOKOTO_MAX + 1), TOKEN, fetchImpl)).toEqual({ ok: false, failure: { kind: "invalid" } });
    expect(await requestKikakusho(BASE, HITOKOTO, " ", fetchImpl)).toEqual({ ok: false, failure: { kind: "login" } });
    expect(calls).toHaveLength(0);
  });

  it("상태 번호마다 실패의 종류", async () => {
    const limited = fakeFetch(429, { error: { code: "rate_limited", scope: "user" } }, { "Retry-After": "125" });
    expect(await requestKikakusho(BASE, HITOKOTO, TOKEN, limited.fetchImpl)).toEqual({ ok: false, failure: { kind: "rate_limited", scope: "user", retryAfterSec: 125 } });
    const bodyOnly = fakeFetch(429, { error: { code: "rate_limited", scope: "hourly", retryAfter: 1800 } });
    expect(await requestKikakusho(BASE, HITOKOTO, TOKEN, bodyOnly.fetchImpl)).toEqual({ ok: false, failure: { kind: "rate_limited", scope: "hourly", retryAfterSec: 1800 } });
    const unknownScope = fakeFetch(429, new Error("not json"));
    expect(await requestKikakusho(BASE, HITOKOTO, TOKEN, unknownScope.fetchImpl)).toEqual({ ok: false, failure: { kind: "rate_limited", scope: "hourly", retryAfterSec: null } });
    expect(await requestKikakusho(BASE, HITOKOTO, TOKEN, fakeFetch(400, {}).fetchImpl)).toEqual({ ok: false, failure: { kind: "invalid" } });
    expect(await requestKikakusho(BASE, HITOKOTO, TOKEN, fakeFetch(401, {}).fetchImpl)).toEqual({ ok: false, failure: { kind: "login" } });
    expect(await requestKikakusho(BASE, HITOKOTO, TOKEN, fakeFetch(503, {}).fetchImpl)).toEqual({ ok: false, failure: { kind: "off" } });
    expect(await requestKikakusho(BASE, HITOKOTO, TOKEN, fakeFetch(502, {}).fetchImpl)).toEqual({ ok: false, failure: { kind: "ai" } });
    expect(await requestKikakusho(BASE, HITOKOTO, TOKEN, fakeFetch(500, {}).fetchImpl)).toEqual({ ok: false, failure: { kind: "network" } });
    expect(await requestKikakusho(BASE, HITOKOTO, TOKEN, fakeFetch(200, { hello: 1 }).fetchImpl)).toEqual({ ok: false, failure: { kind: "network" } });
  });

  it("닿지 않거나 (앱이 건 시간 제한 · 취소로) 멈추면 network", async () => {
    const throwing: FetchLike = async () => {
      throw new TypeError("Network request failed");
    };
    expect(await requestKikakusho(BASE, HITOKOTO, TOKEN, throwing)).toEqual({ ok: false, failure: { kind: "network" } });
  });
});

describe("fetchKikakushoStatus", () => {
  it("켜져 있는지 · 테마 · 글자 수 · Google 클라이언트 ID. 닿지 않으면 null", async () => {
    const on = fakeFetch(200, { enabled: true, theme: "テーマA", maxLength: 300, login: "google", googleClientId: CLIENT_ID });
    expect(await fetchKikakushoStatus(BASE, on.fetchImpl)).toEqual({ enabled: true, theme: "テーマA", maxLength: 300, googleClientId: CLIENT_ID });
    expect(on.calls[0].url).toBe(`${BASE}/v1/kikakusho`);
    expect(await fetchKikakushoStatus(BASE, fakeFetch(200, { enabled: false, theme: null, maxLength: 300, googleClientId: null }).fetchImpl)).toEqual({
      enabled: false,
      theme: KIKAKUSHO_FALLBACK_THEME,
      maxLength: 300,
      googleClientId: null,
    });
    // 클라이언트 ID 의 모양이 아니면 쓰지 않아요
    expect((await fetchKikakushoStatus(BASE, fakeFetch(200, { enabled: true, googleClientId: "javascript:alert(1)" }).fetchImpl))?.googleClientId).toBeNull();
    expect(await fetchKikakushoStatus(BASE, fakeFetch(500, {}).fetchImpl)).toBeNull();
    expect(await fetchKikakushoStatus(BASE, fakeFetch(200, { theme: "x" }).fetchImpl)).toBeNull();
  });
});

describe("문구", () => {
  it("실패 안내: 분은 올림 · 1분 이상, 하루 한도는 내일", () => {
    expect(failureMessage({ kind: "rate_limited", scope: "user", retryAfterSec: 61 })).toEqual({ key: "kikakusho.error.user", params: { minutes: 2 } });
    expect(failureMessage({ kind: "login" })).toEqual({ key: "kikakusho.error.login" });
    expect(failureMessage({ kind: "rate_limited", scope: "hourly", retryAfterSec: 5 })).toEqual({ key: "kikakusho.error.hourly", params: { minutes: 1 } });
    expect(failureMessage({ kind: "rate_limited", scope: "daily", retryAfterSec: 9999 })).toEqual({ key: "kikakusho.error.daily" });
    expect(failureMessage({ kind: "invalid" })).toEqual({ key: "kikakusho.error.tooLong", params: { max: HITOKOTO_MAX } });
  });

  it("쓰는 문구 키가 모두 사전에 있어요", () => {
    for (const key of [...Object.values(KIKAKUSHO_FIELD_LABEL_KEYS), ...Object.values(KIKAKUSHO_RESULT_KEYS)]) expect(MESSAGES).toHaveProperty(key);
    for (const kind of ["invalid", "login", "off", "ai", "network"] as const) expect(MESSAGES).toHaveProperty(failureMessage({ kind }).key);
  });
});
