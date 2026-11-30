// 근거 보고서를 한 건씩 차례로 만드는 일꾼 (API 서버 프로세스 안에서 돌아요).
// - 할 것이 없으면 쉬다가, 다음 차례가 오는 때에 한 번만 깨어나요. DB 를 계속 부르지 않아요 (쉬고 있는 Neon 을 깨우지 않게)
// - 새 기획서가 들어오면 wake() — 차례(들어오고 settle 분 뒤)는 DB 가 정해요
// - 한 번에 한 건. 한 건은 최대 20분 (넘으면 멈추고 나중에 다시). AI 를 기다리는 동안 DB 연결은 쥐고 있지 않아요
// - 실패하면 15분 × 몇 번째 뒤에 다시 (3번까지). 거절(refusal)은 다시 하지 않아요
// - API 가 4xx(키 · 크레디트 · 설정 문제)로 답하면 다음 건으로 넘어가지 않고 1시간 쉬어요 (줄 선 기획서를 모두 실패로 만들지 않게)
// - 서버를 끌 때 stop(): 하던 것을 멈추고 그 건은 다시 차례를 기다려요
// 기록에는 기획서 · 보고서의 내용을 남기지 않고, 종류 · 횟수 · 토큰 수만 남겨요.
import { KikakushoUpstreamError } from "./kikakusho/generate";
import { type ResearchModel, ResearchOutputError, researchKikakusho } from "./kikakusho/research";
import { MAX_ATTEMPTS, type ResearchDone, type ResearchJob, type ResearchSettings, type ResearchStore } from "./researchStore";

export interface Timers {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export interface ResearchRunnerOptions {
  readonly store: ResearchStore;
  readonly model: ResearchModel;
  readonly settings: ResearchSettings;
  /** 보고서와 함께 남기는 effort */
  readonly effort: string;
  readonly log?: (entry: Readonly<Record<string, unknown>>) => void;
  /** 시험에서 시계 · 타이머를 바꿔 끼워요 */
  readonly now?: () => number;
  readonly timers?: Timers;
  /** 한 건의 시간 제한 */
  readonly jobTimeoutMs?: number;
}

export interface ResearchRunner {
  /** 지금 한 번 살펴봐요 (서버가 뜰 때) */
  start(): void;
  /** 새 기획서가 들어왔어요: 다음 차례를 다시 살펴봐요 */
  wake(): void;
  /** 하던 것을 멈추고, 그 건은 다시 차례를 기다리게 해요 */
  stop(): Promise<void>;
  /** 시험용: 지금 돌고 있는 일이 끝날 때까지 기다려요 */
  settled(): Promise<void>;
}

export const JOB_TIMEOUT_MS = 20 * 60 * 1000;
const MIN_DELAY_MS = 5_000;
/** 쉬는 시간이 아무리 길어도 6시간마다 한 번은 살펴봐요 */
const MAX_DELAY_MS = 6 * 60 * 60 * 1000;
/** DB 에 닿지 않을 때 */
const ERROR_DELAY_MS = 5 * 60 * 1000;
/** 다시 하기 전에 쉬는 시간 = 15분 × 몇 번째 */
const RETRY_BASE_MS = 15 * 60 * 1000;
/** API 가 4xx 로 답했을 때 쉬는 시간 */
const PAUSE_MS = 60 * 60 * 1000;

type Failure = { readonly kind: string; readonly action: "retry" | "fail" | "pause" };

function classify(error: unknown, timedOut: boolean): Failure {
  if (timedOut) return { kind: "timeout", action: "retry" };
  if (error instanceof ResearchOutputError) return { kind: error.kind, action: error.kind === "refusal" ? "fail" : "retry" };
  if (error instanceof KikakushoUpstreamError) {
    const status = error.status;
    if (status === null) return { kind: "upstream_network", action: "retry" };
    if (status === 408 || status === 409 || status === 429 || status >= 500) return { kind: `upstream_${status}`, action: "retry" };
    return { kind: `upstream_${status}`, action: "pause" };
  }
  return { kind: "unknown", action: "retry" };
}

const defaultTimers: Timers = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export function createResearchRunner(options: ResearchRunnerOptions): ResearchRunner {
  const { store, model, settings, effort } = options;
  const log = options.log ?? (() => {});
  const now = options.now ?? Date.now;
  const timers = options.timers ?? defaultTimers;
  const jobTimeoutMs = options.jobTimeoutMs ?? JOB_TIMEOUT_MS;
  const at = () => new Date(now()).toISOString();

  let timer: unknown = null;
  let timerAt = Number.POSITIVE_INFINITY;
  let running: Promise<void> | null = null;
  let again = false;
  let stopped = false;
  let current: AbortController | null = null;

  /** at(ms) 에 깨어나요. 이미 더 이른 예약이 있으면 그대로 둬요 */
  function schedule(when: number): void {
    if (stopped) return;
    const delay = Math.min(MAX_DELAY_MS, Math.max(MIN_DELAY_MS, when - now()));
    const target = now() + delay;
    if (timer !== null && timerAt <= target) return;
    if (timer !== null) timers.clearTimeout(timer);
    timerAt = target;
    timer = timers.setTimeout(() => {
      timer = null;
      timerAt = Number.POSITIVE_INFINITY;
      kick();
    }, delay);
  }

  function kick(): void {
    if (stopped) return;
    if (running) {
      // 돌고 있는 동안 들어온 부름은, 끝난 뒤 한 번 더 살펴봐요
      again = true;
      return;
    }
    again = false;
    running = drain().finally(() => {
      running = null;
      if (again && !stopped) kick();
    });
  }

  async function finishWithRetry(entryId: string, done: ResearchDone): Promise<void> {
    // 보고서를 다 만들고 남기지 못하면 다시 조사하게 돼요(비용) — 몇 번 더 해 봐요
    for (let attempt = 1; ; attempt += 1) {
      try {
        await store.finish(entryId, done);
        return;
      } catch (error) {
        if (attempt >= 3) throw error;
        await new Promise<void>((resolve) => timers.setTimeout(resolve, 2_000 * attempt));
      }
    }
  }

  /** 한 건. 쉬어야 하면 다시 살펴볼 때(ms)를 돌려줘요 */
  async function run(job: ResearchJob): Promise<number | null> {
    const controller = new AbortController();
    current = controller;
    let timedOut = false;
    const timeout = timers.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, jobTimeoutMs);
    const started = now();
    try {
      const result = await researchKikakusho({ theme: job.theme, hitokoto: job.hitokoto, kikakusho: job.kikakusho }, model, controller.signal);
      await finishWithRetry(job.entryId, {
        report: result.report,
        sources: result.sources,
        strength: result.strength,
        model: result.model,
        effort,
        searches: result.usage.searches,
        inputTokens: result.usage.inputTokens,
        outputTokens: result.usage.outputTokens,
      });
      log({
        at: at(),
        msg: "research",
        status: "done",
        attempts: job.attempts,
        strength: result.strength,
        sources: result.sources.length,
        searches: result.usage.searches,
        inputTokens: result.usage.inputTokens,
        outputTokens: result.usage.outputTokens,
        model: result.model,
        effort,
        ms: now() - started,
      });
      return null;
    } catch (error) {
      if (stopped) {
        await store.release(job.entryId).catch(() => {});
        log({ at: at(), msg: "research", status: "released" });
        return null;
      }
      const failure = classify(error, timedOut);
      const canRetry = failure.action !== "fail" && job.attempts < MAX_ATTEMPTS;
      if (failure.action === "pause") {
        // 키 · 크레디트 · 설정 문제일 수 있어요: 다음 건으로 넘어가지 않고 1시간 쉬어요 (줄 선 기획서를 모두 실패로 만들지 않게)
        const retryAt = canRetry ? new Date(now() + PAUSE_MS) : null;
        await store.fail(job.entryId, failure.kind, retryAt);
        log({ at: at(), level: "error", msg: "research paused: the API answered 4xx (check the API key, credit and settings)", error: failure.kind, attempts: job.attempts, retry: retryAt !== null });
        return now() + PAUSE_MS;
      }
      const retryAt = canRetry ? new Date(now() + RETRY_BASE_MS * job.attempts) : null;
      await store.fail(job.entryId, failure.kind, retryAt);
      log({ at: at(), level: "error", msg: "research failed", error: failure.kind, attempts: job.attempts, retry: retryAt !== null, ms: now() - started });
      return null;
    } finally {
      timers.clearTimeout(timeout);
      current = null;
    }
  }

  async function drain(): Promise<void> {
    try {
      for (;;) {
        if (stopped) return;
        const claim = await store.claimNext(settings);
        if (claim.kind === "job") {
          if (stopped) {
            // 꺼내는 사이에 서버를 끄기 시작했어요: 조사하지 않고 되돌려요
            await store.release(claim.job.entryId).catch(() => {});
            return;
          }
          const pauseUntil = await run(claim.job);
          if (pauseUntil !== null) {
            schedule(pauseUntil);
            return;
          }
          continue;
        }
        if (claim.kind === "capped") {
          log({ at: at(), msg: "research", status: "daily_limit", dailyLimit: settings.dailyLimit, nextAt: claim.nextAt.toISOString() });
          schedule(claim.nextAt.getTime());
          return;
        }
        // 할 것이 없어요: 다음 차례가 있으면 그때, 없으면 새 기획서가 깨울 때까지 쉬어요
        if (claim.nextAt !== null) schedule(claim.nextAt.getTime());
        return;
      }
    } catch (error) {
      log({ at: at(), level: "error", msg: "research queue error", error: error instanceof Error ? error.name : "unknown" });
      schedule(now() + ERROR_DELAY_MS);
    }
  }

  return {
    start: kick,
    wake: kick,
    async stop() {
      stopped = true;
      if (timer !== null) timers.clearTimeout(timer);
      timer = null;
      current?.abort();
      await running;
    },
    async settled() {
      while (running) await running;
    },
  };
}
