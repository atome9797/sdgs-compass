import { describe, expect, it } from "vitest";
import { type KikakushoModel, KikakushoInputError, KikakushoModelError, type ModelResult, checkKikakushoRequest, generateKikakusho } from "./generate";
import { AI_NOTE, EXAMPLE_NO_METHOD, EXAMPLE_OK, KIKAKUSHO_SYSTEM_PROMPT, RULES_VERSION } from "./rules";

const USAGE = { inputTokens: 2000, outputTokens: 500, cacheReadTokens: 1800, cacheWriteTokens: 0 };
const THEME = "学食の食べ残しを減らすには？";

/** 가짜 AI: 받은 글을 기억하고, 정해 둔 답을 돌려줘요 */
function fakeModel(answer: Partial<ModelResult>) {
  const prompts: { system: string; user: string }[] = [];
  const model: KikakushoModel = {
    async generate(prompt) {
      prompts.push({ ...prompt });
      return { output: null, stopReason: "end_turn", model: "claude-test", usage: USAGE, ...answer };
    },
  };
  return { model, prompts };
}

describe("generateKikakusho", () => {
  it("규칙(system)과 테마 + 한마디(user)를 보내고, 대상이면 기획서 글을 만들어요", async () => {
    const { model, prompts } = fakeModel({ output: JSON.parse(JSON.stringify(EXAMPLE_OK)) });
    const result = await generateKikakusho({ hitokoto: "  ごはんの量を、注文のときに\n3段階で選べるようにする ", theme: THEME }, model);
    expect(prompts).toEqual([{ system: KIKAKUSHO_SYSTEM_PROMPT, user: `【テーマ】${THEME}\n【ひとこと】ごはんの量を、注文のときに 3段階で選べるようにする` }]);
    expect(result.kikakusho.eligibility).toBe("ok");
    expect(result.plainText?.endsWith(AI_NOTE)).toBe(true);
    expect(result.markdown).toContain("| ③ ひとことで言うと？ |");
    expect(result).toMatchObject({ model: "claude-test", rulesVersion: RULES_VERSION, usage: USAGE, maskedInInput: [] });
  });

  it("한마디 속 연락처는 AI 에 보내기 전에 가려요", async () => {
    const { model, prompts } = fakeModel({ output: JSON.parse(JSON.stringify(EXAMPLE_OK)) });
    const result = await generateKikakusho({ hitokoto: "給水機を置く。@test_handle_0003 までDMを", theme: THEME }, model);
    expect(prompts[0].user).not.toContain("test_handle_0003");
    expect(result.hitokoto).toBe("給水機を置く。〔アカウント〕 までDMを");
    expect(result.maskedInInput).toEqual(["account"]);
  });

  it("대상이 아니면 기획서 글은 null 이고 이유 · 질문이 와요", async () => {
    const { model } = fakeModel({ output: JSON.parse(JSON.stringify(EXAMPLE_NO_METHOD)) });
    const result = await generateKikakusho({ hitokoto: "食べ残しをしない", theme: THEME }, model);
    expect(result.kikakusho.eligibility).toBe("no_method");
    expect(result.plainText).toBeNull();
    expect(result.markdown).toBeNull();
    expect(result.kikakusho.questions).toHaveLength(1);
  });

  it("AI 가 거절하면 운영팀이 읽는 표시로 돌려줘요", async () => {
    const { model } = fakeModel({ output: null, stopReason: "refusal" });
    const result = await generateKikakusho({ hitokoto: "給水機を置く", theme: THEME }, model);
    expect(result.kikakusho).toMatchObject({ eligibility: "needs_review", warnings: ["refused"] });
    expect(result.plainText).toBeNull();
  });

  it("끝까지 쓰지 못했거나 모양이 틀리면 KikakushoModelError", async () => {
    await expect(generateKikakusho({ hitokoto: "給水機を置く", theme: THEME }, fakeModel({ output: null, stopReason: "max_tokens" }).model)).rejects.toThrow(KikakushoModelError);
    await expect(generateKikakusho({ hitokoto: "給水機を置く", theme: THEME }, fakeModel({ output: null }).model)).rejects.toThrow(KikakushoModelError);
    await expect(generateKikakusho({ hitokoto: "給水機を置く", theme: THEME }, fakeModel({ output: { eligibility: "ok" } }).model)).rejects.toThrow(KikakushoModelError);
  });
});

describe("checkKikakushoRequest", () => {
  it("빈 글 · 너무 긴 글 · 문자열이 아닌 값은 받지 않아요", () => {
    expect(() => checkKikakushoRequest({ hitokoto: " ", theme: THEME })).toThrow(KikakushoInputError);
    expect(() => checkKikakushoRequest({ hitokoto: "あ".repeat(3001), theme: THEME })).toThrow(KikakushoInputError);
    expect(() => checkKikakushoRequest({ hitokoto: "ok", theme: "テ".repeat(101) })).toThrow(KikakushoInputError);
    expect(() => checkKikakushoRequest({ hitokoto: 1, theme: THEME })).toThrow(KikakushoInputError);
    expect(() => checkKikakushoRequest({ hitokoto: "ok" })).toThrow(KikakushoInputError);
    // 2026-12-02: 3000자까지 (줄바꿈 · 빈칸은 접은 뒤에 세요)
    expect(checkKikakushoRequest({ hitokoto: "あ".repeat(3000), theme: THEME }).hitokoto).toHaveLength(3000);
    expect(checkKikakushoRequest({ hitokoto: `${"あ".repeat(2999)}\n\n\n `, theme: THEME }).hitokoto).toHaveLength(2999);
  });
});
