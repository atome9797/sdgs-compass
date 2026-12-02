import { describe, expect, it } from "vitest";
import {
  COMPANY_KIKAKUSHO_API_PATH,
  companyFailureMessage,
  fetchCompanyEntry,
  fetchCompanyList,
  normalizeAccessCode,
  parseCompanyEntry,
  parseCompanyList,
  parseReport,
} from "./companyKikakusho";
import type { FetchLike } from "./kikakusho";

// 코드 · 기획서는 가짜 값이에요
const BASE = "https://api.example";
const CODE = "company-code-0123456789abcdef";
const ID = "0a000000-0000-4000-8000-000000000001";
const FIELDS = {
  who: { text: "学食を使う学生。", added: "" },
  problem: { text: "残してしまう。", added: "" },
  summary: { text: "量を選べるようにして減らす。", added: "" },
  action: { text: "小・中・大を選べるようにする。", added: "小は少し安くする。大は少し高くする。" },
  firstStep: { text: "1週間試す。", added: "" },
  metric: { text: "食べ残しの重さをくらべる。", added: "" },
};

function response(status: number, body: unknown, headers: Record<string, string> = {}): Awaited<ReturnType<FetchLike>> {
  return { ok: status >= 200 && status < 300, status, headers: { get: (name) => headers[name] ?? headers[name.toLowerCase()] ?? null }, json: async () => body };
}

function fake(res: Awaited<ReturnType<FetchLike>> | Error) {
  const calls: { url: string; init?: Parameters<FetchLike>[1] }[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    calls.push({ url, init });
    if (res instanceof Error) throw res;
    return res;
  };
  return { fetchImpl, calls };
}

describe("parseCompanyList", () => {
  it("모양이 맞는 항목만 받고, 개수를 읽어요", () => {
    const list = parseCompanyList({
      items: [
        { id: ID, createdAt: "2026-11-30T01:00:00.000Z", entrant: "ABCDEF", hitokoto: "ひとこと", summary: "要約", research: { status: "done", strength: "strong" } },
        { id: "not-a-uuid", research: { status: "done" } },
        { id: ID, research: { status: "exploded" } },
      ],
      hasMore: true,
      counts: { entries: 3, researched: 1 },
    });
    expect(list).toEqual({
      items: [{ id: ID, createdAt: "2026-11-30T01:00:00.000Z", entrant: "ABCDEF", hitokoto: "ひとこと", summary: "要約", status: "done", strength: "strong" }],
      hasMore: true,
      counts: { entries: 3, researched: 1 },
    });
    expect(parseCompanyList({ items: "x" })).toBeNull();
  });
});

describe("parseCompanyEntry", () => {
  it("6칸 · 보탠 문장(문장마다) · 보고서 · http(s) 출처만", () => {
    const view = parseCompanyEntry({
      id: ID,
      createdAt: "2026-11-30T01:00:00.000Z",
      entrant: "ABCDEF",
      theme: "テーマ",
      hitokoto: "ひとこと",
      fields: FIELDS,
      research: {
        status: "done",
        strength: "medium",
        report: "根拠の強さ：ふつう\n## 要点\n- ある[1]",
        sources: [
          { n: 1, url: "https://www.env.go.jp/a", title: "環境省" },
          { n: 2, url: "javascript:alert(1)", title: "x" },
          { n: 3, url: "https://example.ac.jp/b", title: "" },
        ],
        searches: 5,
        finishedAt: "2026-11-30T02:00:00.000Z",
      },
    });
    expect(view?.fields.action).toEqual({ text: "小・中・大を選べるようにする。", added: ["小は少し安くする。", "大は少し高くする。"] });
    expect(view?.sources).toEqual([
      { n: 1, url: "https://www.env.go.jp/a", title: "環境省", host: "www.env.go.jp" },
      { n: 3, url: "https://example.ac.jp/b", title: "example.ac.jp", host: "example.ac.jp" },
    ]);
    expect(view).toMatchObject({ status: "done", strength: "medium", report: "根拠の強さ：ふつう\n## 要点\n- ある[1]", searches: 5 });
  });

  it("응모자가 직접 고친 칸 (6칸의 키만, 순서는 기획서 순서). 없으면 빈 목록", () => {
    expect(parseCompanyEntry({ id: ID, fields: FIELDS, edited: ["metric", "who", "nope", 3], research: { status: "queued" } })?.edited).toEqual(["who", "metric"]);
    expect(parseCompanyEntry({ id: ID, fields: FIELDS, research: { status: "queued" } })?.edited).toEqual([]);
  });

  it("다 된 것이 아니면 보고서는 null, 모양이 틀리면 null", () => {
    expect(parseCompanyEntry({ id: ID, fields: FIELDS, research: { status: "running", report: "途中" } })?.report).toBeNull();
    expect(parseCompanyEntry({ id: ID, fields: { who: FIELDS.who }, research: { status: "done" } })).toBeNull();
    expect(parseCompanyEntry({ id: ID, fields: FIELDS })).toBeNull();
  });
});

describe("fetchCompanyList · fetchCompanyEntry", () => {
  it("접속 코드를 Authorization 으로, 쪽 나누기를 주소로 보내요", async () => {
    const { fetchImpl, calls } = fake(response(200, { items: [], hasMore: false, counts: { entries: 0, researched: 0 } }));
    const outcome = await fetchCompanyList(`${BASE}/`, ` ${CODE} `, fetchImpl, { offset: 20 });
    expect(outcome).toEqual({ ok: true, value: { items: [], hasMore: false, counts: { entries: 0, researched: 0 } } });
    expect(calls[0].url).toBe(`${BASE}${COMPANY_KIKAKUSHO_API_PATH}?limit=20&offset=20`);
    expect(calls[0].init).toEqual({ method: "GET", headers: { Authorization: `Bearer ${CODE}` } });

    const detail = fake(response(404, { error: { code: "not_found" } }));
    expect(await fetchCompanyEntry(BASE, CODE, ID, detail.fetchImpl)).toEqual({ ok: false, failure: { kind: "not_found" } });
    expect(detail.calls[0].url).toBe(`${BASE}${COMPANY_KIKAKUSHO_API_PATH}/${ID}`);
  });

  it("실패의 종류: 401 → code, 429 → locked(머리말 → 본문), 503 → off, 닿지 않음 → network", async () => {
    expect(await fetchCompanyList(BASE, CODE, fake(response(401, {})).fetchImpl)).toEqual({ ok: false, failure: { kind: "code" } });
    expect(await fetchCompanyList(BASE, CODE, fake(response(429, { error: { retryAfter: 120 } }, { "Retry-After": "300" })).fetchImpl)).toEqual({
      ok: false,
      failure: { kind: "locked", retryAfterSec: 300 },
    });
    expect(await fetchCompanyList(BASE, CODE, fake(response(429, { error: { retryAfter: 120 } })).fetchImpl)).toEqual({ ok: false, failure: { kind: "locked", retryAfterSec: 120 } });
    expect(await fetchCompanyList(BASE, CODE, fake(response(503, {})).fetchImpl)).toEqual({ ok: false, failure: { kind: "off" } });
    expect(await fetchCompanyList(BASE, CODE, fake(new Error("offline")).fetchImpl)).toEqual({ ok: false, failure: { kind: "network" } });
    expect(await fetchCompanyList(BASE, CODE, fake(response(200, { nope: true })).fetchImpl)).toEqual({ ok: false, failure: { kind: "network" } });
  });

  it("코드가 비었거나 빈칸이 있으면 보내지 않아요. 틀린 id 도 보내지 않아요", async () => {
    const { fetchImpl, calls } = fake(response(200, {}));
    expect(await fetchCompanyList(BASE, "  ", fetchImpl)).toEqual({ ok: false, failure: { kind: "code" } });
    expect(await fetchCompanyEntry(BASE, CODE, "../admin", fetchImpl)).toEqual({ ok: false, failure: { kind: "not_found" } });
    expect(calls).toEqual([]);
    expect(normalizeAccessCode(" abc ")).toBe("abc");
    expect(normalizeAccessCode("a b")).toBeNull();
  });

  it("막힌 시간은 분으로 (올림, 1분 이상)", () => {
    expect(companyFailureMessage({ kind: "locked", retryAfterSec: 61 })).toEqual({ key: "company.error.locked", params: { minutes: 2 } });
    expect(companyFailureMessage({ kind: "locked", retryAfterSec: null })).toEqual({ key: "company.error.locked", params: { minutes: 15 } });
    expect(companyFailureMessage({ kind: "network" })).toEqual({ key: "company.error.network" });
  });
});

describe("parseReport", () => {
  it("제목 · 항목 · 문단 · 출처 번호(목록에 있는 것만)로 나누고, 강도 줄은 뺄 수 있어요", () => {
    const report = "根拠の強さ：ふつう\n## 要点\n- 食べ残しは多い[1][2]。\n・**大事**な点[9]\n\n1. 確かめる\n本文です[1]";
    expect(parseReport(report, [1, 2], { dropStrengthLine: true })).toEqual([
      { type: "heading", inlines: [{ type: "text", text: "要点" }] },
      {
        type: "item",
        inlines: [
          { type: "text", text: "食べ残しは多い" },
          { type: "cite", n: 1 },
          { type: "cite", n: 2 },
          { type: "text", text: "。" },
        ],
      },
      { type: "item", inlines: [{ type: "text", text: "大事な点[9]" }] },
      { type: "item", inlines: [{ type: "text", text: "1. 確かめる" }] },
      { type: "para", inlines: [{ type: "text", text: "本文です" }, { type: "cite", n: 1 }] },
    ]);
    expect(parseReport("根拠の強さ：ふつう", [])).toEqual([{ type: "para", inlines: [{ type: "text", text: "根拠の強さ：ふつう" }] }]);
  });

  it("HTML 같은 글도 글 그대로예요 (그릴 때 글자로만 넣어요)", () => {
    expect(parseReport("<img src=x onerror=alert(1)>", [])).toEqual([{ type: "para", inlines: [{ type: "text", text: "<img src=x onerror=alert(1)>" }] }]);
  });
});
