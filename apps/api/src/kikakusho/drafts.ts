// 응모 전에 확인하는 기획서(초안)를 잠깐 들고 있어요. 웹의 「この内容で応募する」를 누르면, 보여 준 그대로(+ 본인이 고친 칸)를 응모로 남겨요.
// - 운영 서버는 DB(quest.drafts)에 둬요 (2026-12-02 부터). 무료 서버는 15분 동안 요청이 없으면 잠들고, 그때 메모리의 초안이 지워져서
//   확인 화면에서 다른 앱에 다녀온 사람의 응모가 「作り直して」로 끝났어요. DB 에 두면 잠들어도 · 배포해도 남아요
// - 메모리 판(createDraftStore)은 시험과 DB 가 없을 때 써요
// - 한 사람에 하나: 새로 만들면 앞의 초안은 지워요. 60분이 지나면 못 써요. 응모하면 지워요. 지난 초안은 다음에 맡길 · 지울 때 치워요
// - 초안의 번호는 맞혀 볼 수 없게 128비트 난수예요. 번호를 알아도 같은 Google 계정이 아니면 못 써요
// - 이름 · 메일은 초안에 두지 않아요 (확정할 때 다시 확인한 로그인에서 받아요). DB 에는 Google 의 sub 와 기획서만
import { randomBytes } from "node:crypto";
import type { ConnectionPool, QuestEntry } from "../questEntries";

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

/** missing = 없거나(지났거나 지워짐) 다른 사람의 것. 응답에서는 둘을 나누지 않아요 */
export type DraftLookup = { readonly kind: "ok"; readonly draft: Draft } | { readonly kind: "missing" } | { readonly kind: "expired" };

export interface DraftStore {
  /** 초안을 맡아요. 같은 사람의 앞 초안은 지워요. 맡기지 못하면 던져요 */
  put(sub: string, content: DraftContent): Promise<Draft>;
  /** 그 사람의 초안을 찾아요 (지우지 않아요: 남기기에 실패하면 다시 누를 수 있게). 읽지 못하면 던져요 */
  find(id: string, sub: string): Promise<DraftLookup>;
  /** 응모로 남긴 뒤에 지워요 */
  remove(id: string): Promise<void>;
}

function newDraftId(): string {
  return randomBytes(16).toString("base64url");
}

/** 메모리 판 (시험 · DB 가 없을 때). 서버가 다시 켜지면 사라져요 */
export function createDraftStore(
  now: () => number,
  options: { ttlMs?: number; max?: number; newId?: () => string } = {},
): DraftStore & { readonly size: number } {
  const ttlMs = options.ttlMs ?? DRAFT_TTL_MS;
  const max = options.max ?? MAX_DRAFTS;
  const newId = options.newId ?? newDraftId;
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
    async put(sub, content) {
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
    async find(id, sub) {
      const draft = byId.get(id);
      if (!draft || draft.sub !== sub) return { kind: "missing" };
      if (draft.expiresAt <= now()) {
        drop(id);
        return { kind: "expired" };
      }
      return { kind: "ok", draft };
    },
    async remove(id) {
      drop(id);
    },
    get size() {
      return byId.size;
    },
  };
}

/** pg 의 Pool 과 같은 모양 (읽기는 pool.query, 쓰기는 연결 하나를 빌려 READ WRITE 트랜잭션) */
export interface DraftPool extends ConnectionPool {
  query(text: string, values?: unknown[]): Promise<{ rows: unknown[] }>;
}

// 맡길 때: 지난 초안 · 이 사람의 앞 초안을 지우고 새로 넣어요 (한 트랜잭션)
const PRUNE_FOR_PUT = "DELETE FROM quest.drafts WHERE expires_at <= $1 OR owner_sub = $2";
const INSERT_DRAFT = "INSERT INTO quest.drafts (id, owner_sub, content, expires_at) VALUES ($1, $2, $3::jsonb, $4)";
const SELECT_DRAFT = "SELECT owner_sub, content, expires_at FROM quest.drafts WHERE id = $1";
// 지울 때: 이 초안과 지난 초안들
const DELETE_DRAFT = "DELETE FROM quest.drafts WHERE id = $1 OR expires_at <= $2";

/** 서버의 DB 세션은 읽기 전용이라, 쓸 때만 BEGIN READ WRITE 로 열어요 (questEntries 와 같은 방법) */
async function write(pool: ConnectionPool, statements: readonly (readonly [string, unknown[]])[]): Promise<void> {
  const client = await pool.connect();
  let broken = false;
  try {
    await client.query("BEGIN READ WRITE");
    for (const [text, values] of statements) await client.query(text, values);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {
      broken = true;
    });
    throw error;
  } finally {
    // ROLLBACK 도 실패한 연결은 버려요
    client.release(broken);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** DB 판 (운영 서버). 서버가 잠들어도 · 다시 켜져도 남아요 */
export function createPgDraftStore(pool: DraftPool, now: () => number = Date.now, options: { ttlMs?: number; newId?: () => string } = {}): DraftStore {
  const ttlMs = options.ttlMs ?? DRAFT_TTL_MS;
  const newId = options.newId ?? newDraftId;
  return {
    async put(sub, content) {
      const at = now();
      const draft: Draft = { id: newId(), sub, content, expiresAt: at + ttlMs };
      await write(pool, [
        [PRUNE_FOR_PUT, [new Date(at), sub]],
        [INSERT_DRAFT, [draft.id, sub, JSON.stringify(content), new Date(draft.expiresAt)]],
      ]);
      return draft;
    },
    async find(id, sub) {
      const { rows } = await pool.query(SELECT_DRAFT, [id]);
      const row = rows[0];
      if (!isRecord(row) || row.owner_sub !== sub || !isRecord(row.content)) return { kind: "missing" };
      const expiresAt = row.expires_at instanceof Date ? row.expires_at.getTime() : Date.parse(String(row.expires_at));
      if (!Number.isFinite(expiresAt) || expiresAt <= now()) return { kind: "expired" };
      // 이 서버가 넣은 모양 그대로예요 (jsonb → 객체)
      return { kind: "ok", draft: { id, sub, content: row.content as unknown as DraftContent, expiresAt } };
    },
    async remove(id) {
      await write(pool, [[DELETE_DRAFT, [id, new Date(now())]]]);
    },
  };
}
