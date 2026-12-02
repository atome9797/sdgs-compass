// 서버를 띄우는 곳. 환경 변수 → DB 연결 → 앱 → 포트 열기. 끝낼 때는 받은 요청을 마치고 DB 연결을 닫아요.
import { serve } from "@hono/node-server";
import pg from "pg";
import { createPgAdminEntriesReader } from "./adminEntries";
import { type AdminEntriesDeps, type KikakushoDeps, type KikakushoPublicDeps, createApp } from "./app";
import { ConfigError, loadConfig } from "./config";
import { applySessionSetup } from "./dbSession";
import { type KikakushoConfig, loadKikakushoConfig } from "./kikakusho/config";
import { createClaudeModel } from "./kikakusho/generate";
import { createGoogleVerifier } from "./kikakusho/googleAuth";
import { createClaudeResearchModel } from "./kikakusho/research";
import { createPgRepo } from "./pgRepo";
import { createPgDraftStore } from "./kikakusho/drafts";
import { createPgEntryStore } from "./questEntries";
import { type ResearchRunner, createResearchRunner } from "./researchRunner";
import { createPgResearchStore } from "./researchStore";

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

  // 한마디 → 기획서 AI (docs/ai-kikakusho.md)
  // - 관리자 주소: API 키와 관리자 토큰이 둘 다 있을 때만
  // - 공개 주소(웹의 버튼, Google 로그인): API 키 · GOOGLE_CLIENT_ID 가 있고 KIKAKUSHO_PUBLIC=on 일 때만
  // - 근거 보고서: API 키가 있고 KIKAKUSHO_RESEARCH 가 off 가 아닐 때. 대상 기획서마다 한 건씩, 하루 상한까지
  // - 기업용 화면(기획서 + 근거 보고서): COMPANY_ACCESS_CODE 가 있을 때만
  // - 운영팀의 응모 목록(구글 스프레드시트): ADMIN_API_TOKEN 이 있을 때만 (AI 키는 쓰지 않아요)
  const model = ai.apiKey !== null ? createClaudeModel({ apiKey: ai.apiKey, model: ai.model, effort: ai.effort }) : null;
  const researchStore = createPgResearchStore(pool);
  const research = ai.research;
  const runner: ResearchRunner | null =
    ai.apiKey !== null && research.enabled
      ? createResearchRunner({
          store: researchStore,
          model: createClaudeResearchModel({ apiKey: ai.apiKey, model: research.model, effort: research.effort, maxSearches: research.maxSearches }),
          settings: { dailyLimit: research.dailyLimit, settleMinutes: research.settleMinutes },
          effort: research.effort,
          log,
        })
      : null;
  const kikakusho: KikakushoDeps | undefined = model !== null && ai.adminToken !== null ? { model, adminToken: ai.adminToken, hourlyLimit: ai.hourlyLimit } : undefined;
  const kikakushoPublic: KikakushoPublicDeps | undefined =
    model !== null && ai.publicEnabled && ai.googleClientId !== null
      ? {
          model,
          theme: ai.publicTheme,
          limits: ai.publicLimits,
          verifier: createGoogleVerifier({ clientId: ai.googleClientId }),
          googleClientId: ai.googleClientId,
          entries: createPgEntryStore(pool),
          // 확인 화면의 초안도 DB 에 (무료 서버가 잠들거나 다시 켜져도 남게)
          drafts: createPgDraftStore(pool),
          // 대상 기획서가 들어오면 일꾼을 깨워요 (차례는 settle 분 뒤 — DB 가 정해요)
          onRecorded: runner ? ({ eligibility }) => (eligibility === "ok" ? runner.wake() : undefined) : undefined,
        }
      : undefined;
  const company = ai.companyAccessCode !== null ? { reader: researchStore, accessCode: ai.companyAccessCode } : undefined;
  const adminEntries: AdminEntriesDeps | undefined = ai.adminToken !== null ? { reader: createPgAdminEntriesReader(pool), adminToken: ai.adminToken } : undefined;
  log({
    at: new Date().toISOString(),
    msg: "kikakusho",
    enabled: kikakusho !== undefined,
    public: kikakushoPublic !== undefined,
    model: ai.model,
    effort: ai.effort,
    ...(kikakushoPublic !== undefined ? { publicLimits: ai.publicLimits } : {}),
  });
  if (ai.publicEnabled && kikakushoPublic === undefined) {
    const missing = [model === null ? "ANTHROPIC_API_KEY" : null, ai.googleClientId === null ? "GOOGLE_CLIENT_ID" : null].filter(Boolean).join(" · ");
    log({ at: new Date().toISOString(), level: "error", msg: `KIKAKUSHO_PUBLIC=on 이지만 ${missing} 가 없어서 공개 주소는 꺼져 있어요` });
  }
  log({
    at: new Date().toISOString(),
    msg: "research",
    enabled: runner !== null,
    ...(runner !== null
      ? { model: research.model, effort: research.effort, dailyLimit: research.dailyLimit, maxSearches: research.maxSearches, settleMinutes: research.settleMinutes }
      : {}),
    company: company !== undefined,
    adminEntries: adminEntries !== undefined,
  });

  const app = createApp({ repo: createPgRepo(pool), corsOrigins: config.corsOrigins, log, kikakusho, kikakushoPublic, company, adminEntries });
  const server = serve({ fetch: app.fetch, hostname: config.host, port: config.port }, (info) => {
    log({ at: new Date().toISOString(), msg: "listening", host: info.address, port: info.port, env: config.env });
    // 밀린 근거 보고서가 있으면 이어서 해요
    runner?.start();
  });

  let closing = false;
  const shutdown = (signal: string) => {
    if (closing) return;
    closing = true;
    log({ at: new Date().toISOString(), msg: "shutting down", signal });
    // 하던 근거 보고서는 멈추고 다시 차례를 기다리게 한 뒤(DB 에 한 줄), 연결을 닫아요
    const stopped = runner ? runner.stop().catch(() => {}) : Promise.resolve();
    server.close(() => {
      stopped.finally(() => pool.end().finally(() => process.exit(0)));
    });
    // 10초 안에 끝나지 않으면 강제로 끝내요
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main();
