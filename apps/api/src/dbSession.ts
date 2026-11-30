// 접속(세션)마다 거는 설정: 읽기 전용 + 질의 하나의 시간 제한.
// 시작 매개변수(options · statement_timeout) 대신 접속한 뒤 SET 으로 보내요. Neon 같은 관리형 DB 의 프록시를 지나도
// 똑같이 동작하게 하려는 거예요. 풀러(-pooler) 주소는 트랜잭션마다 실제 연결이 바뀌어서 SET 이 유지되지 않아요
// → Neon 에서는 직접 연결 주소(-pooler 가 없는 주소)를 써요 (docs/production.md).
import type pg from "pg";

export function sessionSetupSql(statementTimeoutMs: number): string {
  if (!Number.isSafeInteger(statementTimeoutMs) || statementTimeoutMs < 0) throw new Error("statementTimeoutMs must be a non-negative integer");
  return `SET default_transaction_read_only = on; SET statement_timeout = ${statementTimeoutMs}`;
}

/**
 * 풀의 새 연결마다 세션 설정을 걸어요. pg 는 한 연결의 질의를 받은 순서대로 보내서, 이 SET 이 그 연결의 첫 질의가 돼요.
 * 설정에 실패한 연결은 끊어서, 읽기 전용이 아닌 채로 쓰이지 않게 해요.
 */
export function applySessionSetup(pool: pg.Pool, statementTimeoutMs: number, onError: (error: Error) => void): void {
  const sql = sessionSetupSql(statementTimeoutMs);
  pool.on("connect", (client) => {
    client.query(sql).catch((error: unknown) => {
      onError(error instanceof Error ? error : new Error(String(error)));
      client.end().catch(() => {});
    });
  });
}
