import { describe, expect, it } from "vitest";
import { KikakushoFormatError, normalizeKikakusho, refusedKikakusho } from "./normalize";
import { EXAMPLE_NO_METHOD, EXAMPLE_OK, FIELD_KEYS } from "./rules";

function copy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

describe("normalizeKikakusho", () => {
  it("견본 ①(대상)은 그대로 통과해요", () => {
    const k = normalizeKikakusho(copy(EXAMPLE_OK));
    expect(k.eligibility).toBe("ok");
    expect(k.reason).toBe("");
    expect(k.fields.action).toEqual({ text: "注文のときに「小・中・大」を選べるようにする。", added: "小は少し安くする。" });
    expect(k.questions).toEqual(["どの学食で試したいですか？"]);
    expect(k.warnings).toEqual([]);
  });

  it("견본 ②(방법 없음)는 칸이 비어 있고 이유가 있어요", () => {
    const k = normalizeKikakusho(copy(EXAMPLE_NO_METHOD));
    expect(k.eligibility).toBe("no_method");
    expect(k.reason).not.toBe("");
    for (const key of FIELD_KEYS) expect(k.fields[key]).toEqual({ text: "", added: "" });
  });

  it("대상이 아닌데 칸이 채워져 오면 비워요 (방법을 AI 가 대신 만들지 않게)", () => {
    const raw = { ...copy(EXAMPLE_OK), eligibility: "no_method", reason: "方法がない" };
    const k = normalizeKikakusho(raw);
    for (const key of FIELD_KEYS) expect(k.fields[key]).toEqual({ text: "", added: "" });
    expect(k.warnings).toContain("fields_cleared");
  });

  it("③에 보탠 문장은 지워요", () => {
    const raw = copy(EXAMPLE_OK) as Record<string, unknown>;
    raw.summary = { text: "注文のときに量を選べるようにして、食べ残しを減らす。", added: "ポイントもつける。" };
    const k = normalizeKikakusho(raw);
    expect(k.fields.summary.added).toBe("");
    expect(k.warnings).toContain("summary_added_removed");
  });

  it("〔要確認〕 · 긴 글 · 결과 속 연락처를 알려요", () => {
    const raw = copy(EXAMPLE_OK) as Record<string, Record<string, string> | unknown>;
    raw.metric = { text: "〔要確認〕本の数を数える。", added: "" };
    raw.problem = { text: "あ".repeat(190), added: "い".repeat(190) };
    raw.who = { text: "連絡は taro@example.com へ。", added: "" };
    const k = normalizeKikakusho(raw);
    expect(k.warnings).toEqual(expect.arrayContaining(["needs_check", "too_long", "personal_info_masked"]));
    expect(k.fields.who.text).toBe("連絡は 〔メール〕 へ。");
  });

  it("AI 가 표시를 직접 붙여 와도 한 번만 붙도록 떼어 둬요", () => {
    const raw = copy(EXAMPLE_OK) as Record<string, unknown>;
    raw.action = { text: "注文のときに選べるようにする。", added: "小は少し安くする（AIが足した案）。" };
    expect(normalizeKikakusho(raw).fields.action.added).toBe("小は少し安くする。");
  });

  it("질문은 3개까지, 빈 것은 빼요", () => {
    const raw = { ...copy(EXAMPLE_OK), questions: ["一つ目？", " ", "二つ目？", "三つ目？", "四つ目？"] };
    expect(normalizeKikakusho(raw).questions).toEqual(["一つ目？", "二つ目？", "三つ目？"]);
  });

  it("모양이 틀리면 KikakushoFormatError", () => {
    expect(() => normalizeKikakusho(null)).toThrow(KikakushoFormatError);
    expect(() => normalizeKikakusho({ ...copy(EXAMPLE_OK), eligibility: "maybe" })).toThrow(KikakushoFormatError);
    expect(() => normalizeKikakusho({ ...copy(EXAMPLE_OK), who: "text" })).toThrow(KikakushoFormatError);
    expect(() => normalizeKikakusho({ ...copy(EXAMPLE_OK), questions: "なし" })).toThrow(KikakushoFormatError);
    // 대상이라면서 칸이 모두 비어 있으면 쓸 수 없어요
    expect(() => normalizeKikakusho({ ...copy(EXAMPLE_NO_METHOD), eligibility: "ok" })).toThrow(KikakushoFormatError);
  });

  it("AI 가 답하지 않았을 때는 운영팀이 읽는 표시", () => {
    const k = refusedKikakusho();
    expect(k.eligibility).toBe("needs_review");
    expect(k.warnings).toEqual(["refused"]);
  });
});
