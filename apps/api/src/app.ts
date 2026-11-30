// HTTP 층. 요청을 확인하고 repo 를 불러 JSON 으로 답해요. DB·환경 변수는 여기서 직접 만지지 않아요(시험에서 바꿔 끼울 수 있게).
import { createHash, timingSafeEqual } from "node:crypto";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { type KikakushoModel, KikakushoInputError, KikakushoModelError, KikakushoUpstreamError, checkKikakushoRequest, generateKikakusho } from "./kikakusho/generate";
import type { ApiRepo } from "./repo";

/** 한마디 → 기획서 AI (관리자 전용). 없으면 그 주소는 503 이에요 */
export interface KikakushoDeps {
  readonly model: KikakushoModel;
  /** 관리자 API 토큰. 요청은 `Authorization: Bearer <토큰>` 으로 보내요 */
  readonly adminToken: string;
  /** 프로세스 하나가 한 시간에 AI 를 부르는 최대 횟수 */
  readonly hourlyLimit: number;
  /** 시험에서 시계를 바꿔 끼워요 */
  readonly now?: () => number;
}

export interface AppDeps {
  readonly repo: ApiRepo;
  /** 브라우저에서 이 API 를 불러도 되는 주소(Origin). config.ts 의 corsOrigins */
  readonly corsOrigins: readonly string[];
  /** 한 줄 기록. 주소의 ?뒤(질의)와 IP 는 남기지 않아요 */
  readonly log?: (entry: Readonly<Record<string, unknown>>) => void;
  readonly kikakusho?: KikakushoDeps;
}

export const MAX_PAGE_SIZE = 50;
export const DEFAULT_PAGE_SIZE = 20;
/** 너무 깊은 쪽수는 받지 않아요 (DB 를 오래 붙잡는 요청을 막아요) */
export const MAX_OFFSET = 10_000;

/** 한마디 요청의 본문은 작아요 (한마디 300자 + 테마 100자) */
export const MAX_KIKAKUSHO_BODY_BYTES = 8 * 1024;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HOUR_MS = 60 * 60 * 1000;

type ErrorCode = "invalid_request" | "not_found" | "unavailable" | "internal" | "unauthorized" | "rate_limited" | "upstream_error";

function errorBody(code: ErrorCode, message: string) {
  return { error: { code, message } };
}

/** `Authorization: Bearer <토큰>` 이 맞는지. 길이·내용으로 시간 차이가 나지 않게 해시끼리 비교해요 */
function bearerMatches(header: string | undefined, token: string): boolean {
  if (header === undefined) return false;
  const match = /^Bearer +(\S+)$/i.exec(header.trim());
  if (match === null) return false;
  const given = createHash("sha256").update(match[1]).digest();
  const expected = createHash("sha256").update(token).digest();
  return timingSafeEqual(given, expected);
}

/** 한 시간 단위로 세는 단순한 제한. 0 이면 통과, 아니면 다시 해도 되는 때까지의 초 */
function createHourlyLimiter(limit: number, now: () => number) {
  let windowStart = now();
  let used = 0;
  return {
    take(): number {
      const t = now();
      if (t - windowStart >= HOUR_MS) {
        windowStart = t;
        used = 0;
      }
      if (used >= limit) return Math.max(1, Math.ceil((windowStart + HOUR_MS - t) / 1000));
      used += 1;
      return 0;
    },
  };
}

/** "20" → 20. 숫자가 아니거나 범위를 벗어나면 null */
function intParam(raw: string | undefined, fallback: number, min: number, max: number): number | null {
  if (raw === undefined) return fallback;
  if (!/^[0-9]{1,6}$/.test(raw)) return null;
  const n = Number(raw);
  return n >= min && n <= max ? n : null;
}

export function createApp(deps: AppDeps): Hono {
  const { repo, corsOrigins } = deps;
  const log = deps.log ?? (() => {});
  const app = new Hono();

  // 기록 + 모든 응답에 붙이는 머리말
  app.use(async (c, next) => {
    const started = Date.now();
    await next();
    c.header("X-Content-Type-Options", "nosniff");
    c.header("Referrer-Policy", "no-referrer");
    if (!c.res.headers.has("Cache-Control")) c.header("Cache-Control", "no-store");
    log({ at: new Date(started).toISOString(), method: c.req.method, path: c.req.path, status: c.res.status, ms: Date.now() - started });
  });

  // 허용한 주소의 브라우저만 읽을 수 있어요. 목록에 없으면 CORS 머리말을 붙이지 않아요(브라우저가 막아요).
  // 브라우저에는 읽기(GET)만 열어서 쿠키·인증 머리말은 허용하지 않아요.
  // (관리자용 POST /v1/admin/kikakusho 는 브라우저가 아닌 곳 — 명령줄 · 서버 — 에서 부르는 주소라 CORS 를 열지 않아요)
  app.use(
    cors({
      origin: (origin) => (corsOrigins.includes(origin) ? origin : null),
      allowMethods: ["GET", "HEAD", "OPTIONS"],
      allowHeaders: [],
      maxAge: 600,
      credentials: false,
    }),
  );

  // 살아 있는지 (DB 를 보지 않아요 — 프로세스가 떠 있으면 200)
  app.get("/healthz", (c) => c.json({ status: "ok" }));

  // 요청을 받을 준비가 됐는지 (DB 에 닿는지). 실패 이유는 응답에 싣지 않아요
  app.get("/readyz", async (c) => {
    try {
      await repo.ping();
      return c.json({ status: "ok" });
    } catch (error) {
      log({ at: new Date().toISOString(), level: "error", msg: "readyz failed", error: error instanceof Error ? error.name : "unknown" });
      return c.json({ status: "unavailable" }, 503);
    }
  });

  // 공개된 과제 목록
  app.get("/v1/challenges", async (c) => {
    const limit = intParam(c.req.query("limit"), DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE);
    const offset = intParam(c.req.query("offset"), 0, 0, MAX_OFFSET);
    if (limit === null) return c.json(errorBody("invalid_request", `limit must be an integer from 1 to ${MAX_PAGE_SIZE}`), 400);
    if (offset === null) return c.json(errorBody("invalid_request", `offset must be an integer from 0 to ${MAX_OFFSET}`), 400);
    const page = await repo.listChallenges({ limit, offset });
    return c.json({ items: page.items, limit, offset, hasMore: page.hasMore });
  });

  // 공개된 과제 하나
  app.get("/v1/challenges/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(errorBody("invalid_request", "id must be a UUID"), 400);
    const challenge = await repo.getChallenge(id.toLowerCase());
    if (challenge === null) return c.json(errorBody("not_found", "challenge not found"), 404);
    return c.json(challenge);
  });

  // 한마디 → 기획서 (관리자 전용). 응모자의 글과 결과는 기록에 남기지 않고, 판정 · 경고 · 토큰 수만 남겨요
  const kikakusho = deps.kikakusho;
  const limiter = kikakusho ? createHourlyLimiter(kikakusho.hourlyLimit, kikakusho.now ?? Date.now) : null;
  app.post(
    "/v1/admin/kikakusho",
    bodyLimit({ maxSize: MAX_KIKAKUSHO_BODY_BYTES, onError: (c) => c.json(errorBody("invalid_request", "request body is too large"), 413) }),
    async (c) => {
      if (!kikakusho || !limiter) return c.json(errorBody("unavailable", "kikakusho is not configured"), 503);
      if (!bearerMatches(c.req.header("Authorization"), kikakusho.adminToken)) {
        c.header("WWW-Authenticate", 'Bearer realm="admin"');
        return c.json(errorBody("unauthorized", "a valid admin token is required"), 401);
      }

      let body: unknown;
      try {
        body = await c.req.json();
      } catch {
        return c.json(errorBody("invalid_request", "body must be JSON"), 400);
      }
      if (typeof body !== "object" || body === null || Array.isArray(body)) return c.json(errorBody("invalid_request", "body must be a JSON object"), 400);
      let request;
      try {
        request = checkKikakushoRequest(body as { hitokoto?: unknown; theme?: unknown });
      } catch (error) {
        if (error instanceof KikakushoInputError) return c.json(errorBody("invalid_request", error.message), 400);
        throw error;
      }

      const wait = limiter.take();
      if (wait > 0) {
        c.header("Retry-After", String(wait));
        return c.json(errorBody("rate_limited", "too many requests; try again later"), 429);
      }

      const started = Date.now();
      try {
        const result = await generateKikakusho(request, kikakusho.model);
        log({
          at: new Date(started).toISOString(),
          msg: "kikakusho",
          eligibility: result.kikakusho.eligibility,
          warnings: result.kikakusho.warnings,
          model: result.model,
          rulesVersion: result.rulesVersion,
          inputTokens: result.usage.inputTokens,
          outputTokens: result.usage.outputTokens,
          cacheReadTokens: result.usage.cacheReadTokens,
          ms: Date.now() - started,
        });
        return c.json(result);
      } catch (error) {
        if (error instanceof KikakushoModelError || error instanceof KikakushoUpstreamError) {
          log({ at: new Date().toISOString(), level: "error", msg: "kikakusho failed", error: error.name, upstreamStatus: error instanceof KikakushoUpstreamError ? error.status : null });
          return c.json(errorBody("upstream_error", "the AI could not make a kikakusho; try again later"), 502);
        }
        throw error;
      }
    },
  );

  app.notFound((c) => c.json(errorBody("not_found", "no such route"), 404));

  // 예상하지 못한 오류: 자세한 내용은 기록에만 남기고, 응답에는 싣지 않아요
  app.onError((error, c) => {
    log({ at: new Date().toISOString(), level: "error", msg: "unhandled error", path: c.req.path, error: error instanceof Error ? `${error.name}: ${error.message}` : "unknown" });
    return c.json(errorBody("internal", "internal error"), 500);
  });

  return app;
}
