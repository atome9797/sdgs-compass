// 한국어 기획서 → 심사용 일본어 번역 (2026-12-03). AI 는 가짜예요
import { describe, expect, it } from "vitest";
import { type KikakushoModel, KikakushoModelError, type ModelResult } from "./generate";
import { normalizeKikakusho } from "./normalize";
import { EXAMPLE_OK, KIKAKUSHO_SYSTEM_PROMPT, KOREAN_OUTPUT_RULES, NEEDS_CHECK_MARK, kikakushoSystemPrompt, outputLangOf } from "./rules";
import { TRANSLATE_SYSTEM_PROMPT, TRANSLATION_SCHEMA, translateKikakusho, withTranslation, withoutTranslation } from "./translate";

const USAGE = { inputTokens: 900, outputTokens: 300, cacheReadTokens: 0, cacheWriteTokens: 0 };
const KO = normalizeKikakusho({
  eligibility: "ok",
  reason: "",
  who: { text: "학식을 먹는 학생.", added: "" },
  problem: { text: "밥이 남는다.", added: "" },
  summary: { text: "양을 고르게 해서 남는 밥을 줄인다.", added: "" },
  action: { text: "주문할 때 양을 고른다.", added: "작은 양은 조금 싸게 한다." },
  firstStep: { text: "1주일 동안 한 메뉴로 시험한다.", added: "" },
  metric: { text: "", added: "" },
  questions: ["어느 학식에서 시험하고 싶나요?"],
});

function fake(output: unknown, stopReason = "end_turn") {
  const prompts: Parameters<KikakushoModel["generate"]>[0][] = [];
  const model: KikakushoModel = {
    async generate(prompt): Promise<ModelResult> {
      prompts.push(prompt);
      return { output, stopReason, model: "claude-test", usage: USAGE };
    },
  };
  return { model, prompts };
}

const JA = {
  hitokoto: "ごはんの量を選べるようにする",
  reason: "",
  who: { text: "学食で食べる学生。", added: "" },
  problem: { text: "ごはんが残る。", added: "" },
  summary: { text: "量を選べるようにして、食べ残しを減らす。", added: "" },
  action: { text: "注文のときに量を選ぶ。", added: "小は少し安くする。" },
  firstStep: { text: "1週間、1つのメニューで試す。", added: "" },
  metric: { text: "AIが勝手に埋めた文", added: "これも" },
  questions: ["どの学食で試したいですか？", "余分な質問"],
};

describe("言語 (rules)", () => {
  it("lang 은 ko 만 한국어, 그 밖은 일본어. 한국어는 규칙 끝에 「書く言語（韓国語）」를 붙여요", () => {
    expect(outputLangOf("ko")).toBe("ko");
    for (const value of ["ja", "fr", undefined, null, 1]) expect(outputLangOf(value)).toBe("ja");
    expect(kikakushoSystemPrompt("ja")).toBe(KIKAKUSHO_SYSTEM_PROMPT);
    expect(kikakushoSystemPrompt("ko").startsWith(KIKAKUSHO_SYSTEM_PROMPT)).toBe(true);
    expect(kikakushoSystemPrompt("ko").endsWith(KOREAN_OUTPUT_RULES)).toBe(true);
    expect(KOREAN_OUTPUT_RULES).toContain(NEEDS_CHECK_MARK);
  });

  it("말만으로는 needs_review · off_theme 로 보내지 않는다는 규칙이 있어요", () => {
    expect(KIKAKUSHO_SYSTEM_PROMPT).toContain("言語だけを理由に needs_review や off_theme にしないでください");
  });
});

describe("translateKikakusho", () => {
  it("번역 규칙 · 번역의 모양으로 한 번 부르고, 한마디 · 6칸 · 질문을 JSON 으로 보내요", async () => {
    const { model, prompts } = fake(JSON.parse(JSON.stringify(JA)));
    const result = await translateKikakusho("밥 양을 고르게 한다", KO, model);
    expect(prompts).toHaveLength(1);
    expect(prompts[0].system).toBe(TRANSLATE_SYSTEM_PROMPT);
    expect(prompts[0].schema).toBe(TRANSLATION_SCHEMA);
    expect(JSON.parse(prompts[0].user)).toMatchObject({ hitokoto: "밥 양을 고르게 한다", action: { text: "주문할 때 양을 고른다.", added: "작은 양은 조금 싸게 한다." } });
    expect(result.hitokoto).toBe(JA.hitokoto);
    expect(result.fields.action).toEqual(JA.action);
    // 원문이 빈 칸은 번역도 빈 칸 (AI 가 채워 와도), 질문은 원문의 수만큼
    expect(result.fields.metric).toEqual({ text: "", added: "" });
    expect(result.questions).toEqual(["どの学食で試したいですか？"]);
  });

  it("답하지 않았거나 모양이 틀리면 KikakushoModelError", async () => {
    await expect(translateKikakusho("x", KO, fake(null, "refusal").model)).rejects.toBeInstanceOf(KikakushoModelError);
    await expect(translateKikakusho("x", KO, fake({ ...JA, who: "文" }).model)).rejects.toBeInstanceOf(KikakushoModelError);
    await expect(translateKikakusho("x", KO, fake({ ...JA, questions: "?" }).model)).rejects.toBeInstanceOf(KikakushoModelError);
  });

  it("남길 기획서: 본문은 일본어, 원문은 source. 번역하지 못하면 한국어 그대로 + translationFailed", async () => {
    const translation = await translateKikakusho("밥 양을 고르게 한다", KO, fake(JSON.parse(JSON.stringify(JA))).model);
    const recorded = withTranslation("밥 양을 고르게 한다", KO, translation);
    expect(recorded.eligibility).toBe("ok");
    expect(recorded.fields.who.text).toBe(JA.who.text);
    expect(recorded.lang).toBe("ko");
    expect(recorded.hitokotoJa).toBe(JA.hitokoto);
    expect(recorded.source?.fields.who.text).toBe("학식을 먹는 학생.");
    expect(recorded.warnings).toEqual(KO.warnings);

    const failed = withoutTranslation(KO);
    expect(failed.fields).toEqual(KO.fields);
    expect(failed).toMatchObject({ lang: "ko", translationFailed: true });
  });

  it("일본어 견본은 번역 규칙의 대상이 아니에요 (rules 의 견본과 섞이지 않게)", () => {
    expect(TRANSLATE_SYSTEM_PROMPT).not.toContain(JSON.stringify(EXAMPLE_OK));
  });
});
