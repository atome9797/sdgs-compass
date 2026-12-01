"use client";

// 퀘스트 응모 확인 메시지(lib/questNotices.ts)를 React 화면에 이어요. 남기거나 읽으면 메시지 화면 · 하단 탭의 숫자가 바로 바뀌고,
// 다른 탭에서 바뀐 것도(storage 이벤트) 따라가요.
import { useCallback, useSyncExternalStore } from "react";
import { QUEST_NOTICES_KEY, addNotice, browserLocalStorage, markNoticeRead, parseNotices, type QuestNotice } from "./questNotices";

const listeners = new Set<() => void>();
const EMPTY: QuestNotice[] = [];
let cachedRaw: string | null = null;
let cached: QuestNotice[] = EMPTY;

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === QUEST_NOTICES_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** 저장된 글이 같으면 같은 배열을 돌려줘요 (useSyncExternalStore 의 약속) */
function getSnapshot(): QuestNotice[] {
  let raw: string | null = null;
  try {
    raw = browserLocalStorage()?.getItem(QUEST_NOTICES_KEY) ?? null;
  } catch {
    raw = null;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = raw === null ? EMPTY : parseNotices(raw);
  }
  return cached;
}

const getServerSnapshot = (): QuestNotice[] => EMPTY;

export function useQuestNotices(): { notices: QuestNotice[]; unread: number; add: (notice: Omit<QuestNotice, "read">) => void; markRead: (id: string) => void } {
  const notices = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const add = useCallback((notice: Omit<QuestNotice, "read">) => {
    addNotice(browserLocalStorage(), notice);
    emit();
  }, []);
  const markRead = useCallback((id: string) => {
    markNoticeRead(browserLocalStorage(), id);
    emit();
  }, []);
  return { notices, unread: notices.filter((notice) => !notice.read).length, add, markRead };
}
