// HTTP 층. 요청을 확인하고 repo 를 불러 JSON 으로 답해요. DB·환경 변수는 여기서 직접 만지지 않아요(시험에서 바꿔 끼울 수 있게).
import { createHash, timingSafeEqual } from "node:crypto";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { type AdminEntriesReader, MAX_EXPORT_ROWS, buildEntriesTable } from "./adminEntries";
import type { PublicLimits } from "./kikakusho/config";
import { DRAFT_ID_PATTERN, type Draft, type DraftContent, type DraftLookup, type DraftStore, createDraftStore } from "./kikakusho/drafts";
import { KikakushoEditError, MAX_EDIT_LENGTH, applyEdits, parseEdits } from "./kikakusho/edits";
import { type KikakushoModel, KikakushoInputError, KikakushoModelError, KikakushoUpstreamError, checkKikakushoRequest, generateKikakusho } from "./kikakusho/generate";
import { GoogleAuthError, type GoogleUser, type GoogleVerifier, bearerToken } from "./kikakusho/googleAuth";
import { renderPlainText } from "./kikakusho/render";
import { translateKikakusho, withTranslation, withoutTranslation } from "./kikakusho/translate";
import { type Eligibility, MAX_HITOKOTO_LENGTH, SELF_AI_NOTE, SELF_EDITED_NOTE } from "./kikakusho/rules";
import type { EntryStore, QuestEntry } from "./questEntries";
import type { ApiRepo } from "./repo";
import type { CompanyReader } from "./researchStore";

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

/** 웹의 「企画書にする」 버튼: Google 로그인한 사람이면 누구나 불러요. 없으면 꺼져 있어요(503) */
export interface KikakushoPublicDeps {
  readonly model: KikakushoModel;
  /** 이 테마로만 만들어요 (요청에서 받지 않아요) */
  readonly theme: string;
  /** 비용이 새지 않게 세는 횟수 */
  readonly limits: PublicLimits;
  /** Google 로그인의 ID 토큰을 확인해요 */
  readonly verifier: GoogleVerifier;
  /** 웹이 Google 로그인 버튼을 그릴 때 쓰는 클라이언트 ID (공개값) */
  readonly googleClientId: string;
  /** 응모 기록 (한마디 · 기획서 + 이름 · 메일) */
  readonly entries: EntryStore;
  /** 응모로 남긴 뒤에 불러요 (근거 보고서의 일꾼을 깨워요). 여기서 던져도 응답은 그대로예요 */
  readonly onRecorded?: (entry: { readonly eligibility: Eligibility }) => void;
  /** 확인 전의 기획서(초안)를 맡아 두는 곳. 운영 서버는 DB(createPgDraftStore), 없으면 메모리에 만들어요 (시험에서 바꿔 끼워요) */
  readonly drafts?: DraftStore;
  /** 한국어 기획서를 일본어로 번역할 때 기다리는 시간 (없으면 40초. 넘으면 한국어 그대로 남겨요) */
  readonly translateTimeoutMs?: number;
  /** 시험에서 시계를 바꿔 끼워요 */
  readonly now?: () => number;
}

/** 기업용 화면: 대상 기획서와 근거 보고서를 읽어요 (접속 코드). 없으면 그 주소는 503 이에요 */
export interface CompanyDeps {
  readonly reader: CompanyReader;
  /** 접속 코드. 요청은 `Authorization: Bearer <코드>` 로 보내요 */
  readonly accessCode: string;
  /** 시험에서 시계를 바꿔 끼워요 */
  readonly now?: () => number;
}

/** 운영팀의 응모 목록 (구글 스프레드시트가 한 시간마다 읽어요). 이름 · 메일이 들어 있어요. 없으면 그 주소는 503 이에요 */
export interface AdminEntriesDeps {
  readonly reader: AdminEntriesReader;
  /** 관리자 API 토큰 (ADMIN_API_TOKEN). 요청은 `Authorization: Bearer <토큰>` 으로 보내요 */
  readonly adminToken: string;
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
  readonly kikakushoPublic?: KikakushoPublicDeps;
  readonly company?: CompanyDeps;
  readonly adminEntries?: AdminEntriesDeps;
}

export const MAX_PAGE_SIZE = 50;
export const DEFAULT_PAGE_SIZE = 20;
/** 너무 깊은 쪽수는 받지 않아요 (DB 를 오래 붙잡는 요청을 막아요) */
export const MAX_OFFSET = 10_000;

/** 한마디 요청의 본문 (한마디 3000자 + 테마 100자. 일본어는 한 글자에 3바이트 — 접기 전의 줄바꿈 · 빈칸까지 넉넉히) */
export const MAX_KIKAKUSHO_BODY_BYTES = 32 * 1024;
/** 공개 주소는 한마디(3000자)만 받아요 */
export const MAX_PUBLIC_KIKAKUSHO_BODY_BYTES = 32 * 1024;
/** 앱 · 웹의 버튼이 부르는 공개 주소 */
export const PUBLIC_KIKAKUSHO_PATH = "/v1/kikakusho";
/** 확인한 기획서(초안)를 응모로 남기는 주소 (웹의 「この内容で応募する」) */
export const PUBLIC_KIKAKUSHO_CONFIRM_PATH = "/v1/kikakusho/confirm";
/** 확정 요청의 본문: 초안 번호 + 본인이 고친 칸(6칸 × 3000자까지) */
export const MAX_CONFIRM_BODY_BYTES = 64 * 1024;
/** 기업용 화면이 부르는 주소 (목록 · /:id 상세) */
export const COMPANY_KIKAKUSHO_PATH = "/v1/company/kikakusho";
/** 접속 코드를 틀린 횟수가 15분에 이만큼이면, 그 15분이 끝날 때까지 모두 막아요 (코드를 맞혀 보는 것을 늦춰요) */
export const COMPANY_MAX_FAILURES = 20;
const COMPANY_FAILURE_WINDOW_MS = 15 * 60 * 1000;
/** 운영팀의 응모 목록 (구글 스프레드시트 → apps/api/sheets/quest-entries.gs) */
export const ADMIN_ENTRIES_PATH = "/v1/admin/quest/entries";
/** 관리자 토큰을 틀린 횟수가 15분에 이만큼이면, 그 15분이 끝날 때까지 응모 목록을 모두 막아요 */
export const ADMIN_MAX_FAILURES = 20;
const ADMIN_FAILURE_WINDOW_MS = 15 * 60 * 1000;
/** 관리자 주소는 브라우저(CORS)에 열지 않아요 — 명령줄 · 서버(Apps Script)에서만 불러요 */
const ADMIN_PATH_PREFIX = "/v1/admin/";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** 응모를 남길 때 번역을 기다리는 시간. 웹은 90초까지 기다려요 (KIKAKUSHO_TIMEOUT_MS) */
const TRANSLATE_TIMEOUT_MS = 40_000;

/** 정한 시간 안에 끝나지 않으면 TimeoutError 로 멈춰요 (원래 일은 뒤에서 끝나도 결과를 쓰지 않아요) */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const error = new Error(`timed out after ${ms}ms`);
      error.name = "TimeoutError";
      reject(error);
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

type ErrorCode =
  | "invalid_request"
  | "not_found"
  | "unavailable"
  | "internal"
  | "unauthorized"
  | "login_required"
  | "rate_limited"
  | "upstream_error"
  | "draft_expired"
  | "invalid_edit";

/** 공개 주소에서 어느 한도에 걸렸는지 (웹이 알맞은 안내를 골라요) */
export type LimitScope = "user" | "hourly" | "daily";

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

/** 정해진 길이(windowMs)마다 다시 세는 단순한 제한. wait() 가 0 이면 하나 더 쓸 수 있고, 아니면 다시 해도 되는 때까지의 초 */
function createWindowLimiter(limit: number, windowMs: number, now: () => number) {
  let windowStart = now();
  let used = 0;
  const roll = (t: number) => {
    if (t - windowStart >= windowMs) {
      windowStart = t;
      used = 0;
    }
  };
  return {
    wait(): number {
      const t = now();
      roll(t);
      return used >= limit ? Math.max(1, Math.ceil((windowStart + windowMs - t) / 1000)) : 0;
    },
    take(): void {
      roll(now());
      used += 1;
    },
  };
}

/** 한 시간 단위로 세는 단순한 제한. 0 이면 통과(하나 씀), 아니면 다시 해도 되는 때까지의 초 */
function createHourlyLimiter(limit: number, now: () => number) {
  const window = createWindowLimiter(limit, HOUR_MS, now);
  return {
    take(): number {
      const wait = window.wait();
      if (wait > 0) return wait;
      window.take();
      return 0;
    },
  };
}

/** 열쇠(IP)마다 따로 세는 제한. 끝난 창은 지워서 메모리가 끝없이 늘지 않게 해요 */
function createKeyedLimiter(limit: number, windowMs: number, now: () => number, maxKeys = 10_000) {
  const windows = new Map<string, { start: number; used: number }>();
  return {
    wait(key: string): number {
      const t = now();
      const w = windows.get(key);
      if (w === undefined || t - w.start >= windowMs) return 0;
      return w.used >= limit ? Math.max(1, Math.ceil((w.start + windowMs - t) / 1000)) : 0;
    },
    take(key: string): void {
      const t = now();
      let w = windows.get(key);
      if (w === undefined || t - w.start >= windowMs) {
        if (windows.size >= maxKeys) {
          for (const [k, old] of windows) if (t - old.start >= windowMs) windows.delete(k);
          // 그래도 가득하면 처음부터 세요 (모두 합친 한도가 비용의 상한을 지켜요)
          if (windows.size >= maxKeys) windows.clear();
        }
        w = { start: t, used: 0 };
        windows.set(key, w);
      }
      w.used += 1;
    },
  };
}

/** 본문을 JSON 객체로 읽어요. 아니면 400 응답 */
async function readJsonObject(c: Context): Promise<Record<string, unknown> | Response> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(errorBody("invalid_request", "body must be JSON"), 400);
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) return c.json(errorBody("invalid_request", "body must be a JSON object"), 400);
  return body as Record<string, unknown>;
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
  // 브라우저에는 읽기(GET)와, 웹의 「企画書にする」 · 「この内容で応募する」 버튼이 부르는 공개 주소의 POST 만 열어요.
  // 머리말은 Content-Type 과 Authorization(Google 로그인의 ID 토큰 · 기업용 화면의 접속 코드)만 받고, 쿠키는 받지 않아요.
  // 관리자 주소(/v1/admin/…: 기획서 AI · 응모 목록)는 브라우저가 아닌 곳 — 명령줄 · 서버 — 에서 부르는 주소라 CORS 머리말을 붙이지 않아요
  app.use(
    cors({
      origin: (origin, c) => (!c.req.path.startsWith(ADMIN_PATH_PREFIX) && corsOrigins.includes(origin) ? origin : null),
      allowMethods: (_origin, c) =>
        c.req.path === PUBLIC_KIKAKUSHO_PATH || c.req.path === PUBLIC_KIKAKUSHO_CONFIRM_PATH ? ["GET", "POST", "OPTIONS"] : ["GET", "HEAD", "OPTIONS"],
      allowHeaders: ["Content-Type", "Authorization"],
      // 횟수 한도(429)의 「다시 해도 되는 때」를 웹이 읽을 수 있게 (기본으로는 브라우저가 이 머리말을 가려요)
      exposeHeaders: ["Retry-After"],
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

      const body = await readJsonObject(c);
      if (body instanceof Response) return body;
      let request;
      try {
        request = checkKikakushoRequest(body);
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

  // 한마디 → 기획서 (공개: 웹의 「企画書にする」 버튼). Google 로그인한 사람이면 누구나 부르니까
  // - Google 의 ID 토큰(Authorization: Bearer)을 확인하고, 이름(프로필 이름 그대로) · 메일만 써요. 그 밖의 것은 받지 않아요
  // - 테마는 서버가 정하고 한마디(3000자까지)만 받아요 → AI 에 가는 글은 「테마 + 한마디」뿐
  // - 답은 Structured Outputs 의 6칸 모양으로만 와요 (normalize 가 칸 길이를 자르고, 대상이 아니면 칸을 비워요)
  // - 같은 사람 · 한 시간 · 하루 횟수를 세서, 하루 비용의 상한을 지켜요
  // - 만든 기획서는 퀘스트 응모로 남겨요 (db/quest.sql). 서버 기록에는 한마디 · 결과 · 이름 · 메일을 남기지 않아요
  // - preview: true 면 대상(ok)인 기획서는 아직 남기지 않고 초안 번호를 돌려줘요 → 응모자가 확인하고
  //   「この内容で応募する」(POST /v1/kikakusho/confirm)를 누르면 그때 남겨요. 대상이 아니면 지금처럼 바로 남기고 다시 쓰도록 안내해요
  const open = deps.kikakushoPublic;
  const openNow = open?.now ?? Date.now;
  const drafts = open ? (open.drafts ?? createDraftStore(openNow)) : null;
  const openLimiters = open
    ? {
        user: createKeyedLimiter(open.limits.perUserHourly, HOUR_MS, openNow),
        hourly: createWindowLimiter(open.limits.hourly, HOUR_MS, openNow),
        daily: createWindowLimiter(open.limits.daily, DAY_MS, openNow),
      }
    : null;

  // 지금 버튼을 쓸 수 있는지 · 테마 · Google 로그인 버튼에 쓸 클라이언트 ID (AI 를 부르지 않아요)
  // editMaxLength: 확인 화면에서 칸을 고칠 수 있는 서버라는 표시 (한 칸의 글자 수). 웹은 이게 있을 때만 「直す」를 보여요
  app.get(PUBLIC_KIKAKUSHO_PATH, (c) =>
    c.json({
      enabled: open !== undefined,
      theme: open?.theme ?? null,
      maxLength: MAX_HITOKOTO_LENGTH,
      editMaxLength: MAX_EDIT_LENGTH,
      login: "google",
      googleClientId: open?.googleClientId ?? null,
    }),
  );

  app.post(
    PUBLIC_KIKAKUSHO_PATH,
    bodyLimit({ maxSize: MAX_PUBLIC_KIKAKUSHO_BODY_BYTES, onError: (c) => c.json(errorBody("invalid_request", "request body is too large"), 413) }),
    async (c) => {
      if (!open || !openLimiters) return c.json(errorBody("unavailable", "kikakusho is turned off"), 503);

      // 로그인 확인 (본문을 읽기 전에)
      let user: GoogleUser;
      try {
        user = await open.verifier.verify(bearerToken(c.req.header("Authorization")) ?? "");
      } catch (error) {
        if (!(error instanceof GoogleAuthError)) throw error;
        c.header("WWW-Authenticate", 'Bearer realm="kikakusho"');
        return c.json({ error: { code: "login_required", message: "sign in with Google first", reason: error.reason } }, 401);
      }

      const body = await readJsonObject(c);
      if (body instanceof Response) return body;
      // 확인 화면이 있는 웹은 preview: true 를 보내요 (옛 웹 · 앱은 보내지 않아요 → 지금처럼 바로 남겨요)
      const preview = body.preview === true;
      let request;
      try {
        // 테마는 요청에서 받지 않아요
        // lang: 웹의 화면 언어. 한국어(ko)면 기획서를 한국어로 만들고, 응모로 남길 때 심사용으로 일본어로 번역해요
        request = checkKikakushoRequest({ hitokoto: body.hitokoto, theme: open.theme, lang: body.lang });
      } catch (error) {
        if (error instanceof KikakushoInputError) return c.json(errorBody("invalid_request", error.message), 400);
        throw error;
      }

      // 셋 다 남아 있을 때만 하나씩 써요 (한 곳에서 막히면 다른 곳의 횟수는 줄지 않아요)
      const checks: readonly (readonly [LimitScope, number])[] = [
        ["user", openLimiters.user.wait(user.sub)],
        ["hourly", openLimiters.hourly.wait()],
        ["daily", openLimiters.daily.wait()],
      ];
      const blocked = checks.find(([, wait]) => wait > 0);
      if (blocked) {
        const [scope, wait] = blocked;
        log({ at: new Date().toISOString(), msg: "kikakusho_public_limited", scope });
        c.header("Retry-After", String(wait));
        return c.json({ error: { code: "rate_limited", message: "too many requests; try again later", scope, retryAfter: wait } }, 429);
      }
      openLimiters.user.take(user.sub);
      openLimiters.hourly.take();
      openLimiters.daily.take();

      const started = Date.now();
      let result;
      try {
        result = await generateKikakusho(request, open.model);
      } catch (error) {
        if (error instanceof KikakushoModelError || error instanceof KikakushoUpstreamError) {
          log({ at: new Date().toISOString(), level: "error", msg: "kikakusho_public failed", error: error.name, upstreamStatus: error instanceof KikakushoUpstreamError ? error.status : null });
          return c.json(errorBody("upstream_error", "the AI could not make a kikakusho; try again later"), 502);
        }
        throw error;
      }

      const k = result.kikakusho;
      const plainText = renderPlainText(result.hitokoto, k, SELF_AI_NOTE);
      const content: DraftContent = {
        theme: open.theme,
        hitokoto: result.hitokoto,
        kikakusho: k,
        plainText,
        rulesVersion: result.rulesVersion,
        ...(result.lang === "ko" ? { lang: "ko" as const } : {}),
      };
      // 확인 화면이 있으면: 대상(ok)인 기획서는 초안으로 맡아 두고, 응모자가 「この内容で応募する」를 누를 때 남겨요
      // 초안을 맡기지 못하면(DB 가 잠깐 안 됨) 예전처럼 바로 응모로 남겨요 → 웹은 확인 화면 없이 「応募完了」를 보여요
      let draft: Draft | null = null;
      if (preview && drafts && k.eligibility === "ok") {
        try {
          draft = await drafts.put(user.sub, content);
        } catch (error) {
          log({ at: new Date().toISOString(), level: "error", msg: "kikakusho_draft_failed", error: error instanceof Error ? error.name : "unknown" });
        }
      }
      // 그 밖에는 바로 응모로 남겨요. 남기지 못해도 기획서는 돌려주고, 웹이 「記録できませんでした」를 알려요
      let recorded = false;
      if (draft === null) {
        recorded = await saveEntry({ entrant: user, ...content });
      }

      log({
        at: new Date(started).toISOString(),
        msg: "kikakusho_public",
        eligibility: k.eligibility,
        warnings: k.warnings,
        recorded,
        draft: draft !== null,
        model: result.model,
        rulesVersion: result.rulesVersion,
        inputTokens: result.usage.inputTokens,
        outputTokens: result.usage.outputTokens,
        cacheReadTokens: result.usage.cacheReadTokens,
        ms: Date.now() - started,
      });
      return c.json({
        kikakusho: {
          eligibility: k.eligibility,
          // AI 가 답하지 않았을 때의 이유(운영팀에게 하는 말)는 싣지 않아요 — 웹이 알맞은 안내를 보여요
          reason: k.warnings.includes("refused") ? "" : k.reason,
          fields: k.fields,
          questions: k.questions,
          warnings: k.warnings,
        },
        hitokoto: result.hitokoto,
        maskedInInput: result.maskedInInput,
        plainText,
        theme: open.theme,
        rulesVersion: result.rulesVersion,
        lang: result.lang,
        recorded,
        // 확인 전의 초안: 이 번호로 POST /v1/kikakusho/confirm 을 부르면 응모가 돼요
        ...(draft !== null ? { draft: { id: draft.id, expiresAt: new Date(draft.expiresAt).toISOString() } } : {}),
      });
    },
  );

  // 「この内容で応募する」: 확인한 초안을 응모로 남겨요 (AI 를 다시 부르지 않아요)
  // - 같은 Google 계정만 쓸 수 있어요. 없거나 · 지났거나 · 다른 사람의 번호면 모두 410 draft_expired (웹이 다시 만들도록 안내)
  // - fields(본인이 고친 칸, 한 칸 3000자까지)가 있으면 그 칸을 바꿔서 남겨요 (kikakusho/edits.ts). 틀리면 400 invalid_edit
  // - 남기지 못하면 초안은 그대로 두고 503 → 웹에서 다시 누를 수 있어요. 남긴 뒤에는 초안을 지워요 (두 번 남지 않아요)
  app.post(
    PUBLIC_KIKAKUSHO_CONFIRM_PATH,
    bodyLimit({ maxSize: MAX_CONFIRM_BODY_BYTES, onError: (c) => c.json(errorBody("invalid_request", "request body is too large"), 413) }),
    async (c) => {
      if (!open || !drafts) return c.json(errorBody("unavailable", "kikakusho is turned off"), 503);

      let user: GoogleUser;
      try {
        user = await open.verifier.verify(bearerToken(c.req.header("Authorization")) ?? "");
      } catch (error) {
        if (!(error instanceof GoogleAuthError)) throw error;
        c.header("WWW-Authenticate", 'Bearer realm="kikakusho"');
        return c.json({ error: { code: "login_required", message: "sign in with Google first", reason: error.reason } }, 401);
      }

      const body = await readJsonObject(c);
      if (body instanceof Response) return body;
      const id = body.draftId;
      if (typeof id !== "string" || !DRAFT_ID_PATTERN.test(id)) return c.json(errorBody("invalid_request", "draftId is required"), 400);
      let edits;
      try {
        edits = parseEdits(body.fields);
      } catch (error) {
        if (error instanceof KikakushoEditError) return c.json(errorBody("invalid_edit", error.message), 400);
        throw error;
      }

      let found: DraftLookup;
      try {
        found = await drafts.find(id, user.sub);
      } catch (error) {
        // 초안을 읽지 못했어요 (DB 가 잠깐 안 됨) → 초안은 그대로라 다시 누르면 돼요
        log({ at: new Date().toISOString(), level: "error", msg: "kikakusho_confirm", result: "draft_read_failed", error: error instanceof Error ? error.name : "unknown" });
        return c.json(errorBody("unavailable", "the kikakusho could not be read; try again"), 503);
      }
      if (found.kind !== "ok") {
        log({ at: new Date().toISOString(), msg: "kikakusho_confirm", result: found.kind });
        return c.json(errorBody("draft_expired", "this kikakusho is no longer kept; make it again"), 410);
      }

      // 고친 칸이 있으면 그 칸을 바꾸고, 복사용 글도 다시 만들어요 (마지막 한 줄은 「本人が直したもの」)
      const draft = found.draft.content;
      const applied = applyEdits(draft.kikakusho, edits);
      const content =
        applied.edited.length === 0
          ? draft
          : { ...draft, kikakusho: applied.kikakusho, plainText: renderPlainText(draft.hitokoto, applied.kikakusho, SELF_EDITED_NOTE) };

      const recorded = await saveEntry({ entrant: user, ...content });
      // 기록에는 고친 칸의 수만 (글은 남기지 않아요)
      log({ at: new Date().toISOString(), msg: "kikakusho_confirm", result: recorded ? "recorded" : "save_failed", eligibility: content.kikakusho.eligibility, edited: applied.edited.length });
      if (!recorded) return c.json(errorBody("unavailable", "the entry could not be recorded; try again"), 503);
      // 응모는 남았어요. 초안을 지우지 못해도 60분 뒤에는 못 쓰고, 다음에 치워요
      await drafts.remove(id).catch((error: unknown) =>
        log({ at: new Date().toISOString(), level: "error", msg: "kikakusho_draft_remove_failed", error: error instanceof Error ? error.name : "unknown" }),
      );
      // 응모된 기획서 (고친 칸 · 다시 본 경고 · 복사용 글). 웹은 이것으로 「応募完了」 화면을 그려요
      return c.json({
        recorded: true,
        edited: applied.edited,
        kikakusho: { eligibility: content.kikakusho.eligibility, fields: content.kikakusho.fields, warnings: content.kikakusho.warnings },
        plainText: content.plainText,
      });
    },
  );

  /**
   * 한국어 화면에서 만든 기획서는 심사용으로 일본어로 번역해서 남겨요 (한국어 원문은 source 에 함께).
   * 번역하지 못하면(시간 초과 · AI 오류) 한국어 그대로 남기고 translationFailed 를 붙여요 → 응모는 막지 않아요
   */
  async function forRecord(entry: QuestEntry): Promise<QuestEntry> {
    if (!open || entry.lang !== "ko") return entry;
    const started = Date.now();
    try {
      const translation = await withTimeout(translateKikakusho(entry.hitokoto, entry.kikakusho, open.model), open.translateTimeoutMs ?? TRANSLATE_TIMEOUT_MS);
      log({
        at: new Date(started).toISOString(),
        msg: "kikakusho_translate",
        result: "ok",
        model: translation.model,
        inputTokens: translation.usage.inputTokens,
        outputTokens: translation.usage.outputTokens,
        ms: Date.now() - started,
      });
      return { ...entry, kikakusho: withTranslation(entry.hitokoto, entry.kikakusho, translation) };
    } catch (error) {
      log({ at: new Date().toISOString(), level: "error", msg: "kikakusho_translate", result: "failed", error: error instanceof Error ? error.name : "unknown", ms: Date.now() - started });
      return { ...entry, kikakusho: withoutTranslation(entry.kikakusho) };
    }
  }

  /** 응모로 남겨요. 남겼으면 근거 보고서의 일꾼을 깨워요. 실패는 기록에만 남기고 false */
  async function saveEntry(input: QuestEntry): Promise<boolean> {
    if (!open) return false;
    const entry = await forRecord(input);
    try {
      await open.entries.save(entry);
    } catch (error) {
      log({ at: new Date().toISOString(), level: "error", msg: "quest entry save failed", error: error instanceof Error ? error.name : "unknown" });
      return false;
    }
    if (open.onRecorded) {
      // 근거 보고서는 응모자에게 보여 주지 않아요: 일꾼만 깨우고, 응답은 그대로예요
      try {
        open.onRecorded({ eligibility: entry.kikakusho.eligibility });
      } catch (error) {
        log({ at: new Date().toISOString(), level: "error", msg: "onRecorded failed", error: error instanceof Error ? error.name : "unknown" });
      }
    }
    return true;
  }

  // 기업용 화면: 대상(ok) 기획서와 근거 보고서 (접속 코드 = Authorization: Bearer)
  // - 응모자의 이름 · 메일은 보내지 않아요 (응모자는 「A1B2C3」 같은 표시로만 구별해요)
  // - 접속 코드를 틀린 횟수가 많으면 잠시 모두 막아요. 기록에는 코드 · 내용을 남기지 않아요
  const company = deps.company;
  const companyFailures = createWindowLimiter(COMPANY_MAX_FAILURES, COMPANY_FAILURE_WINDOW_MS, company?.now ?? Date.now);
  const companyGate = (c: Context): Response | null => {
    if (!company) return c.json(errorBody("unavailable", "company access is not configured"), 503);
    const wait = companyFailures.wait();
    if (wait > 0) {
      c.header("Retry-After", String(wait));
      return c.json({ error: { code: "rate_limited", message: "too many wrong access codes; try again later", retryAfter: wait } }, 429);
    }
    if (!bearerMatches(c.req.header("Authorization"), company.accessCode)) {
      companyFailures.take();
      log({ at: new Date().toISOString(), msg: "company_auth_failed" });
      c.header("WWW-Authenticate", 'Bearer realm="company"');
      return c.json(errorBody("unauthorized", "a valid company access code is required"), 401);
    }
    return null;
  };

  app.get(COMPANY_KIKAKUSHO_PATH, async (c) => {
    const denied = companyGate(c);
    if (denied || !company) return denied ?? c.json(errorBody("unavailable", "company access is not configured"), 503);
    const limit = intParam(c.req.query("limit"), DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE);
    const offset = intParam(c.req.query("offset"), 0, 0, MAX_OFFSET);
    if (limit === null) return c.json(errorBody("invalid_request", `limit must be an integer from 1 to ${MAX_PAGE_SIZE}`), 400);
    if (offset === null) return c.json(errorBody("invalid_request", `offset must be an integer from 0 to ${MAX_OFFSET}`), 400);
    const page = await company.reader.list({ limit, offset });
    return c.json({ items: page.items, limit, offset, hasMore: page.hasMore, counts: page.counts });
  });

  app.get(`${COMPANY_KIKAKUSHO_PATH}/:id`, async (c) => {
    const denied = companyGate(c);
    if (denied || !company) return denied ?? c.json(errorBody("unavailable", "company access is not configured"), 503);
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(errorBody("invalid_request", "id must be a UUID"), 400);
    const entry = await company.reader.get(id.toLowerCase());
    if (entry === null) return c.json(errorBody("not_found", "kikakusho not found"), 404);
    return c.json(entry);
  });

  // 운영팀의 응모 목록 (관리자 토큰 = Authorization: Bearer). 구글 스프레드시트(Apps Script)가 한 시간마다 읽어요
  // - 이름 · 메일이 들어 있어요: 입상 연락 · 상품 안내에만 써요. 서버 기록에는 건수만 남기고, 토큰을 틀린 횟수가 많으면 잠시 모두 막아요
  // - 시트에 그대로 붙이는 표(columns · rows)로 돌려줘요 (adminEntries.ts)
  const adminEntries = deps.adminEntries;
  const adminNow = adminEntries?.now ?? Date.now;
  const adminFailures = createWindowLimiter(ADMIN_MAX_FAILURES, ADMIN_FAILURE_WINDOW_MS, adminNow);
  app.get(ADMIN_ENTRIES_PATH, async (c) => {
    if (!adminEntries) return c.json(errorBody("unavailable", "entry export is not configured"), 503);
    const wait = adminFailures.wait();
    if (wait > 0) {
      c.header("Retry-After", String(wait));
      return c.json({ error: { code: "rate_limited", message: "too many wrong admin tokens; try again later", retryAfter: wait } }, 429);
    }
    if (!bearerMatches(c.req.header("Authorization"), adminEntries.adminToken)) {
      adminFailures.take();
      log({ at: new Date().toISOString(), msg: "admin_auth_failed", path: ADMIN_ENTRIES_PATH });
      c.header("WWW-Authenticate", 'Bearer realm="admin"');
      return c.json(errorBody("unauthorized", "a valid admin token is required"), 401);
    }
    const page = await adminEntries.reader.list(MAX_EXPORT_ROWS);
    const table = buildEntriesTable(page, { now: new Date(adminNow()) });
    log({ at: new Date().toISOString(), msg: "admin_entries", rows: table.rows.length, total: table.total, inPeriod: table.inPeriod });
    return c.json(table);
  });

  app.notFound((c) => c.json(errorBody("not_found", "no such route"), 404));

  // 예상하지 못한 오류: 자세한 내용은 기록에만 남기고, 응답에는 싣지 않아요
  app.onError((error, c) => {
    log({ at: new Date().toISOString(), level: "error", msg: "unhandled error", path: c.req.path, error: error instanceof Error ? `${error.name}: ${error.message}` : "unknown" });
    return c.json(errorBody("internal", "internal error"), 500);
  });

  return app;
}
