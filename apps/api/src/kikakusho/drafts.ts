// 응모 전에 확인하는 기획서(초안)를 잠깐 들고 있어요. 웹의 「この内容で応募する」를 누르면, 보여 준 그대로를 응모로 남겨요.
// - 프로세스 메모리에만 둬요 (DB 에는 쓰지 않아요). 확인하지 않고 떠난 초안은 남지 않아요
// - 한 사람에 하나: 새로 만들면 앞의 초안은 지워요. 60분이 지나면 못 써요
// - 서버가 다시 켜지면 사라져요 → 웹이 「もう一度企画書にしてください」를 안내해요
// - 초안의 번호는 맞혀 볼 수 없게 128비트 난수예요. 번호를 알아도 같은 Google 계정이 아니면 못 써요
import { randomBytes } from "node:crypto";
import type { QuestEntry } from "../questEntries";

/** 확인하는 동안 기다려 주는 시간 */
export const DRAFT_TTL_MS = 60 * 60 * 1000;
/** 메모리에 들고 있는 초안의 최대 개수 (넘치면 오래된 것부터 지워요) */
export const MAX_DRAFTS = 5000;
/** 초안 번호의 모양 (base64url) */
export const DRAFT_ID_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

/** 누가 보냈는지(이름 · 메일)는 확정할 때 다시 확인한 로그인에서 받아요 */
export type DraftContent = Omit<QuestEntry, "entrant">;

export interface Draft {
  readonly id: string;
  readonly sub: string;
  readonly content: DraftContent;
  readonly expiresAt: number;
}

/** missing = 없거나(지났거나 서버가 다시 켜짐) 다른 사람의 것. 응답에서는 둘을 나누지 않아요 */
export type DraftLookup = { readonly kind: "ok"; readonly draft: Draft } | { readonly kind: "missing" } | { readonly kind: "expired" };

export interface DraftStore {
  /** 초안을 맡아요. 같은 사람의 앞 초안은 지워요 */
  put(sub: string, content: DraftContent): Draft;
  /** 그 사람의 초안을 찾아요 (지우지 않아요: 남기기에 실패하면 다시 누를 수 있게) */
  find(id: string, sub: string): DraftLookup;
  /** 응모로 남긴 뒤에 지워요 */
  remove(id: string): void;
  readonly size: number;
}

export function createDraftStore(now: () => number, options: { ttlMs?: number; max?: number; newId?: () => string } = {}): DraftStore {
  const ttlMs = options.ttlMs ?? DRAFT_TTL_MS;
  const max = options.max ?? MAX_DRAFTS;
  const newId = options.newId ?? (() => randomBytes(16).toString("base64url"));
  // Map 은 넣은 순서를 지켜요 → 맨 앞이 가장 오래된 초안
  const byId = new Map<string, Draft>();
  const bySub = new Map<string, string>();

  const drop = (id: string) => {
    const draft = byId.get(id);
    if (!draft) return;
    byId.delete(id);
    if (bySub.get(draft.sub) === id) bySub.delete(draft.sub);
  };

  const prune = (at: number) => {
    for (const [id, draft] of byId) {
      if (draft.expiresAt <= at) drop(id);
    }
  };

  return {
    put(sub, content) {
      const at = now();
      prune(at);
      const previous = bySub.get(sub);
      if (previous !== undefined) drop(previous);
      while (byId.size >= max) {
        const oldest = byId.keys().next().value;
        if (oldest === undefined) break;
        drop(oldest);
      }
      const draft: Draft = { id: newId(), sub, content, expiresAt: at + ttlMs };
      byId.set(draft.id, draft);
      bySub.set(sub, draft.id);
      return draft;
    },
    find(id, sub) {
      const draft = byId.get(id);
      if (!draft || draft.sub !== sub) return { kind: "missing" };
      if (draft.expiresAt <= now()) {
        drop(id);
        return { kind: "expired" };
      }
      return { kind: "ok", draft };
    },
    remove(id) {
      drop(id);
    },
    get size() {
      return byId.size;
    },
  };
}
