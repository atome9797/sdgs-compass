// DB 를 처음 한 번 준비해요: 표가 없으면 db/schema.sql 과 db/seed.sql 을 한 트랜잭션으로 올려요.
// 이미 준비된 DB(challenges 표가 있음)는 아무것도 하지 않아요. 그래서 배포할 때마다 불러도 안전해요.
// 스키마를 바꾸는 일(이전 버전에서 올리기)은 하지 않아요. 그건 따로 정해요 (docs/production.md).

/** 질의를 보내는 창구. pg 의 Client 와 같은 모양이고, 시험에서는 가짜를 끼워요 */
export interface SqlRunner {
  query(sql: string): Promise<{ rows: Array<Record<string, unknown>> }>;
}

export interface SetupFiles {
  readonly schema: string;
  readonly seed: string;
}

export type SetupResult = "created" | "already";

/** 준비됐는지 보는 표. db/schema.sql 의 중심 표예요 */
export const READY_TABLE = "public.challenges";

export async function setupDatabase(db: SqlRunner, files: SetupFiles): Promise<SetupResult> {
  const { rows } = await db.query(`SELECT to_regclass('${READY_TABLE}') IS NOT NULL AS ready`);
  if (rows[0]?.ready === true) return "already";

  await db.query("BEGIN");
  try {
    await db.query(files.schema);
    await db.query(files.seed);
    await db.query("COMMIT");
  } catch (error) {
    await db.query("ROLLBACK").catch(() => {});
    throw error;
  }
  return "created";
}
