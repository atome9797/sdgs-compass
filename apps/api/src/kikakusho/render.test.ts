import { describe, expect, it } from "vitest";
import { normalizeKikakusho } from "./normalize";
import { fieldText, renderMarkdown, renderPlainText } from "./render";
import { AI_ADDED_MARK, AI_ADDED_NOTE, AI_NOTE, EXAMPLE_NO_METHOD, EXAMPLE_OK } from "./rules";

const HITOKOTO = "ごはんの量を、注文のときに3段階で選べるようにする";

describe("fieldText", () => {
  it("보탠 문장에는 문장마다 표시를 붙여요", () => {
    expect(fieldText({ text: "注文のときに選ぶ", added: "小は安くする。中はそのまま。" })).toBe("注文のときに選ぶ。小は安くする（AIが足した案）。中はそのまま（AIが足した案）。");
    expect(fieldText({ text: "1週間試す。", added: "" })).toBe("1週間試す。");
    expect(fieldText({ text: "", added: "" })).toBe("");
  });
});

describe("renderPlainText", () => {
  it("DM 에 붙여 넣는 글: 한마디 → 6칸 → 안내 → 마지막 한 줄", () => {
    const text = renderPlainText(HITOKOTO, normalizeKikakusho(JSON.parse(JSON.stringify(EXAMPLE_OK))));
    expect(text).not.toBeNull();
    const lines = text!.split("\n");
    expect(lines[0]).toBe(`【ひとこと】${HITOKOTO}`);
    expect(text).toContain("① だれが困っている？\n学食で昼食をとる学生と、食べ残しを捨てる食堂のスタッフ。");
    expect(text).toContain("④ どうする？\n注文のときに「小・中・大」を選べるようにする。小は少し安くする（AIが足した案）。");
    expect(lines.at(-2)).toBe(AI_ADDED_NOTE);
    expect(lines.at(-1)).toBe(AI_NOTE);
  });

  it("보탠 문장이 없으면 안내 없이 마지막 한 줄만", () => {
    const raw = JSON.parse(JSON.stringify(EXAMPLE_OK));
    raw.action.added = "";
    const text = renderPlainText(HITOKOTO, normalizeKikakusho(raw))!;
    expect(text).not.toContain(AI_ADDED_NOTE);
    expect(text.endsWith(AI_NOTE)).toBe(true);
  });

  it("대상이 아니면 기획서를 만들지 않아요", () => {
    const k = normalizeKikakusho(JSON.parse(JSON.stringify(EXAMPLE_NO_METHOD)));
    expect(renderPlainText("食べ残しをしない", k)).toBeNull();
    expect(renderMarkdown("食べ残しをしない", k)).toBeNull();
  });
});

describe("renderMarkdown", () => {
  it("견본과 같은 표. 칸 안의 | 는 표를 깨지 않게 바꿔요", () => {
    const raw = JSON.parse(JSON.stringify(EXAMPLE_OK));
    raw.firstStep.text = "A|B で1週間試す。";
    const md = renderMarkdown(HITOKOTO, normalizeKikakusho(raw))!;
    expect(md.split("\n").slice(0, 3)).toEqual(["| 欄 | 内容 |", "| --- | --- |", `| ひとこと | ${HITOKOTO} |`]);
    expect(md).toContain("| ⑤ まず試す一歩 | A\\|B で1週間試す。 |");
    expect(md.endsWith(AI_NOTE)).toBe(true);
  });
});

describe("한국어 기획서의 문장 (12/3)", () => {
  it("「.」로 끝나면 「。」를 붙이지 않고, 보탠 문장은 문장마다 표시를 붙여 빈칸으로 이어요. 일본어는 그대로", () => {
    expect(fieldText({ text: "계산할 때 봉투를 거절하면 스탬프를 준다.", added: "" })).toBe("계산할 때 봉투를 거절하면 스탬프를 준다.");
    expect(fieldText({ text: "스탬프를 준다.", added: "10개를 모으면 음료를 준다. 1.5배 포인트도 준다." })).toBe(
      `스탬프를 준다. 10개를 모으면 음료를 준다${AI_ADDED_MARK}. 1.5배 포인트도 준다${AI_ADDED_MARK}.`,
    );
    expect(fieldText({ text: "スタンプをあげる", added: "10個で飲み物。ポイントも。" })).toBe(`スタンプをあげる。10個で飲み物${AI_ADDED_MARK}。ポイントも${AI_ADDED_MARK}。`);
  });
});
