// 퀘스트 응모 기록 (db/quest.sql): 웹의 버튼으로 만든 한마디 · 기획서를 Google 로그인한 사람과 함께 남겨요.
// 입상 연락에만 써요. 서버의 DB 세션은 읽기 전용이라, 여기서만 BEGIN READ WRITE 로 트랜잭션을 열어 써요.
// 값은 모두 자리표($1 …)로 넘겨요.
import type { GoogleUser } from "./kikakusho/googleAuth";
import type { RecordedKikakusho } from "./kikakusho/translate";

export interface QuestEntry {
  readonly entrant: GoogleUser;
  readonly theme: string;
  /** 연락처를 가린 뒤의 한마디 */
  readonly hitokoto: string;
  /**
   * 본인이 확인 화면에서 고쳤으면 edited(고친 칸) · original(고치기 전의 AI 의 칸)도 함께 남아요 (kikakusho/edits.ts).
   * 한국어 화면에서 만든 기획서는 일본어 번역이 본문, 한국어 원문이 source 예요 (kikakusho/translate.ts)
   */
  readonly kikakusho: RecordedKikakusho;
  readonly plainText: string | null;
  readonly rulesVersion: string;
  /** 응모자가 본 기획서의 말. 한국어(ko)면 남길 때 일본어로 번역해요. 없으면 일본어 */
  readonly lang?: "ko";
}

export interface EntryStore {
  /** 한 건 남겨요. 실패하면 던져요 */
  save(entry: QuestEntry): Promise<void>;
}

/** pg 의 Pool 과 같은 모양 (연결 하나를 빌려 트랜잭션을 열어요) */
export interface ConnectionPool {
  connect(): Promise<{ query(text: string, values?: unknown[]): Promise<unknown>; release(error?: Error | boolean): void }>;
}

// 사람은 Google 의 sub 로 한 줄. 다시 오면 메일 · 이름(바뀌었을 수 있어요)과 마지막으로 쓴 때를 고쳐요
const INSERT_ENTRY = `
WITH entrant AS (
  INSERT INTO quest.entrants (google_sub, email, display_name)
  VALUES ($1, $2, $3)
  ON CONFLICT (google_sub) DO UPDATE
    SET email = EXCLUDED.email, display_name = EXCLUDED.display_name, last_seen_at = now()
  RETURNING id
)
INSERT INTO quest.entries (entrant_id, theme, hitokoto, eligibility, kikakusho, plain_text, rules_version)
SELECT id, $4, $5, $6, $7::jsonb, $8, $9 FROM entrant`;

export function createPgEntryStore(pool: ConnectionPool): EntryStore {
  return {
    async save(entry) {
      const client = await pool.connect();
      let broken = false;
      try {
        await client.query("BEGIN READ WRITE");
        await client.query(INSERT_ENTRY, [
          entry.entrant.sub,
          entry.entrant.email,
          entry.entrant.name,
          entry.theme,
          entry.hitokoto,
          entry.kikakusho.eligibility,
          JSON.stringify(entry.kikakusho),
          entry.plainText,
          entry.rulesVersion,
        ]);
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
    },
  };
}

/** 시험용: 메모리에 남겨요 */
export function createMemoryEntryStore(options: { failing?: boolean } = {}): EntryStore & { readonly entries: QuestEntry[] } {
  const entries: QuestEntry[] = [];
  return {
    entries,
    async save(entry) {
      if (options.failing) throw new Error("memory entry store is marked failing");
      entries.push(entry);
    },
  };
}
