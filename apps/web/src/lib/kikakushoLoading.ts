// 한마디 → 기획서를 기다리는 동안의 「Now Loading」 화면(components/KikakushoLoading.tsx)의 계산: 진행 막대 · 단계 · TIPS 차례.
// AI 는 기획서를 한 번에 써서 진짜 진행률을 알 수 없어요 → 걸린 시간으로 막대를 채우다 95% 에서 멈추고, 답이 오면 100%.
// 지금까지 한 건에 서버에서 14초쯤(11/30 운영 기록) — 막대는 15초쯤에 마지막 단계(仕上げ)에 닿아요.
import type { MessageKey } from "@sdgs-compass/core/messages";

/** 퀘스트 기록처럼 하나씩 켜지는 단계 (AI 가 실제로 하는 일을 순서대로) */
export const WRITING_STEP_KEYS = [
  "kikakusho.writing.step.read",
  "kikakusho.writing.step.who",
  "kikakusho.writing.step.action",
  "kikakusho.writing.step.metric",
  "kikakusho.writing.step.finish",
] as const satisfies readonly MessageKey[];

/** 각 단계가 켜지는 진행률 (첫 단계는 처음부터) */
export const WRITING_STEP_AT: readonly number[] = [0, 0.15, 0.35, 0.55, 0.75];

/** 게임의 로딩 화면처럼 바뀌는 한 줄 도움말 (응모 규칙 · 기획서 쓰는 법) */
export const WRITING_TIP_KEYS = [
  "kikakusho.writing.tip.fields",
  "kikakusho.addedNote",
  "kikakusho.writing.tip.metric",
  "kikakusho.writing.tip.retry",
  "event.result",
  "event.prizeLine",
] as const satisfies readonly MessageKey[];

/** 막대가 차는 빠르기: 이만큼(ms) 지나면 약 60% */
export const PROGRESS_TAU_MS = 9_000;
/** 답이 오기 전에는 여기서 멈춰요 */
export const PROGRESS_CAP = 0.95;
/** 막대의 칸 수 (레트로 게임처럼 칸칸이 차요) */
export const BAR_CELLS = 20;
/** TIPS 가 바뀌는 간격 */
export const TIP_MS = 6_000;
/** 이만큼 지나면 「いつもより時間がかかっています」 */
export const SLOW_MS = 35_000;
/** 답이 오면 「完了！」를 이만큼 보여 준 뒤 결과로 (움직임 줄이기면 바로) */
export const FINISH_MS = 900;

/** 걸린 시간 → 0~1. finished 면 1 */
export function writingProgress(elapsedMs: number, finished: boolean): number {
  if (finished) return 1;
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
  return PROGRESS_CAP * (1 - Math.exp(-elapsedMs / PROGRESS_TAU_MS));
}

/** 지금 단계 (0부터). 진행률이 줄지 않으면 뒤로 가지 않아요 */
export function writingStep(progress: number): number {
  let step = 0;
  WRITING_STEP_AT.forEach((at, index) => {
    if (progress >= at) step = index;
  });
  return step;
}

/** 칠할 칸 수 (0 ~ BAR_CELLS) */
export function filledCells(progress: number): number {
  if (!Number.isFinite(progress) || progress <= 0) return 0;
  return Math.min(BAR_CELLS, Math.floor(progress * BAR_CELLS + 1e-9));
}

/** 지금 보여 줄 TIPS 의 차례. offset = 처음에 고른 차례(열 때마다 다른 것부터) */
export function tipIndex(elapsedMs: number, offset: number, count: number): number {
  if (count <= 0) return 0;
  const turns = Number.isFinite(elapsedMs) && elapsedMs > 0 ? Math.floor(elapsedMs / TIP_MS) : 0;
  return (((offset + turns) % count) + count) % count;
}
