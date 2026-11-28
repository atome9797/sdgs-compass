// 환경 변수 읽기. 비밀값(DATABASE_URL)은 저장소에 넣지 않고 실행 환경에서만 줘요 (apps/api/.env.example 참고).
// 값이 틀리면 서버를 띄우기 전에 멈춰요. 오류 문장에는 값 자체를 싣지 않아요(접속 주소에 비밀번호가 들어 있을 수 있어요).

export type ApiEnv = "development" | "test" | "production";

export interface ApiConfig {
  readonly env: ApiEnv;
  readonly host: string;
  readonly port: number;
  readonly databaseUrl: string;
  /** 브라우저에서 이 API 를 불러도 되는 주소(Origin) 목록. 비어 있으면 다른 주소의 브라우저 요청을 허용하지 않아요 */
  readonly corsOrigins: readonly string[];
  /** DB 질의 하나에 허용하는 시간(밀리초) */
  readonly statementTimeoutMs: number;
  /** DB 연결을 동시에 몇 개까지 열지 */
  readonly poolMax: number;
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

const ENVS: readonly ApiEnv[] = ["development", "test", "production"];

function intIn(name: string, raw: string | undefined, fallback: number, min: number, max: number): number {
  if (raw === undefined || raw.trim() === "") return fallback;
  if (!/^[0-9]+$/.test(raw.trim())) throw new ConfigError(`${name} 은(는) 숫자여야 해요`);
  const n = Number(raw.trim());
  if (!Number.isSafeInteger(n) || n < min || n > max) throw new ConfigError(`${name} 은(는) ${min}~${max} 사이여야 해요`);
  return n;
}

/** "https://a.example, http://localhost:3000" → ["https://a.example", "http://localhost:3000"]. 주소가 아닌 값·"*"·경로가 붙은 값은 거절해요 */
export function parseCorsOrigins(raw: string | undefined, env: ApiEnv): string[] {
  if (raw === undefined || raw.trim() === "") return [];
  const out: string[] = [];
  for (const part of raw.split(",")) {
    const value = part.trim();
    if (value === "") continue;
    if (value === "*") throw new ConfigError("CORS_ORIGINS 에 * 는 쓸 수 없어요. 허용할 주소를 하나씩 적어 주세요");
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new ConfigError("CORS_ORIGINS 에 주소가 아닌 값이 있어요 (예: https://example.com)");
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new ConfigError("CORS_ORIGINS 는 http 또는 https 주소여야 해요");
    if (url.origin !== value) throw new ConfigError("CORS_ORIGINS 는 경로 없이 적어 주세요 (예: https://example.com)");
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (env === "production" && url.protocol !== "https:" && !local) throw new ConfigError("운영(production)에서는 CORS_ORIGINS 에 https 주소만 쓸 수 있어요");
    if (!out.includes(url.origin)) out.push(url.origin);
  }
  return out;
}

export function loadConfig(source: Readonly<Record<string, string | undefined>>): ApiConfig {
  const rawEnv = (source.NODE_ENV ?? "development").trim();
  if (!ENVS.includes(rawEnv as ApiEnv)) throw new ConfigError("NODE_ENV 는 development · test · production 중 하나여야 해요");
  const env = rawEnv as ApiEnv;

  const databaseUrl = (source.DATABASE_URL ?? "").trim();
  if (databaseUrl === "") throw new ConfigError("DATABASE_URL 이 없어요. apps/api/.env.example 을 보고 실행 환경에 넣어 주세요");
  if (!/^postgres(ql)?:\/\//.test(databaseUrl)) throw new ConfigError("DATABASE_URL 은 postgres:// 또는 postgresql:// 로 시작해야 해요");

  const host = (source.HOST ?? "127.0.0.1").trim();
  if (host === "" || /\s/.test(host)) throw new ConfigError("HOST 값이 올바르지 않아요");

  return {
    env,
    host,
    port: intIn("PORT", source.PORT, 8787, 1, 65535),
    databaseUrl,
    corsOrigins: parseCorsOrigins(source.CORS_ORIGINS, env),
    statementTimeoutMs: intIn("DB_STATEMENT_TIMEOUT_MS", source.DB_STATEMENT_TIMEOUT_MS, 5000, 100, 60000),
    poolMax: intIn("DB_POOL_MAX", source.DB_POOL_MAX, 5, 1, 50),
  };
}
