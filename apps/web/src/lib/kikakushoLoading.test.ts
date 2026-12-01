// 기획서를 기다리는 동안의 「Now Loading」 계산: 막대는 95% 에서 멈추고 답이 오면 100%, 단계는 뒤로 가지 않고, TIPS 는 돌아가며 바뀌어요.
import { translate } from "@sdgs-compass/core/messages";
import { describe, expect, it } from "vitest";
import {
  BAR_CELLS,
  PROGRESS_CAP,
  SLOW_MS,
  TIP_MS,
  WRITING_STEP_AT,
  WRITING_STEP_KEYS,
  WRITING_TIP_KEYS,
  filledCells,
  tipIndex,
  writingProgress,
  writingStep,
} from "./kikakushoLoading";

describe("writingProgress", () => {
  it("0 에서 시작해 늘기만 하고, 답이 오기 전에는 95% 를 넘지 않아요", () => {
    expect(writingProgress(0, false)).toBe(0);
    expect(writingProgress(-5, false)).toBe(0);
    expect(writingProgress(Number.NaN, false)).toBe(0);
    let last = 0;
    for (let ms = 250; ms <= 120_000; ms += 250) {
      const progress = writingProgress(ms, false);
      expect(progress).toBeGreaterThan(last);
      expect(progress).toBeLessThan(PROGRESS_CAP);
      last = progress;
    }
  });

  it("답이 오면 100%", () => {
    expect(writingProgress(0, true)).toBe(1);
    expect(writingProgress(14_000, true)).toBe(1);
  });

  it("지금까지의 한 건(서버 14초쯤)이면 막대가 절반을 넘고 마지막 단계 가까이", () => {
    const progress = writingProgress(15_000, false);
    expect(progress).toBeGreaterThan(0.7);
    expect(writingStep(progress)).toBe(WRITING_STEP_KEYS.length - 1);
  });
});

describe("writingStep", () => {
  it("단계 수와 켜지는 진행률의 수가 같고, 처음부터 첫 단계", () => {
    expect(WRITING_STEP_AT).toHaveLength(WRITING_STEP_KEYS.length);
    expect(WRITING_STEP_AT[0]).toBe(0);
    expect(writingStep(0)).toBe(0);
  });

  it("시간이 지나면 한 단계씩 앞으로만 가요 (2초면 둘째 단계, 30초면 마지막)", () => {
    let last = 0;
    for (let ms = 0; ms <= 60_000; ms += 100) {
      const step = writingStep(writingProgress(ms, false));
      expect(step === last || step === last + 1).toBe(true);
      last = step;
    }
    expect(writingStep(writingProgress(2_000, false))).toBe(1);
    expect(writingStep(writingProgress(30_000, false))).toBe(WRITING_STEP_KEYS.length - 1);
  });
});

describe("filledCells", () => {
  it("0 칸 ~ 모든 칸 (반이면 반)", () => {
    expect(filledCells(0)).toBe(0);
    expect(filledCells(-1)).toBe(0);
    expect(filledCells(0.5)).toBe(BAR_CELLS / 2);
    expect(filledCells(PROGRESS_CAP)).toBe(BAR_CELLS - 1);
    expect(filledCells(1)).toBe(BAR_CELLS);
    expect(filledCells(1.5)).toBe(BAR_CELLS);
  });
});

describe("tipIndex", () => {
  it(`${TIP_MS / 1000}초마다 다음 TIPS, 끝에서 처음으로`, () => {
    const count = WRITING_TIP_KEYS.length;
    expect(tipIndex(0, 2, count)).toBe(2);
    expect(tipIndex(TIP_MS - 1, 2, count)).toBe(2);
    expect(tipIndex(TIP_MS, 2, count)).toBe(3);
    expect(tipIndex(TIP_MS * (count - 2), 2, count)).toBe(0);
    expect(tipIndex(Number.NaN, 1, count)).toBe(1);
    expect(tipIndex(1_000, 0, 0)).toBe(0);
  });
});

describe("문구", () => {
  it("단계 · TIPS 는 두 언어 모두 있고, 서로 겹치지 않아요", () => {
    for (const key of [...WRITING_STEP_KEYS, ...WRITING_TIP_KEYS]) {
      expect(translate(key, "ja"), key).not.toBe("");
      expect(translate(key, "ko"), key).not.toBe("");
    }
    expect(new Set(WRITING_TIP_KEYS).size).toBe(WRITING_TIP_KEYS.length);
    expect(new Set(WRITING_STEP_KEYS.map((key) => translate(key, "ja"))).size).toBe(WRITING_STEP_KEYS.length);
  });

  it("「느려요」 안내는 서버의 시간 제한(90초)보다 훨씬 전에 나와요", () => {
    expect(SLOW_MS).toBeLessThan(60_000);
  });
});
