// HTTP 층. 요청을 확인하고 repo 를 불러 JSON 으로 답해요. DB·환경 변수는 여기서 직접 만지지 않아요(시험에서 바꿔 끼울 수 있게).
import { Hono } from "hono";
import { cors } from "hono/cors";
import type { ApiRepo } from "./repo";

export interface AppDeps {
  readonly repo: ApiRepo;
  /** 브라우저에서 이 API 를 불러도 되는 주소(Origin). config.ts 의 corsOrigins */
  readonly corsOrigins: readonly string[];
  /** 한 줄 기록. 주소의 ?뒤(질의)와 IP 는 남기지 않아요 */
  readonly log?: (entry: Readonly<Record<string, unknown>>) => void;
}

export const MAX_PAGE_SIZE = 50;
export const DEFAULT_PAGE_SIZE = 20;
/** 너무 깊은 쪽수는 받지 않아요 (DB 를 오래 붙잡는 요청을 막아요) */
export const MAX_OFFSET = 10_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type ErrorCode = "invalid_request" | "not_found" | "unavailable" | "internal";

function errorBody(code: ErrorCode, message: string) {
  return { error: { code, message } };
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
  // 지금은 읽기(GET)만 있어서 쿠키·인증 머리말은 허용하지 않아요.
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

  app.notFound((c) => c.json(errorBody("not_found", "no such route"), 404));

  // 예상하지 못한 오류: 자세한 내용은 기록에만 남기고, 응답에는 싣지 않아요
  app.onError((error, c) => {
    log({ at: new Date().toISOString(), level: "error", msg: "unhandled error", path: c.req.path, error: error instanceof Error ? `${error.name}: ${error.message}` : "unknown" });
    return c.json(errorBody("internal", "internal error"), 500);
  });

  return app;
}
