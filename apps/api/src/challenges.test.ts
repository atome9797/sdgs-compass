import { describe, expect, it } from "vitest";
import { type ChallengeRow, DataShapeError, PUBLIC_CHALLENGE_STATUSES, indexTranslations, rowToChallenge } from "./challenges";

// 가상의 값이에요 (실제 기업·과제가 아니에요)
const ROW: ChallengeRow = {
  id: "e0000000-0000-0000-0000-000000000001",
  company_id: "e0000000-0000-0000-0000-0000000000d1",
  title: "テスト課題：包装のプラスチックを減らす",
  summary: "学生の目線でアイデアを募集します",
  background: "背景の説明",
  mission: null,
  source_lang: "ja",
  status: "open",
  participation: "both",
  impact_points: 120,
  cover_hue: 200,
  skill_name: null,
  opens_on: "2026-11-01",
  closes_on: "2026-12-20",
  sdg_ids: [14, 12],
  skills: ["design", "research"],
  deliverables: ["企画書 PDF", "動画 URL（任意）"],
  rewards: ["prize", "internship"],
  prize_yen: 100000,
  applicants: 3,
};

describe("rowToChallenge", () => {
  it("DB 의 한 줄을 앱의 Challenge 모양으로 바꿔요", () => {
    expect(rowToChallenge(ROW)).toEqual({
      id: ROW.id,
      companyId: ROW.company_id,
      title: ROW.title,
      summary: ROW.summary,
      background: "背景の説明",
      mission: "",
      deliverables: ["企画書 PDF", "動画 URL（任意）"],
      sdgIds: [14, 12],
      skills: ["design", "research"],
      prizeYen: 100000,
      rewards: ["prize", "internship"],
      participation: "both",
      impactPoints: 120,
      opensOn: "2026-11-01",
      closesOn: "2026-12-20",
      status: "open",
      applicants: 3,
      hue: 200,
    });
  });

  it("반대 언어의 번역이 있으면 두 언어 한 쌍으로, 없으면 쓴 글 그대로", () => {
    const index = indexTranslations([
      { entity_id: ROW.id, field: "title", locale: "ko", body: "시험 과제: 포장의 플라스틱 줄이기" },
      { entity_id: ROW.id, field: "summary", locale: "ko", body: "   " },
      { entity_id: "e0000000-0000-0000-0000-000000000099", field: "title", locale: "ko", body: "다른 과제의 번역" },
    ]);
    const challenge = rowToChallenge(ROW, index);
    expect(challenge.title).toEqual({ ja: ROW.title, ko: "시험 과제: 포장의 플라스틱 줄이기" });
    expect(challenge.summary).toBe(ROW.summary);
    expect(challenge.background).toBe("背景の説明");
  });

  it("한국어로 쓴 글이면 일본어 번역이 ja 자리에 와요", () => {
    const row = { ...ROW, source_lang: "ko", title: "한국어로 쓴 제목" };
    const index = indexTranslations([{ entity_id: ROW.id, field: "title", locale: "ja", body: "日本語の訳" }]);
    expect(rowToChallenge(row, index).title).toEqual({ ja: "日本語の訳", ko: "한국어로 쓴 제목" });
  });

  it("스킬 이름이 있을 때만 skillName 을 넣어요", () => {
    expect(rowToChallenge(ROW)).not.toHaveProperty("skillName");
    expect(rowToChallenge({ ...ROW, skill_name: "  " })).not.toHaveProperty("skillName");
    expect(rowToChallenge({ ...ROW, skill_name: "包装デザイン" }).skillName).toBe("包装デザイン");
  });

  it("앱이 모르는 스킬 코드와 범위 밖의 SDG 번호는 빼요", () => {
    const challenge = rowToChallenge({ ...ROW, skills: ["design", "robotics"], sdg_ids: [14, 18, 0] });
    expect(challenge.skills).toEqual(["design"]);
    expect(challenge.sdgIds).toEqual([14]);
  });

  it("공개 상태가 아니거나 약속과 다른 값이면 던져요 (목록에 섞여 나가지 않게)", () => {
    for (const bad of [{ status: "draft" }, { status: "pending_review" }, { status: "blinded" }, { participation: "solo" }, { rewards: ["cash"] }, { source_lang: "en" }]) {
      expect(() => rowToChallenge({ ...ROW, ...bad }), JSON.stringify(bad)).toThrow(DataShapeError);
    }
  });

  it("받은 배열을 그대로 돌려주지 않아요 (복사해요)", () => {
    const challenge = rowToChallenge(ROW);
    expect(challenge.deliverables).not.toBe(ROW.deliverables);
  });
});

describe("PUBLIC_CHALLENGE_STATUSES", () => {
  it("공개 목록에는 모집 중 → 심사 중 → 종료만, 이 순서로", () => {
    expect(PUBLIC_CHALLENGE_STATUSES).toEqual(["open", "judging", "closed"]);
  });
});
