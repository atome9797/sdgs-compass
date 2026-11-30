// 「ひとことクエスト #01」 이벤트: 웹 · 앱 홈의 배너(바다 사진)와 웹의 이벤트 소개 화면(/kikakusho/)이 쓰는 정보.
// 날짜 · 대상 · 경품은 운영팀의 모집 요강(Notion 「ひとことクエスト #01｜募集要項・応募規約」)과 같아요 — 바꾸면 둘 다 고쳐요.
//
// 경품 사진 · 로고는 나중에 넣어요 (지금은 그림 문자로 보여요):
// 1. 사진 파일을 apps/web/public/event/ 에 둬요 (예: coaster.jpg). 정사각형에 가까운 사진이 좋아요
// 2. 아래 PRIZE_TIERS 의 그 경품에 image: "coaster.jpg" 를 적어요 → 웹의 배너 · 소개 화면에 나와요
// 3. 회사 로고는 EVENT_LOGOS 에 한 줄씩 더해요 (비어 있으면 그 칸을 그리지 않아요)
// apps/web 의 시험(questEventAssets.test.ts)이 적어 둔 파일이 모두 있는지 확인해요.
import type { LocalizedText } from "./i18n";
import type { MessageKey } from "./messages";

export const QUEST_EVENT = {
  id: "hitokoto-quest-01",
  /** 접수 시작 (일본 시간) */
  opensAt: "2026-11-29T00:00:00+09:00",
  /** 접수 마감: 이 시각 전까지 (12/3(목) 23:59 까지) */
  closesAt: "2026-12-04T00:00:00+09:00",
  /** 입상 8명 (우수상 3 · 장려상 5) */
  winners: 8,
} as const;

/** upcoming = 아직 · open = 접수 중 · closed = 마감 */
export type EventPhase = "upcoming" | "open" | "closed";

export function eventPhase(nowMs: number): EventPhase {
  if (nowMs < Date.parse(QUEST_EVENT.opensAt)) return "upcoming";
  if (nowMs < Date.parse(QUEST_EVENT.closesAt)) return "open";
  return "closed";
}

/** 배너 · 소개 화면의 배지 */
export const EVENT_BADGE_KEYS: Readonly<Record<EventPhase, MessageKey>> = {
  upcoming: "event.badge.upcoming",
  open: "event.badge.open",
  closed: "event.badge.closed",
};

/** 마감까지 남은 날 (일본 시간의 날짜로 셈: 마지막 날 = 0). 접수 중이 아니면 null */
export function daysLeft(nowMs: number): number | null {
  if (eventPhase(nowMs) !== "open") return null;
  const jstDay = (ms: number) => Math.floor((ms + 9 * 60 * 60 * 1000) / (24 * 60 * 60 * 1000));
  return jstDay(Date.parse(QUEST_EVENT.closesAt) - 1) - jstDay(nowMs);
}

export interface PrizeItem {
  readonly id: string;
  /** 사진이 없을 때 보여 줄 그림 문자 */
  readonly emoji: string;
  readonly labelKey: MessageKey;
  /** apps/web/public/event/ 의 사진 파일 이름 (없으면 null) */
  readonly image: string | null;
}

export interface PrizeTier {
  readonly id: "excellent" | "encouragement";
  readonly count: number;
  readonly titleKey: MessageKey;
  readonly valueKey: MessageKey;
  readonly items: readonly PrizeItem[];
}

export const PRIZE_TIERS: readonly PrizeTier[] = [
  {
    id: "excellent",
    count: 3,
    titleKey: "event.prize.excellent",
    valueKey: "event.prize.excellentValue",
    items: [
      { id: "coaster", emoji: "🌊", labelKey: "event.prize.coaster", image: null },
      { id: "crayon", emoji: "🖍️", labelKey: "event.prize.crayon", image: null },
      { id: "chocolate", emoji: "🍫", labelKey: "event.prize.chocolate1", image: null },
    ],
  },
  {
    id: "encouragement",
    count: 5,
    titleKey: "event.prize.encouragement",
    valueKey: "event.prize.encouragementValue",
    items: [{ id: "chocolate-3", emoji: "🍫", labelKey: "event.prize.chocolate3", image: null }],
  },
];

export interface EventLogo {
  /** apps/web/public/event/ 의 로고 파일 이름 */
  readonly file: string;
  readonly name: LocalizedText;
  /** 누르면 열 회사 사이트 (없으면 null) */
  readonly url: string | null;
}

/** 배너 · 소개 화면의 바탕 사진 (웹: apps/web/public/event/, 앱: apps/mobile/assets/images/event/beach.jpg 를 따로 묶어요) */
export const EVENT_PHOTO = "beach.webp";

/** 소개 화면의 「協力」 칸에 보여 줄 회사 로고. 비어 있으면 그 칸을 그리지 않아요 */
export const EVENT_LOGOS: readonly EventLogo[] = [];

/** 배너 · 소개 화면에 적어 둔 사진 · 로고 파일 이름 모두 (웹의 시험이 파일이 있는지 확인해요) */
export function eventAssetFiles(): string[] {
  return [EVENT_PHOTO, ...PRIZE_TIERS.flatMap((tier) => tier.items.flatMap((item) => (item.image ? [item.image] : []))), ...EVENT_LOGOS.map((logo) => logo.file)];
}
