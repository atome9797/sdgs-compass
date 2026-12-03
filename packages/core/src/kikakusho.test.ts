import { describe, expect, it } from "vitest";
import {
  DEFAULT_API_BASE_URL,
  type FetchLike,
  HITOKOTO_MAX,
  KIKAKUSHO_ADDED_MARK,
  KIKAKUSHO_EDIT_MAX,
  KIKAKUSHO_FALLBACK_THEME,
  KIKAKUSHO_FIELD_KEYS,
  KIKAKUSHO_FIELD_LABEL_KEYS,
  KIKAKUSHO_RESULT_KEYS,
  apiBaseUrl,
  checkEdit,
  checkHitokoto,
  collectEdits,
  failureMessage,
  fieldEditText,
  isEditChanged,
  reviewMarks,
  fetchKikakushoStatus,
  hitokotoLength,
  KIKAKUSHO_CONFIRM_PATH,
  confirmKikakusho,
  type KikakushoView,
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
    // 2026-12-02: 3000자까지
    expect(HITOKOTO_MAX).toBe(3000);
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
    expect(view!.edited).toEqual([]);
    expect(parseKikakushoView({ ...okBody(), hitokoto: 3 })!.hitokoto).toBe("");
  });

  it("대상이 아니면 코멘트를 보여 주고 복사용 글은 없어요", () => {
    const empty = { text: "", added: "" };
    const body = okBody({ plainText: null, maskedInInput: ["email"] });
    body.kikakusho = { ...body.kikakusho, eligibility: "no_method", reason: "減らす方法が書かれていません。", fields: Object.fromEntries(KIKAKUSHO_FIELD_KEYS.map((key) => [key, empty])) as never, questions: [] };
    const view = parseKikakushoView(body);
    expect(view).toMatchObject({ eligibility: "no_method", reason: "減らす方法が書かれていません。", plainText: null, masked: true, hasAdded: false });
  });

  it("초안 번호: preview 로 받은 대상(ok) 기획서이고 아직 남지 않았을 때만", () => {
    const DRAFT = "AbCdEfGhIjKlMnOpQrStUv";
    expect(parseKikakushoView(okBody({ recorded: false, draft: { id: DRAFT, expiresAt: "2026-12-02T04:00:00.000Z" } }))!.draftId).toBe(DRAFT);
    // 옛 서버(draft 없음) · 이미 남았음 · 모양이 틀림 → null (그러면 확인 화면 없이 지금처럼)
    expect(parseKikakushoView(okBody())!.draftId).toBeNull();
    expect(parseKikakushoView(okBody({ recorded: true, draft: { id: DRAFT } }))!.draftId).toBeNull();
    for (const draft of [DRAFT, { id: "short" }, { id: "../../x/y/z/aaaaaaaaaa" }, { id: 12 }, null]) {
      expect(parseKikakushoView(okBody({ recorded: false, draft }))!.draftId).toBeNull();
    }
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

  it("확인 화면이 있으면 preview: true 를 같이 보내요", async () => {
    const { fetchImpl, calls } = fakeFetch(200, okBody({ recorded: false, draft: { id: "AbCdEfGhIjKlMnOpQrStUv" } }));
    const outcome = await requestKikakusho(BASE, HITOKOTO, TOKEN, fetchImpl, { preview: true });
    expect(JSON.parse(calls[0].init?.body ?? "")).toEqual({ hitokoto: HITOKOTO, preview: true });
    expect(outcome.ok && outcome.value.draftId).toBe("AbCdEfGhIjKlMnOpQrStUv");
    await requestKikakusho(BASE, HITOKOTO, TOKEN, fetchImpl, { preview: false });
    expect(JSON.parse(calls[1].init?.body ?? "")).toEqual({ hitokoto: HITOKOTO });
  });

  it("한국어 화면(12/3)은 lang: ko 를 같이 보내고, 서버가 ko 로 답하면 view.lang 도 ko. 옛 서버(lang 없음)는 ja", async () => {
    const { fetchImpl, calls } = fakeFetch(200, okBody({ recorded: false, lang: "ko", draft: { id: "AbCdEfGhIjKlMnOpQrStUv" } }));
    const outcome = await requestKikakusho(BASE, HITOKOTO, TOKEN, fetchImpl, { preview: true, lang: "ko" });
    expect(JSON.parse(calls[0].init?.body ?? "")).toEqual({ hitokoto: HITOKOTO, preview: true, lang: "ko" });
    expect(outcome.ok && outcome.value.lang).toBe("ko");
    await requestKikakusho(BASE, HITOKOTO, TOKEN, fetchImpl, { preview: true, lang: "ja" });
    expect(JSON.parse(calls[1].init?.body ?? "")).toEqual({ hitokoto: HITOKOTO, preview: true });
    expect(parseKikakushoView(okBody())!.lang).toBe("ja");
    expect(parseKikakushoView(okBody({ lang: "fr" }))!.lang).toBe("ja");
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

describe("confirmKikakusho (「この内容で応募する」)", () => {
  const DRAFT = "AbCdEfGhIjKlMnOpQrStUv";
  const review = (): KikakushoView => parseKikakushoView(okBody({ recorded: false, draft: { id: DRAFT } }))!;

  it("초안 번호만 JSON 으로, 로그인 토큰은 Authorization 으로 보내고, recorded: true 면 응모된 기획서 (옛 서버: 확인한 그대로)", async () => {
    const { fetchImpl, calls } = fakeFetch(200, { recorded: true });
    const view = review();
    const outcome = await confirmKikakusho(`${BASE}/`, view, TOKEN, fetchImpl);
    expect(outcome).toEqual({ ok: true, value: { ...view, recorded: true, draftId: null } });
    expect(calls[0].url).toBe(`${BASE}${KIKAKUSHO_CONFIRM_PATH}`);
    expect(calls[0].init?.method).toBe("POST");
    expect(calls[0].init?.headers).toEqual({ "Content-Type": "application/json", Authorization: `Bearer ${TOKEN}` });
    expect(JSON.parse(calls[0].init?.body ?? "")).toEqual({ draftId: DRAFT });
  });

  it("고친 칸은 fields 로 보내고, 서버가 돌려준 칸 · 복사용 글 · 고친 칸으로 바꿔요", async () => {
    const view = review();
    const fields = { ...okBody().kikakusho.fields, action: { text: "レジでことわった人に、スタンプを2つ押す。", added: "" } };
    const { fetchImpl, calls } = fakeFetch(200, {
      recorded: true,
      edited: ["action", "nope"],
      kikakusho: { eligibility: "ok", fields, warnings: [] },
      plainText: "【ひとこと】…\n\nこの企画書は、ひとことをもとにAIが整えた下書きを、本人が直したものです。",
    });
    const outcome = await confirmKikakusho(BASE, view, TOKEN, fetchImpl, { action: "レジでことわった人に、スタンプを2つ押す。" });
    expect(JSON.parse(calls[0].init?.body ?? "")).toEqual({ draftId: DRAFT, fields: { action: "レジでことわった人に、スタンプを2つ押す。" } });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.value.edited).toEqual(["action"]);
    expect(outcome.value.fields.action).toEqual({ text: "レジでことわった人に、スタンプを2つ押す。", added: [] });
    expect(outcome.value.plainText).toContain("本人が直したもの");
    // 〔要確認〕 · AI 가 보탠 문장이 남아 있는지는 받은 칸으로 다시 봐요
    expect(outcome.value.needsCheck).toBe(false);
    expect(outcome.value.hasAdded).toBe(true);
    expect(outcome.value).toMatchObject({ recorded: true, draftId: null, questions: view.questions, hitokoto: view.hitokoto });
  });

  it("상태 번호마다 실패의 종류 (410 = 다시 만들기, 400 invalid_edit = 고쳐서 다시, 503 = 다시 누르기)", async () => {
    const cases: [number, unknown, string][] = [
      [410, { error: { code: "draft_expired" } }, "expired"],
      [400, { error: { code: "invalid_edit" } }, "edit"],
      [400, { error: { code: "invalid_request" } }, "expired"],
      [400, new Error("not json"), "expired"],
      [400, {}, "expired"],
      [413, {}, "expired"],
      [404, {}, "expired"],
      [401, {}, "login"],
      [503, {}, "save"],
      [500, {}, "network"],
      [200, { recorded: false }, "network"],
      [200, new Error("not json"), "network"],
    ];
    for (const [status, body, kind] of cases) {
      expect(await confirmKikakusho(BASE, review(), TOKEN, fakeFetch(status, body).fetchImpl)).toEqual({ ok: false, failure: { kind } });
    }
    const { fetchImpl, calls } = fakeFetch(200, { recorded: true });
    expect(await confirmKikakusho(BASE, review(), " ", fetchImpl)).toEqual({ ok: false, failure: { kind: "login" } });
    // 초안 번호가 없는 기획서(이미 남았음)는 보내지 않아요
    expect(await confirmKikakusho(BASE, parseKikakushoView(okBody())!, TOKEN, fetchImpl)).toEqual({ ok: false, failure: { kind: "expired" } });
    expect(calls).toHaveLength(0);
    const throwing: FetchLike = async () => {
      throw new TypeError("Network request failed");
    };
    expect(await confirmKikakusho(BASE, review(), TOKEN, throwing)).toEqual({ ok: false, failure: { kind: "network" } });
  });
});

describe("확인 화면에서 칸 고치기", () => {
  it("「直す」의 처음 글은 서버의 복사용 글과 같은 모양: 끝에 「。」, AI 가 보탠 문장마다 표시", () => {
    const view = parseKikakushoView(okBody())!;
    expect(fieldEditText(view.fields.action)).toBe(`レジでことわった人にスタンプを1つ押す。10個で小さな特典${KIKAKUSHO_ADDED_MARK}。たとえば〔要確認〕${KIKAKUSHO_ADDED_MARK}。`);
    expect(fieldEditText(view.fields.summary)).toBe("ことわった人にスタンプ。");
    expect(fieldEditText({ text: "そうする", added: ["本当？"] })).toBe(`そうする。本当${KIKAKUSHO_ADDED_MARK}？`);
    expect(fieldEditText({ text: "", added: [] })).toBe("");
  });

  it("비었거나 너무 길면 보내지 않아요 (세는 방법은 한마디와 같아요)", () => {
    expect(checkEdit(" \n ")).toBe("empty");
    expect(checkEdit("あ".repeat(KIKAKUSHO_EDIT_MAX))).toBeNull();
    expect(checkEdit("あ".repeat(KIKAKUSHO_EDIT_MAX + 1))).toBe("too_long");
    expect(checkEdit("あいう", 2)).toBe("too_long");
  });

  it("보낼 칸: 연 칸 중 AI 의 글과 달라진 것만, 줄바꿈 · 빈칸을 접어서", () => {
    const view = parseKikakushoView(okBody())!;
    const edits = collectEdits(view, {
      // 연 채로 그대로 둔 칸 (빈칸만 다름) → 보내지 않아요
      action: `  ${fieldEditText(view.fields.action)}\n`,
      who: "コンビニで\nよく買い物をする\n\n高校生と大学生。",
    });
    expect(edits).toEqual({ who: "コンビニで よく買い物をする 高校生と大学生。" });
    expect(collectEdits(view, {})).toEqual({});
  });
});

describe("fetchKikakushoStatus", () => {
  it("켜져 있는지 · 테마 · 글자 수 · Google 클라이언트 ID. 닿지 않으면 null", async () => {
    const on = fakeFetch(200, { enabled: true, theme: "テーマA", maxLength: 3000, editMaxLength: 3000, login: "google", googleClientId: CLIENT_ID });
    expect(await fetchKikakushoStatus(BASE, on.fetchImpl)).toEqual({ enabled: true, theme: "テーマA", maxLength: 3000, editMaxLength: 3000, googleClientId: CLIENT_ID });
    expect(on.calls[0].url).toBe(`${BASE}/v1/kikakusho`);
    expect(await fetchKikakushoStatus(BASE, fakeFetch(200, { enabled: false, theme: null, maxLength: 300, googleClientId: null }).fetchImpl)).toEqual({
      enabled: false,
      theme: KIKAKUSHO_FALLBACK_THEME,
      maxLength: 300,
      // 칸을 고칠 수 없는 (옛) 서버
      editMaxLength: null,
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
    for (const kind of ["invalid", "login", "off", "ai", "network", "expired", "save", "edit"] as const) expect(MESSAGES).toHaveProperty(failureMessage({ kind }).key);
    for (const key of ["title", "lead", "leadEdit", "confirm", "confirming", "rewrite", "note", "edit", "editAria", "revert", "revertAria", "changed", "editHint", "editEmpty", "editTooLong"]) {
      expect(MESSAGES).toHaveProperty(`kikakusho.review.${key}`);
    }
    expect(MESSAGES).toHaveProperty("kikakusho.edited");
    expect(failureMessage({ kind: "edit" })).toEqual({ key: "kikakusho.error.edit", params: { max: KIKAKUSHO_EDIT_MAX } });
  });
});

describe("reviewMarks · isEditChanged (확인 화면에서 지금 보이는 글)", () => {
  it("연 칸은 고치는 글로, 닫힌 칸은 AI 의 글로 〔要確認〕 · AI 표시를 봐요", () => {
    const view = parseKikakushoView(okBody())!;
    expect(reviewMarks(view, {})).toEqual({ needsCheck: true, hasAdded: true });
    // ④ 의 〔要確認〕 · 보탠 문장을 고쳐서 지웠지만, ⑤ ⑥ 에는 아직 보탠 문장이 있어요
    expect(reviewMarks(view, { action: "スタンプを1つ押す。" })).toEqual({ needsCheck: false, hasAdded: true });
    const closed = reviewMarks(view, { action: "スタンプを1つ押す。", firstStep: "1週間、数える。", metric: `数${KIKAKUSHO_ADDED_MARK}。` });
    expect(closed).toEqual({ needsCheck: false, hasAdded: true });
    expect(reviewMarks(view, { action: "押す。", firstStep: "数える。", metric: "人数。" })).toEqual({ needsCheck: false, hasAdded: false });
  });

  it("줄바꿈 · 빈칸만 다르면 고치지 않은 것", () => {
    const view = parseKikakushoView(okBody())!;
    expect(isEditChanged(view.fields.summary, undefined)).toBe(false);
    expect(isEditChanged(view.fields.summary, " ことわった人に\nスタンプ。")).toBe(true);
    expect(isEditChanged(view.fields.summary, " ことわった人にスタンプ。 ")).toBe(false);
  });
});
