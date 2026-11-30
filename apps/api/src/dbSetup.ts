// DB 를 준비해요: 표가 없으면 db/schema.sql · db/seed.sql · db/quest.sql 을 한 트랜잭션으로 올려요.
// 이미 준비된 DB(challenges 표가 있음)에는 db/quest.sql(퀘스트 응모 기록, 몇 번을 올려도 같은 결과)만 올려요.
// 그래서 배포할 때마다 불러도 안전해요. 본 스키마를 바꾸는 일(이전 버전에서 올리기)은 하지 않아요 (docs/production.md).

/** 질의를 보내는 창구. pg 의 Client 와 같은 모양이고, 시험에서는 가짜를 끼워요 */
export interface SqlRunner {
  query(sql: string): Promise<{ rows: Array<Record<string, unknown>> }>;
}

export interface SetupFiles {
  readonly schema: string;
  readonly seed: string;
  /** 퀘스트 응모 기록 (IF NOT EXISTS 로만 써서 몇 번을 올려도 같아요) */
  readonly quest: string;
}

export type SetupResult = "created" | "already";

/** 준비됐는지 보는 표. db/schema.sql 의 중심 표예요 */
export const READY_TABLE = "public.challenges";

export async function setupDatabase(db: SqlRunner, files: SetupFiles): Promise<SetupResult> {
  const { rows } = await db.query(`SELECT to_regclass('${READY_TABLE}') IS NOT NULL AS ready`);
  const ready = rows[0]?.ready === true;
  const steps = ready ? [files.quest] : [files.schema, files.seed, files.quest];

  await db.query("BEGIN");
  try {
    for (const sql of steps) await db.query(sql);
    await db.query("COMMIT");
  } catch (error) {
    await db.query("ROLLBACK").catch(() => {});
    throw error;
  }
  return ready ? "already" : "created";
}
