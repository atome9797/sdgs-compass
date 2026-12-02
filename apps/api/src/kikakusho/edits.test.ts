import { describe, expect, it } from "vitest";
import { KikakushoEditError, MAX_EDIT_LENGTH, applyEdits, editedKeysOf, parseEdits } from "./edits";
import { type Kikakusho, normalizeKikakusho } from "./normalize";
import { fieldText, renderPlainText } from "./render";
import { AI_ADDED_MARK, AI_ADDED_NOTE, EXAMPLE_OK, FIELD_KEYS, NEEDS_CHECK_MARK, SELF_EDITED_NOTE } from "./rules";

// 견본(학식의 음식물 쓰레기) 기획서로 시험해요
function sample(): Kikakusho {
  return normalizeKikakusho(JSON.parse(JSON.stringify(EXAMPLE_OK)));
}

describe("parseEdits (확정 요청의 fields)", () => {
  it("없으면 고친 칸 없음. 줄바꿈 · 빈칸은 하나로 접어요", () => {
    expect(parseEdits(undefined)).toEqual({});
    expect(parseEdits(null)).toEqual({});
    expect(parseEdits({})).toEqual({});
    expect(parseEdits({ who: "  学食の\n\n利用者  ", metric: "重さ" })).toEqual({ who: "学食の 利用者", metric: "重さ" });
  });

  it(`6칸의 키 · 글만, 비지 않고 ${MAX_EDIT_LENGTH}자까지 (틀리면 KikakushoEditError)`, () => {
    expect(parseEdits({ action: "あ".repeat(MAX_EDIT_LENGTH) }).action).toHaveLength(MAX_EDIT_LENGTH);
    // 접은 뒤에 세요
    expect(parseEdits({ action: `${"あ".repeat(MAX_EDIT_LENGTH)}\n\n\n` }).action).toHaveLength(MAX_EDIT_LENGTH);
    for (const bad of [
      "who",
      ["who"],
      { name: "x" },
      { who: 3 },
      { who: null },
      { who: "  \n " },
      { who: "あ".repeat(MAX_EDIT_LENGTH + 1) },
    ]) {
      expect(() => parseEdits(bad)).toThrow(KikakushoEditError);
    }
    expect(() => parseEdits(JSON.parse('{"__proto__": "x"}'))).toThrow(KikakushoEditError);
  });

  it("응모자가 보낸 키는 오류 문구에 넣지 않아요", () => {
    try {
      parseEdits({ "<script>": "x" });
      expect.unreachable();
    } catch (error) {
      expect((error as Error).message).not.toContain("<script>");
    }
  });
});

describe("applyEdits", () => {
  it("고친 칸은 응모자의 글(added 없음)이 되고, 고치기 전의 AI 의 칸은 original 에 남아요", () => {
    const before = sample();
    const { kikakusho, edited } = applyEdits(before, { action: "注文のときに量を選べるようにする。小は30円引き。", who: "学食を使う高校生。" });
    expect(edited).toEqual(["who", "action"]);
    expect(kikakusho.fields.action).toEqual({ text: "注文のときに量を選べるようにする。小は30円引き。", added: "" });
    expect(kikakusho.fields.who).toEqual({ text: "学食を使う高校生。", added: "" });
    expect(kikakusho.fields.problem).toEqual(before.fields.problem);
    expect(kikakusho).toMatchObject({ edited: ["who", "action"], original: { who: before.fields.who, action: before.fields.action } });
    // 원래 기획서는 바꾸지 않아요
    expect(before).not.toHaveProperty("edited");
    expect(before.fields.action.added).toBe("小は少し安くする。");
  });

  it("AI 의 글(표시 포함)과 같으면 고치지 않은 것 → 칸 · 표시가 그대로", () => {
    const before = sample();
    const same = fieldText(before.fields.action);
    expect(same).toContain(AI_ADDED_MARK);
    const { kikakusho, edited } = applyEdits(before, { action: same });
    expect(edited).toEqual([]);
    expect(kikakusho).toBe(before);
  });

  it("남겨 둔 「（AIが足した案）」 표시는 글 그대로 → 복사용 글에도 표시와 안내가 남아요. 마지막 한 줄은 「本人が直したもの」", () => {
    const { kikakusho } = applyEdits(sample(), { action: `注文のときに量を選べる。小は少し安くする${AI_ADDED_MARK}。`, firstStep: "1週間、定食1種類で試す。" });
    const fields = { ...kikakusho.fields };
    // 다른 칸에는 보탠 문장이 없게 해서, 글 안의 표시만으로 안내가 붙는지 봐요
    for (const key of FIELD_KEYS) if (key !== "action") fields[key] = { text: fields[key].text, added: "" };
    const text = renderPlainText("ひとこと", { ...kikakusho, fields }, SELF_EDITED_NOTE) ?? "";
    expect(text).toContain(`小は少し安くする${AI_ADDED_MARK}。`);
    expect(text).toContain(AI_ADDED_NOTE);
    expect(text.endsWith(SELF_EDITED_NOTE)).toBe(true);
  });

  it("경고는 고친 글로 다시 봐요: 〔要確認〕 · 너무 긺 · 연락처를 가림. AI 의 답에 대한 경고는 그대로", () => {
    const before = { ...sample(), warnings: ["needs_check", "summary_added_removed"] as Kikakusho["warnings"] };
    const fixed = applyEdits(before, { metric: "1週間の食べ残しの重さ。" });
    expect(fixed.kikakusho.warnings).toEqual(["summary_added_removed"]);

    const marked = applyEdits(sample(), { metric: `重さ${NEEDS_CHECK_MARK}。` });
    expect(marked.kikakusho.warnings).toContain("needs_check");

    const long = applyEdits(sample(), { problem: "あ".repeat(500) });
    expect(long.kikakusho.warnings).toContain("too_long");

    const contact = applyEdits(sample(), { who: "連絡は test@example.com か 090-1234-5678 まで。" });
    expect(contact.kikakusho.fields.who.text).toBe("連絡は 〔メール〕 か 〔電話番号〕 まで。");
    expect(contact.kikakusho.warnings).toContain("personal_info_masked");
  });

  it("DB 의 kikakusho 에서 고친 칸 (6칸의 키만, 기획서 순서). 모양이 틀리면 빈 목록", () => {
    expect(editedKeysOf(applyEdits(sample(), { metric: "重さ", who: "学生" }).kikakusho)).toEqual(["who", "metric"]);
    expect(editedKeysOf({ edited: ["metric", "nope", 3, "who", "who"] })).toEqual(["who", "metric"]);
    for (const raw of [null, "x", {}, { edited: "who" }, sample()]) expect(editedKeysOf(raw)).toEqual([]);
  });
});
