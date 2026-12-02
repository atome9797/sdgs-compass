// 근거 보고서의 저장소 (db/quest.sql 의 quest.research) + 기업용 화면이 읽는 질의.
// - 조사할 차례: 대상(ok)인 기획서 중 아직 줄이 없고 들어온 지 settleMinutes 가 지난 것, 다시 할 차례가 된 것(queued), 멈춰 버린 것(running 인 채 오래됨)
// - 같은 사람이 settleMinutes 안에 고쳐 쓴 새 기획서가 있으면, 옛 것은 건너뛰어요(skipped) — 비용을 아껴요
// - 하루(24시간)에 조사를 시작하는 건수는 dailyLimit 까지 (DB 의 started_at 으로 세서, 다시 켜도 그대로예요)
// - 서버의 DB 세션은 읽기 전용이라, 쓸 때만 BEGIN READ WRITE 로 트랜잭션을 열어요. 값은 모두 자리표($1 …)로 넘겨요
// - 기업에게는 이름 · 메일을 보내지 않아요: 응모자는 「md5(entrant_id) 의 앞 6자리」 표시로만 구별해요
// - 운영팀이 뺀 것(status = 'hidden', 시험 응모 등)은 조사하지 않고, 기업용 화면에도 보이지 않아요
import { editedKeysOf } from "./kikakusho/edits";
import type { Kikakusho } from "./kikakusho/normalize";
import { RESEARCH_STRENGTHS, type ResearchSource, type ResearchStrength } from "./kikakusho/research";
import { FIELD_KEYS, type FieldKey } from "./kikakusho/rules";

export interface ResearchSettings {
  /** 하루(24시간)에 조사를 시작하는 최대 건수 */
  readonly dailyLimit: number;
  /** 기획서가 들어오고 이만큼(분) 지난 뒤에 조사해요. 그 사이에 같은 사람이 고쳐 쓰면 새 것만 조사해요 */
  readonly settleMinutes: number;
}

/** running 인 채 이만큼(분) 지나면 멈춘 것으로 보고 다시 해요 (한 건의 시간 제한 20분 + 여유) */
export const STALE_MINUTES = 30;
/** 이만큼 해도 안 되면 failed 로 남겨요 */
export const MAX_ATTEMPTS = 3;

export interface ResearchJob {
  readonly entryId: string;
  /** 이번이 몇 번째인지 (1부터) */
  readonly attempts: number;
  readonly theme: string;
  readonly hitokoto: string;
  readonly kikakusho: Kikakusho;
}

export type ClaimResult =
  | { readonly kind: "job"; readonly job: ResearchJob }
  /** 지금 할 것이 없어요. nextAt = 다음 차례가 오는 때 (기다리는 것이 없으면 null) */
  | { readonly kind: "idle"; readonly nextAt: Date | null }
  /** 하루 한도에 닿았어요. nextAt = 한 건이 24시간 창에서 빠지는 때 */
  | { readonly kind: "capped"; readonly nextAt: Date };

export interface ResearchDone {
  readonly report: string;
  readonly sources: readonly ResearchSource[];
  readonly strength: ResearchStrength | null;
  readonly model: string;
  readonly effort: string;
  readonly searches: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
}

export interface ResearchStore {
  /** 다음 한 건을 꺼내서 running 으로 바꿔요 */
  claimNext(settings: ResearchSettings): Promise<ClaimResult>;
  finish(entryId: string, done: ResearchDone): Promise<void>;
  /** 실패: retryAt 이 있으면 그때 다시(queued), 없으면 failed. error = 실패의 종류(짧은 말)만 */
  fail(entryId: string, error: string, retryAt: Date | null): Promise<void>;
  /** 서버를 끄느라 멈췄어요: 이번 회는 세지 않고 다시 차례를 기다려요 */
  release(entryId: string): Promise<void>;
}

// ───────── 기업용 화면이 읽는 모양 ─────────

/** pending = 아직 줄이 없어요 (곧 조사해요) */
export type ResearchStatus = "pending" | "queued" | "running" | "done" | "failed" | "skipped";

export interface CompanyEntrySummary {
  readonly id: string;
  readonly createdAt: string;
  /** 응모자 표시 (이름 · 메일 대신) */
  readonly entrant: string;
  readonly hitokoto: string;
  /** ③ ひとことで言うと？ */
  readonly summary: string;
  readonly research: { readonly status: ResearchStatus; readonly strength: ResearchStrength | null; readonly finishedAt: string | null };
}

export interface CompanyEntryDetail {
  readonly id: string;
  readonly createdAt: string;
  readonly entrant: string;
  readonly theme: string;
  readonly hitokoto: string;
  readonly fields: Readonly<Record<FieldKey, { readonly text: string; readonly added: string }>>;
  /** 응모자가 확인 화면에서 직접 고친 칸 (kikakusho/edits.ts). 고치기 전의 AI 의 글(original)은 보내지 않아요 */
  readonly edited: readonly FieldKey[];
  readonly research: {
    readonly status: ResearchStatus;
    readonly strength: ResearchStrength | null;
    readonly report: string | null;
    readonly sources: readonly ResearchSource[];
    readonly searches: number;
    readonly finishedAt: string | null;
  };
}

export interface CompanyPage {
  readonly items: readonly CompanyEntrySummary[];
  readonly hasMore: boolean;
  /** 대상 기획서 수 · 보고서가 다 된 수 */
  readonly counts: { readonly entries: number; readonly researched: number };
}

export interface CompanyReader {
  list(options: { readonly limit: number; readonly offset: number }): Promise<CompanyPage>;
  /** 대상(ok)이 아니거나 없으면 null */
  get(id: string): Promise<CompanyEntryDetail | null>;
}

// ───────── PostgreSQL ─────────

interface QueryResult {
  readonly rows: Record<string, unknown>[];
}
interface PoolClient {
  query(text: string, values?: unknown[]): Promise<QueryResult>;
  release(error?: Error | boolean): void;
}
/** pg 의 Pool 과 같은 모양 */
export interface QueryPool {
  query(text: string, values?: unknown[]): Promise<QueryResult>;
  connect(): Promise<PoolClient>;
}

// 같은 사람이 settle 분 안에 새 기획서를 냈으면, 옛 것은 조사하지 않아요
const MARK_SUPERSEDED = `
INSERT INTO quest.research (entry_id, status, error, finished_at)
SELECT e.id, 'skipped', 'superseded', now()
FROM quest.entries e
WHERE e.eligibility = 'ok'
  AND NOT EXISTS (SELECT 1 FROM quest.research r WHERE r.entry_id = e.id)
  AND EXISTS (
    SELECT 1 FROM quest.entries n
    WHERE n.entrant_id = e.entrant_id AND n.eligibility = 'ok'
      AND n.created_at > e.created_at
      AND n.created_at <= e.created_at + make_interval(mins => $1::int)
  )
ON CONFLICT (entry_id) DO NOTHING`;

// 여러 번 멈춘 것은 더 하지 않아요
const FAIL_STALLED = `
UPDATE quest.research
SET status = 'failed', error = 'stalled', finished_at = now(), updated_at = now()
WHERE status = 'running' AND started_at < now() - make_interval(mins => $1::int) AND attempts >= $2::int`;

const DAILY_USED = `
SELECT count(*)::int AS used, min(started_at) + interval '24 hours' AS frees_at
FROM quest.research
WHERE started_at > now() - interval '24 hours'`;

const PICK = `
SELECT e.id, e.theme, e.hitokoto, e.kikakusho
FROM quest.entries e
LEFT JOIN quest.research r ON r.entry_id = e.id
WHERE e.eligibility = 'ok'
  AND (
    (r.entry_id IS NULL AND e.created_at <= now() - make_interval(mins => $1::int))
    OR (r.status = 'queued' AND r.run_after <= now())
    OR (r.status = 'running' AND r.started_at < now() - make_interval(mins => $2::int))
  )
ORDER BY e.created_at, e.id
LIMIT 1
FOR UPDATE OF e SKIP LOCKED`;

const START = `
INSERT INTO quest.research (entry_id, status, attempts, started_at, run_after)
VALUES ($1, 'running', 1, now(), now())
ON CONFLICT (entry_id) DO UPDATE
  SET status = 'running', attempts = quest.research.attempts + 1, started_at = now(), finished_at = NULL, error = NULL, updated_at = now()
RETURNING attempts`;

const NEXT_DUE = `
SELECT least(
  (SELECT min(e.created_at) + make_interval(mins => $1::int) FROM quest.entries e
     WHERE e.eligibility = 'ok' AND NOT EXISTS (SELECT 1 FROM quest.research r WHERE r.entry_id = e.id)),
  (SELECT min(run_after) FROM quest.research WHERE status = 'queued'),
  (SELECT min(started_at) + make_interval(mins => $2::int) FROM quest.research WHERE status = 'running')
) AS next_at`;

const FINISH = `
UPDATE quest.research
SET status = 'done', finished_at = now(), updated_at = now(), error = NULL,
    model = $2, effort = $3, strength = $4, report = $5, sources = $6::jsonb,
    searches = $7, input_tokens = $8, output_tokens = $9
WHERE entry_id = $1 AND status = 'running'`;

const FAIL = `
UPDATE quest.research
SET status = CASE WHEN $3::timestamptz IS NULL THEN 'failed' ELSE 'queued' END,
    run_after = COALESCE($3::timestamptz, run_after),
    finished_at = CASE WHEN $3::timestamptz IS NULL THEN now() ELSE NULL END,
    error = $2, updated_at = now()
WHERE entry_id = $1 AND status = 'running'`;

const RELEASE = `
UPDATE quest.research
SET status = 'queued', attempts = greatest(attempts - 1, 0), run_after = now(), updated_at = now()
WHERE entry_id = $1 AND status = 'running'`;

// 여러 서버가 떠 있어도 한 번에 하나만 꺼내요 (하루 한도를 넘지 않게)
const LOCK = `SELECT pg_advisory_xact_lock(hashtext('quest.research.claim'))`;

/** 응모자 표시 (이름 · 메일 대신). 질의 안의 quest.entries 는 e 로 불러요. 운영팀의 응모 목록(adminEntries.ts)도 같은 표시를 써요 */
export const ENTRANT_LABEL_SQL = `upper(left(md5('quest:' || e.entrant_id::text), 6))`;

const LIST = `
SELECT e.id, e.created_at, e.hitokoto, e.kikakusho -> 'fields' -> 'summary' ->> 'text' AS summary,
       ${ENTRANT_LABEL_SQL} AS entrant, r.status, r.strength, r.finished_at
FROM quest.entries e
LEFT JOIN quest.research r ON r.entry_id = e.id
WHERE e.eligibility = 'ok' AND r.status IS DISTINCT FROM 'hidden'
ORDER BY e.created_at DESC, e.id
LIMIT $1 OFFSET $2`;

const COUNTS = `
SELECT count(*)::int AS entries, count(*) FILTER (WHERE r.status = 'done')::int AS researched
FROM quest.entries e
LEFT JOIN quest.research r ON r.entry_id = e.id
WHERE e.eligibility = 'ok' AND r.status IS DISTINCT FROM 'hidden'`;

const DETAIL = `
SELECT e.id, e.created_at, e.theme, e.hitokoto, e.kikakusho, ${ENTRANT_LABEL_SQL} AS entrant,
       r.status, r.strength, r.report, r.sources, r.searches, r.finished_at
FROM quest.entries e
LEFT JOIN quest.research r ON r.entry_id = e.id
WHERE e.id = $1 AND e.eligibility = 'ok' AND r.status IS DISTINCT FROM 'hidden'`;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function iso(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" && value !== "") return new Date(value).toISOString();
  return null;
}

function dateOrNull(value: unknown): Date | null {
  if (value instanceof Date) return value;
  if (typeof value === "string" && value !== "") return new Date(value);
  return null;
}

function statusOf(value: unknown): ResearchStatus {
  return value === "queued" || value === "running" || value === "done" || value === "failed" || value === "skipped" ? value : "pending";
}

function strengthOf(value: unknown): ResearchStrength | null {
  return typeof value === "string" && (RESEARCH_STRENGTHS as readonly string[]).includes(value) ? (value as ResearchStrength) : null;
}

/** DB 의 kikakusho(jsonb)에서 6칸만 꺼내요. 모양이 틀린 칸은 비워요 */
function fieldsOf(kikakusho: unknown): CompanyEntryDetail["fields"] {
  const raw = isRecord(kikakusho) && isRecord(kikakusho.fields) ? kikakusho.fields : {};
  const fields = {} as Record<FieldKey, { text: string; added: string }>;
  for (const key of FIELD_KEYS) {
    const field = raw[key];
    fields[key] = {
      text: isRecord(field) && typeof field.text === "string" ? field.text : "",
      added: isRecord(field) && typeof field.added === "string" ? field.added : "",
    };
  }
  return fields;
}

function sourcesOf(value: unknown): ResearchSource[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((source) =>
    isRecord(source) && typeof source.n === "number" && typeof source.url === "string" && /^https?:\/\//.test(source.url) && typeof source.title === "string"
      ? [{ n: source.n, url: source.url, title: source.title }]
      : [],
  );
}

/** 트랜잭션 하나(BEGIN READ WRITE … COMMIT). 실패하면 ROLLBACK 하고, ROLLBACK 도 실패한 연결은 버려요 */
async function inWriteTransaction<T>(pool: QueryPool, work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let broken = false;
  try {
    await client.query("BEGIN READ WRITE");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {
      broken = true;
    });
    throw error;
  } finally {
    client.release(broken);
  }
}

export function createPgResearchStore(pool: QueryPool): ResearchStore & CompanyReader {
  const write = (text: string, values: unknown[]) => inWriteTransaction(pool, (client) => client.query(text, values));
  return {
    claimNext(settings) {
      return inWriteTransaction(pool, async (client): Promise<ClaimResult> => {
        await client.query(LOCK);
        if (settings.settleMinutes > 0) await client.query(MARK_SUPERSEDED, [settings.settleMinutes]);
        await client.query(FAIL_STALLED, [STALE_MINUTES, MAX_ATTEMPTS]);

        const daily = (await client.query(DAILY_USED)).rows[0] ?? {};
        if (Number(daily.used ?? 0) >= settings.dailyLimit) {
          return { kind: "capped", nextAt: dateOrNull(daily.frees_at) ?? new Date(Date.now() + 60 * 60 * 1000) };
        }

        const picked = (await client.query(PICK, [settings.settleMinutes, STALE_MINUTES])).rows[0];
        if (picked === undefined) {
          const next = (await client.query(NEXT_DUE, [settings.settleMinutes, STALE_MINUTES])).rows[0] ?? {};
          return { kind: "idle", nextAt: dateOrNull(next.next_at) };
        }
        const started = (await client.query(START, [picked.id])).rows[0] ?? {};
        return {
          kind: "job",
          job: {
            entryId: String(picked.id),
            attempts: Number(started.attempts ?? 1),
            theme: String(picked.theme),
            hitokoto: String(picked.hitokoto),
            // 6칸은 모양을 한 번 더 맞춰요 (판정은 PICK 이 ok 만 골랐어요)
            kikakusho: { ...(picked.kikakusho as Kikakusho), eligibility: "ok", fields: fieldsOf(picked.kikakusho) },
          },
        };
      });
    },

    async finish(entryId, done) {
      await write(FINISH, [entryId, done.model, done.effort, done.strength, done.report, JSON.stringify(done.sources), done.searches, done.inputTokens, done.outputTokens]);
    },

    async fail(entryId, error, retryAt) {
      await write(FAIL, [entryId, error, retryAt ? retryAt.toISOString() : null]);
    },

    async release(entryId) {
      await write(RELEASE, [entryId]);
    },

    async list({ limit, offset }) {
      const [page, counts] = await Promise.all([pool.query(LIST, [limit + 1, offset]), pool.query(COUNTS)]);
      const rows = page.rows.slice(0, limit);
      const c = counts.rows[0] ?? {};
      return {
        items: rows.map((row) => ({
          id: String(row.id),
          createdAt: iso(row.created_at) ?? "",
          entrant: String(row.entrant),
          hitokoto: String(row.hitokoto),
          summary: typeof row.summary === "string" ? row.summary : "",
          research: { status: statusOf(row.status), strength: strengthOf(row.strength), finishedAt: iso(row.finished_at) },
        })),
        hasMore: page.rows.length > limit,
        counts: { entries: Number(c.entries ?? 0), researched: Number(c.researched ?? 0) },
      };
    },

    async get(id) {
      const row = (await pool.query(DETAIL, [id])).rows[0];
      if (row === undefined) return null;
      const status = statusOf(row.status);
      return {
        id: String(row.id),
        createdAt: iso(row.created_at) ?? "",
        entrant: String(row.entrant),
        theme: String(row.theme),
        hitokoto: String(row.hitokoto),
        fields: fieldsOf(row.kikakusho),
        edited: editedKeysOf(row.kikakusho),
        research: {
          status,
          strength: strengthOf(row.strength),
          // 다 된 것만 보여요 (실패 · 조사 중에는 글이 없어요)
          report: status === "done" && typeof row.report === "string" ? row.report : null,
          sources: status === "done" ? sourcesOf(row.sources) : [],
          searches: typeof row.searches === "number" ? row.searches : 0,
          finishedAt: iso(row.finished_at),
        },
      };
    },
  };
}

// ───────── 시험용: 메모리 ─────────

export interface MemoryEntry {
  readonly id: string;
  readonly entrantId: string;
  readonly createdAt: Date;
  readonly theme: string;
  readonly hitokoto: string;
  readonly kikakusho: Kikakusho;
}

export interface MemoryResearchRow {
  status: Exclude<ResearchStatus, "pending"> | "hidden";
  attempts: number;
  runAfter: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
  error: string | null;
  done: ResearchDone | null;
}

/** 시험용 저장소: PostgreSQL 판과 같은 규칙을 메모리에서 (시계는 now 로 바꿔 끼워요) */
export function createMemoryResearchStore(options: { now?: () => number; failing?: boolean } = {}): ResearchStore &
  CompanyReader & { readonly entries: MemoryEntry[]; readonly rows: Map<string, MemoryResearchRow> } {
  const now = options.now ?? Date.now;
  const entries: MemoryEntry[] = [];
  const rows = new Map<string, MemoryResearchRow>();
  const minutes = (n: number) => n * 60 * 1000;
  const label = (entrantId: string) => entrantId.slice(0, 6).toUpperCase();
  const check = () => {
    if (options.failing) throw new Error("memory research store is marked failing");
  };
  const ok = () => entries.filter((e) => e.kikakusho.eligibility === "ok").sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id));

  return {
    entries,
    rows,
    async claimNext(settings) {
      check();
      const t = now();
      if (settings.settleMinutes > 0) {
        for (const e of ok()) {
          if (rows.has(e.id)) continue;
          const newer = ok().some((n) => n.entrantId === e.entrantId && n.createdAt > e.createdAt && n.createdAt.getTime() <= e.createdAt.getTime() + minutes(settings.settleMinutes));
          if (newer) rows.set(e.id, { status: "skipped", attempts: 0, runAfter: new Date(t), startedAt: null, finishedAt: new Date(t), error: "superseded", done: null });
        }
      }
      for (const row of rows.values()) {
        if (row.status === "running" && row.startedAt && row.startedAt.getTime() < t - minutes(STALE_MINUTES) && row.attempts >= MAX_ATTEMPTS) {
          Object.assign(row, { status: "failed", error: "stalled", finishedAt: new Date(t) });
        }
      }
      const recent = [...rows.values()].filter((r) => r.startedAt && r.startedAt.getTime() > t - minutes(24 * 60));
      if (recent.length >= settings.dailyLimit) {
        const oldest = Math.min(...recent.map((r) => r.startedAt!.getTime()));
        return { kind: "capped", nextAt: new Date(oldest + minutes(24 * 60)) };
      }
      const due = ok().find((e) => {
        const row = rows.get(e.id);
        if (!row) return e.createdAt.getTime() <= t - minutes(settings.settleMinutes);
        if (row.status === "queued") return row.runAfter.getTime() <= t;
        return row.status === "running" && row.startedAt !== null && row.startedAt.getTime() < t - minutes(STALE_MINUTES);
      });
      if (!due) {
        const candidates = [
          ...ok()
            .filter((e) => !rows.has(e.id))
            .map((e) => e.createdAt.getTime() + minutes(settings.settleMinutes)),
          ...[...rows.values()].filter((r) => r.status === "queued").map((r) => r.runAfter.getTime()),
          ...[...rows.values()].filter((r) => r.status === "running" && r.startedAt).map((r) => r.startedAt!.getTime() + minutes(STALE_MINUTES)),
        ];
        return { kind: "idle", nextAt: candidates.length > 0 ? new Date(Math.min(...candidates)) : null };
      }
      const previous = rows.get(due.id);
      const attempts = (previous?.attempts ?? 0) + 1;
      rows.set(due.id, { status: "running", attempts, runAfter: new Date(t), startedAt: new Date(t), finishedAt: null, error: null, done: null });
      return { kind: "job", job: { entryId: due.id, attempts, theme: due.theme, hitokoto: due.hitokoto, kikakusho: due.kikakusho } };
    },
    async finish(entryId, done) {
      check();
      const row = rows.get(entryId);
      if (row?.status === "running") Object.assign(row, { status: "done", finishedAt: new Date(now()), error: null, done });
    },
    async fail(entryId, error, retryAt) {
      check();
      const row = rows.get(entryId);
      if (row?.status === "running") Object.assign(row, retryAt ? { status: "queued", runAfter: retryAt, error, finishedAt: null } : { status: "failed", error, finishedAt: new Date(now()) });
    },
    async release(entryId) {
      check();
      const row = rows.get(entryId);
      if (row && row.status === "running") Object.assign(row, { status: "queued", attempts: Math.max(0, row.attempts - 1), runAfter: new Date(now()) });
    },
    async list({ limit, offset }) {
      check();
      const all = ok()
        .filter((e) => rows.get(e.id)?.status !== "hidden")
        .reverse();
      const page = all.slice(offset, offset + limit);
      return {
        items: page.map((e) => {
          const row = rows.get(e.id);
          return {
            id: e.id,
            createdAt: e.createdAt.toISOString(),
            entrant: label(e.entrantId),
            hitokoto: e.hitokoto,
            summary: e.kikakusho.fields.summary.text,
            research: { status: statusOf(row?.status), strength: row?.done?.strength ?? null, finishedAt: row?.finishedAt?.toISOString() ?? null },
          };
        }),
        hasMore: offset + limit < all.length,
        counts: { entries: all.length, researched: all.filter((e) => rows.get(e.id)?.status === "done").length },
      };
    },
    async get(id) {
      check();
      const e = ok().find((entry) => entry.id === id);
      const row = e ? rows.get(e.id) : undefined;
      if (!e || row?.status === "hidden") return null;
      const status = statusOf(row?.status);
      return {
        id: e.id,
        createdAt: e.createdAt.toISOString(),
        entrant: label(e.entrantId),
        theme: e.theme,
        hitokoto: e.hitokoto,
        fields: fieldsOf(e.kikakusho),
        edited: editedKeysOf(e.kikakusho),
        research: {
          status,
          strength: row?.done?.strength ?? null,
          report: status === "done" ? (row?.done?.report ?? null) : null,
          sources: status === "done" ? [...(row?.done?.sources ?? [])] : [],
          searches: row?.done?.searches ?? 0,
          finishedAt: row?.finishedAt?.toISOString() ?? null,
        },
      };
    },
  };
}
