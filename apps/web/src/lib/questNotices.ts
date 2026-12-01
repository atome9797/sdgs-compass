// 퀘스트 응모를 마치면 「メッセージ」에 남기는 확인 메시지 — 응모했는지 나중에 다시 확인할 수 있게.
// - 진짜 응모 기록은 운영 서버(DB)에 있어요. 이것은 이 기기 · 이 브라우저(localStorage)에만 남는 영수증이에요
// - 샘플(데모) 데이터가 아니라서 「デモデータをリセット」으로 지워지지 않아요
// - 남기는 것: 응모 시각 · 서버가 받은 한마디(연락처를 가린 뒤) · ③ 한 줄. 이름 · 메일 · 토큰은 남기지 않아요
// 화면은 MessagesScreen(목록) · Shells(하단 탭의 읽지 않음 수) · KikakushoScreen(응모 완료) — React 와의 연결은 useQuestNotices.ts.
import type { Locale } from "@sdgs-compass/core/i18n";

export interface QuestNotice {
  readonly id: string;
  /** packages/core 의 QUEST_EVENT.id */
  readonly questId: string;
  /** 서버에 보낸 시각 (ISO) */
  readonly submittedAt: string;
  readonly hitokoto: string;
  /** ③ ひとことで言うと？ */
  readonly summary: string;
  readonly read: boolean;
}

export const QUEST_NOTICES_KEY = "sdgs-compass:quest-notices:v1";
/** 남기는 최대 건수 (새것부터) */
export const MAX_NOTICES = 20;
const MAX_TEXT = 400;

type ReadStore = Pick<Storage, "getItem">;
type WriteStore = Pick<Storage, "getItem" | "setItem">;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function noticeOf(value: unknown): QuestNotice | null {
  if (!isRecord(value)) return null;
  const { id, questId, submittedAt, hitokoto, summary, read } = value;
  if (typeof id !== "string" || id === "" || typeof questId !== "string" || typeof submittedAt !== "string" || Number.isNaN(Date.parse(submittedAt))) return null;
  if (typeof hitokoto !== "string" || typeof summary !== "string") return null;
  return { id, questId, submittedAt, hitokoto: hitokoto.slice(0, MAX_TEXT), summary: summary.slice(0, MAX_TEXT), read: read === true };
}

/** 저장된 글 → 목록 (새것부터). 모양이 틀린 것은 버려요 */
export function parseNotices(raw: string | null): QuestNotice[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value
      .map(noticeOf)
      .filter((notice): notice is QuestNotice => notice !== null)
      .sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt))
      .slice(0, MAX_NOTICES);
  } catch {
    return [];
  }
}

export function loadNotices(storage: ReadStore | null): QuestNotice[] {
  try {
    return parseNotices(storage?.getItem(QUEST_NOTICES_KEY) ?? null);
  } catch {
    return [];
  }
}

function save(storage: WriteStore | null, notices: readonly QuestNotice[]): void {
  try {
    storage?.setItem(QUEST_NOTICES_KEY, JSON.stringify(notices));
  } catch {
    // 저장소를 쓸 수 없는 브라우저(사생활 보호 모드 등)에서는 남기지 않아요 — 응모 기록은 서버에 있어요
  }
}

/** 새 확인 메시지를 맨 앞에 (읽지 않음). 돌려주는 값 = 남긴 뒤의 목록 */
export function addNotice(storage: WriteStore | null, notice: Omit<QuestNotice, "read">): QuestNotice[] {
  const next = [{ ...notice, hitokoto: notice.hitokoto.slice(0, MAX_TEXT), summary: notice.summary.slice(0, MAX_TEXT), read: false }, ...loadNotices(storage).filter((old) => old.id !== notice.id)].slice(0, MAX_NOTICES);
  save(storage, next);
  return next;
}

export function markNoticeRead(storage: WriteStore | null, id: string): QuestNotice[] {
  const notices = loadNotices(storage);
  if (!notices.some((notice) => notice.id === id && !notice.read)) return notices;
  const next = notices.map((notice) => (notice.id === id ? { ...notice, read: true } : notice));
  save(storage, next);
  return next;
}

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const WEEKDAYS: Readonly<Record<Locale, readonly string[]>> = { ja: ["日", "月", "火", "水", "木", "金", "土"], ko: ["일", "월", "화", "수", "목", "금", "토"] };

/** 응모 시각 → 「12/1（火）11:55」 · 「12/1(화) 11:55」 (일본 시간 — 응모 마감과 같은 기준) */
export function formatSubmittedAt(iso: string, locale: Locale): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "";
  const d = new Date(time + JST_OFFSET_MS);
  const day = WEEKDAYS[locale][d.getUTCDay()];
  const hm = `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
  const md = `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
  return locale === "ja" ? `${md}（${day}）${hm}` : `${md}(${day}) ${hm}`;
}

/** 브라우저의 localStorage (없거나 막혀 있으면 null) */
export function browserLocalStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
