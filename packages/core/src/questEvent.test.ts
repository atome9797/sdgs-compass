import { describe, expect, it } from "vitest";
import { MESSAGES } from "./messages";
import { daysLeft, eventAssetFiles, eventPhase, PRIZE_TIERS, QUEST_EVENT } from "./questEvent";

const at = (iso: string) => Date.parse(iso);

describe("ひとことクエスト #01 의 기간", () => {
  it("일본 시간 11/29 0:00 부터 12/3 23:59 까지가 접수 중이에요", () => {
    expect(eventPhase(at("2026-11-28T23:59:59+09:00"))).toBe("upcoming");
    expect(eventPhase(at("2026-11-29T00:00:00+09:00"))).toBe("open");
    expect(eventPhase(at("2026-12-03T23:59:59+09:00"))).toBe("open");
    expect(eventPhase(at("2026-12-04T00:00:00+09:00"))).toBe("closed");
  });

  it("마감까지 남은 날은 일본 시간의 날짜로 세요 (마지막 날 = 0)", () => {
    expect(daysLeft(at("2026-11-30T21:00:00+09:00"))).toBe(3);
    // 한국 · 일본 시간 12/3 0:30 은 UTC 로는 12/2 이지만, 일본의 날짜로 세서 0 이에요
    expect(daysLeft(at("2026-12-03T00:30:00+09:00"))).toBe(0);
    expect(daysLeft(at("2026-12-02T23:59:00+09:00"))).toBe(1);
    expect(daysLeft(at("2026-12-04T00:00:00+09:00"))).toBeNull();
    expect(daysLeft(at("2026-11-28T12:00:00+09:00"))).toBeNull();
  });
});

describe("경품", () => {
  it("입상 수가 모집 요강(우수상 3 · 장려상 5 = 8명)과 같고, 문구가 두 언어로 있어요", () => {
    expect(PRIZE_TIERS.reduce((sum, tier) => sum + tier.count, 0)).toBe(QUEST_EVENT.winners);
    for (const tier of PRIZE_TIERS) {
      for (const key of [tier.titleKey, tier.valueKey, ...tier.items.map((item) => item.labelKey)]) {
        expect(MESSAGES[key].ja.length, key).toBeGreaterThan(0);
        expect(MESSAGES[key].ko.length, key).toBeGreaterThan(0);
      }
    }
  });

  it("사진 · 로고 파일 이름은 안전한 이름만 (웹의 public/event/ 에 둬요)", () => {
    for (const file of eventAssetFiles()) expect(file).toMatch(/^[a-z0-9][a-z0-9._-]*\.(png|jpe?g|webp|svg)$/);
  });
});
