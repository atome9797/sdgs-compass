// 근거 보고서의 일꾼: 차례 · 하루 한도 · 고쳐 쓴 옛 기획서 건너뛰기 · 실패와 다시 하기 · 멈추기 (가짜 시계 · 메모리 저장소 · 가짜 AI)
import { describe, expect, it } from "vitest";
import { KikakushoUpstreamError } from "./kikakusho/generate";
import { normalizeKikakusho } from "./kikakusho/normalize";
import type { ResearchModel, ResearchModelResult } from "./kikakusho/research";
import { EXAMPLE_NO_METHOD, EXAMPLE_OK } from "./kikakusho/rules";
import { createResearchRunner, JOB_TIMEOUT_MS } from "./researchRunner";
import { createMemoryResearchStore } from "./researchStore";

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const T0 = Date.parse("2026-12-01T00:00:00Z");
const OK = normalizeKikakusho(JSON.parse(JSON.stringify(EXAMPLE_OK)));
const NO_METHOD = normalizeKikakusho(JSON.parse(JSON.stringify(EXAMPLE_NO_METHOD)));

function fakeClock() {
  let t = T0;
  let seq = 0;
  const pending: { at: number; fn: () => void; id: number }[] = [];
  const flush = async () => {
    for (let i = 0; i < 5; i += 1) await new Promise<void>((resolve) => setImmediate(resolve));
  };
  return {
    now: () => t,
    timers: {
      setTimeout(fn: () => void, ms: number) {
        seq += 1;
        pending.push({ at: t + ms, fn, id: seq });
        return seq;
      },
      clearTimeout(id: unknown) {
        const index = pending.findIndex((timer) => timer.id === id);
        if (index >= 0) pending.splice(index, 1);
      },
    },
    flush,
    /** ms 만큼 시간을 보내며, 그 사이의 타이머를 차례로 불러요 */
    async advance(ms: number) {
      const end = t + ms;
      for (;;) {
        await flush();
        pending.sort((a, b) => a.at - b.at);
        const next = pending[0];
        if (!next || next.at > end) break;
        pending.shift();
        t = Math.max(t, next.at);
        next.fn();
      }
      t = end;
      await flush();
    },
    /** 남은 타이머가 몇 ms 뒤인지 */
    delays: () => pending.map((timer) => timer.at - t).sort((a, b) => a - b),
  };
}

type Step = { readonly ok: Partial<ResearchModelResult> } | { readonly error: unknown } | "hang";

/** 부를 때마다 steps 를 하나씩 써요 (없으면 성공). hang = 멈출 때(signal)까지 기다려요 */
function fakeModel(steps: Step[] = []): ResearchModel & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    research({ user }, signal) {
      calls.push(user);
      const step = steps.shift() ?? { ok: {} };
      if (step === "hang") {
        return new Promise((_resolve, reject) => signal?.addEventListener("abort", () => reject(new KikakushoUpstreamError("aborted", null))));
      }
      if ("error" in step) return Promise.reject(step.error);
      return Promise.resolve({
        blocks: [{ type: "search" }, { type: "text", text: "根拠の強さ：ふつう\n## 要点\n- 調べた", citations: [{ url: "https://www.env.go.jp/a", title: "環境省" }] }],
        stopReason: "end_turn",
        model: "claude-opus-5-5",
        usage: { inputTokens: 1000, outputTokens: 200, searches: 2 },
        ...step.ok,
      });
    },
  };
}

function setup(options: { dailyLimit?: number; settleMinutes?: number; steps?: Step[] } = {}) {
  const clock = fakeClock();
  const store = createMemoryResearchStore({ now: clock.now });
  const model = fakeModel(options.steps);
  const logs: Record<string, unknown>[] = [];
  const runner = createResearchRunner({
    store,
    model,
    settings: { dailyLimit: options.dailyLimit ?? 30, settleMinutes: options.settleMinutes ?? 10 },
    effort: "max",
    log: (entry) => logs.push({ ...entry }),
    now: clock.now,
    timers: clock.timers,
  });
  let n = 0;
  const add = (entrantId: string, minutesAgo: number, kikakusho = OK) => {
    n += 1;
    const id = `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
    store.entries.push({ id, entrantId, createdAt: new Date(clock.now() - minutesAgo * MIN), theme: "テーマ", hitokoto: `ひとこと${n}`, kikakusho });
    return id;
  };
  return { clock, store, model, logs, runner, add };
}

describe("research runner", () => {
  it("차례가 된 ok 기획서를 한 건씩 조사해서 남기고, 기록에는 내용을 남기지 않아요", async () => {
    const { clock, store, model, logs, runner, add } = setup();
    const a = add("entrant-a", 30);
    const b = add("entrant-b", 20);
    add("entrant-c", 15, NO_METHOD);
    runner.start();
    await clock.flush();
    await runner.settled();

    expect(model.calls).toHaveLength(2);
    expect(store.rows.get(a)?.status).toBe("done");
    expect(store.rows.get(b)?.status).toBe("done");
    expect(store.rows.get(a)?.done).toMatchObject({ strength: "medium", effort: "max", searches: 2, report: "根拠の強さ：ふつう\n## 要点\n- 調べた[1]" });
    expect(store.rows.size).toBe(2);
    const logText = JSON.stringify(logs);
    expect(logText).not.toContain("ひとこと");
    expect(logText).not.toContain("調べた");
    expect(logs.filter((entry) => entry.status === "done")).toHaveLength(2);
    // 기다리는 것이 없으니 타이머도 없어요 (DB 를 깨우지 않아요)
    expect(clock.delays()).toEqual([]);
  });

  it("들어오고 settle 분이 지나야 조사하고, 그 사이에 같은 사람이 고쳐 쓰면 새 것만 조사해요", async () => {
    const { clock, store, model, runner, add } = setup({ settleMinutes: 10 });
    const first = add("entrant-a", 0);
    runner.wake();
    await runner.settled();
    expect(model.calls).toHaveLength(0);
    expect(clock.delays()).toEqual([10 * MIN]);

    await clock.advance(3 * MIN);
    const second = add("entrant-a", 0);
    runner.wake();
    await runner.settled();

    await clock.advance(7 * MIN);
    await runner.settled();
    expect(store.rows.get(first)).toMatchObject({ status: "skipped", error: "superseded" });
    expect(model.calls).toHaveLength(0);

    await clock.advance(3 * MIN);
    await runner.settled();
    expect(store.rows.get(second)?.status).toBe("done");
    expect(model.calls).toEqual([expect.stringContaining("ひとこと2")]);
  });

  it("하루 한도에 닿으면 24시간 창에서 한 건이 빠질 때까지 쉬어요", async () => {
    const { clock, store, logs, runner, add } = setup({ dailyLimit: 1 });
    const a = add("entrant-a", 60);
    const b = add("entrant-b", 50);
    runner.start();
    await clock.flush();
    await runner.settled();
    expect(store.rows.get(a)?.status).toBe("done");
    expect(store.rows.has(b)).toBe(false);
    expect(logs.some((entry) => entry.status === "daily_limit")).toBe(true);
    expect(clock.delays()).toEqual([6 * HOUR]);

    await clock.advance(24 * HOUR);
    await runner.settled();
    expect(store.rows.get(b)?.status).toBe("done");
  });

  it("과부하(529)는 15분 뒤에 다시 하고, 3번째에도 안 되면 failed", async () => {
    const overloaded = { error: new KikakushoUpstreamError("overloaded", 529) };
    const { clock, store, runner, add } = setup({ steps: [overloaded, overloaded, overloaded] });
    const a = add("entrant-a", 60);
    runner.start();
    await clock.flush();
    await runner.settled();
    expect(store.rows.get(a)).toMatchObject({ status: "queued", attempts: 1, error: "upstream_529" });

    await clock.advance(15 * MIN);
    await runner.settled();
    expect(store.rows.get(a)).toMatchObject({ status: "queued", attempts: 2 });

    await clock.advance(30 * MIN);
    await runner.settled();
    expect(store.rows.get(a)).toMatchObject({ status: "failed", attempts: 3, error: "upstream_529" });
  });

  it("거절(refusal)은 다시 하지 않아요", async () => {
    const { clock, store, model, runner, add } = setup({ steps: [{ ok: { stopReason: "refusal", blocks: [] } }] });
    const a = add("entrant-a", 60);
    runner.start();
    await clock.flush();
    await runner.settled();
    expect(store.rows.get(a)).toMatchObject({ status: "failed", error: "refusal" });
    await clock.advance(2 * HOUR);
    expect(model.calls).toHaveLength(1);
  });

  it("4xx(크레디트 · 키 · 설정)이면 다음 건으로 넘어가지 않고 1시간 쉬어요", async () => {
    const { clock, store, model, logs, runner, add } = setup({ steps: [{ error: new KikakushoUpstreamError("bad request", 400) }] });
    const a = add("entrant-a", 60);
    const b = add("entrant-b", 50);
    runner.start();
    await clock.flush();
    await runner.settled();
    expect(model.calls).toHaveLength(1);
    expect(store.rows.get(a)).toMatchObject({ status: "queued", error: "upstream_400" });
    expect(store.rows.has(b)).toBe(false);
    expect(logs.some((entry) => entry.level === "error" && String(entry.msg).includes("paused"))).toBe(true);

    await clock.advance(HOUR);
    await runner.settled();
    expect(store.rows.get(a)?.status).toBe("done");
    expect(store.rows.get(b)?.status).toBe("done");
  });

  it("한 건이 20분을 넘으면 멈추고 나중에 다시 해요", async () => {
    const { clock, store, runner, add } = setup({ steps: ["hang"] });
    const a = add("entrant-a", 60);
    runner.start();
    await clock.flush();
    await clock.advance(JOB_TIMEOUT_MS);
    await runner.settled();
    expect(store.rows.get(a)).toMatchObject({ status: "queued", attempts: 1, error: "timeout" });
  });

  it("stop(): 하던 것을 멈추고, 그 건은 세지 않고 다시 차례를 기다려요", async () => {
    const { clock, store, runner, add } = setup({ steps: ["hang"] });
    const a = add("entrant-a", 60);
    runner.start();
    await clock.flush();
    expect(store.rows.get(a)?.status).toBe("running");
    await runner.stop();
    expect(store.rows.get(a)).toMatchObject({ status: "queued", attempts: 0 });
    expect(clock.delays()).toEqual([]);
  });

  it("DB 에 닿지 않으면 5분 뒤에 다시 살펴봐요", async () => {
    const clock = fakeClock();
    const store = createMemoryResearchStore({ now: clock.now, failing: true });
    const logs: Record<string, unknown>[] = [];
    const runner = createResearchRunner({ store, model: fakeModel(), settings: { dailyLimit: 30, settleMinutes: 10 }, effort: "max", log: (e) => logs.push({ ...e }), now: clock.now, timers: clock.timers });
    runner.start();
    await clock.flush();
    await runner.settled();
    expect(logs).toEqual([expect.objectContaining({ level: "error", msg: "research queue error" })]);
    expect(clock.delays()).toEqual([5 * MIN]);
  });
});
