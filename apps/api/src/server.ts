// 서버를 띄우는 곳. 환경 변수 → DB 연결 → 앱 → 포트 열기. 끝낼 때는 받은 요청을 마치고 DB 연결을 닫아요.
import { serve } from "@hono/node-server";
import pg from "pg";
import { type KikakushoDeps, createApp } from "./app";
import { ConfigError, loadConfig } from "./config";
import { applySessionSetup } from "./dbSession";
import { type KikakushoConfig, loadKikakushoConfig } from "./kikakusho/config";
import { createClaudeModel } from "./kikakusho/generate";
import { createPgRepo } from "./pgRepo";

function log(entry: Readonly<Record<string, unknown>>): void {
  // 한 줄에 JSON 하나. 호스팅의 로그 수집기가 그대로 읽을 수 있어요
  const line = JSON.stringify(entry);
  if (entry.level === "error") console.error(line);
  else console.log(line);
}

function main(): void {
  let config;
  let ai: KikakushoConfig;
  try {
    config = loadConfig(process.env);
    ai = loadKikakushoConfig(process.env);
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(`설정 오류: ${error.message}`);
      process.exit(1);
    }
    throw error;
  }

  const pool = new pg.Pool({
    connectionString: config.databaseUrl,
    max: config.poolMax,
    // 쉬고 있던 관리형 DB(Neon 등)가 깨어나는 시간을 넉넉히 기다려요
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 30_000,
    application_name: "sdgs-compass-api",
  });
  // 지금은 읽기만 해요. 연결마다 세션을 읽기 전용으로 걸어서, 실수로 쓰는 질의가 들어가도 DB 가 거절하게 해요.
  // (쓰기 기능을 넣을 때는 쓰기용 연결을 따로 만들어요 — docs/production.md)
  applySessionSetup(pool, config.statementTimeoutMs, (error) => log({ at: new Date().toISOString(), level: "error", msg: "db session setup failed", error: error.name }));
  // 쉬고 있던 연결이 끊겨도 프로세스가 죽지 않게 해요 (다음 요청에서 새로 연결해요)
  pool.on("error", (error) => log({ at: new Date().toISOString(), level: "error", msg: "idle db client error", error: error.name }));

  // 한마디 → 기획서 AI: API 키와 관리자 토큰이 둘 다 있을 때만 켜요 (docs/ai-kikakusho.md)
  const kikakusho: KikakushoDeps | undefined =
    ai.apiKey !== null && ai.adminToken !== null
      ? { model: createClaudeModel({ apiKey: ai.apiKey, model: ai.model, effort: ai.effort }), adminToken: ai.adminToken, hourlyLimit: ai.hourlyLimit }
      : undefined;
  log({ at: new Date().toISOString(), msg: "kikakusho", enabled: kikakusho !== undefined, model: ai.model, effort: ai.effort });

  const app = createApp({ repo: createPgRepo(pool), corsOrigins: config.corsOrigins, log, kikakusho });
  const server = serve({ fetch: app.fetch, hostname: config.host, port: config.port }, (info) => {
    log({ at: new Date().toISOString(), msg: "listening", host: info.address, port: info.port, env: config.env });
  });

  let closing = false;
  const shutdown = (signal: string) => {
    if (closing) return;
    closing = true;
    log({ at: new Date().toISOString(), msg: "shutting down", signal });
    server.close(() => {
      pool.end().finally(() => process.exit(0));
    });
    // 10초 안에 끝나지 않으면 강제로 끝내요
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main();
