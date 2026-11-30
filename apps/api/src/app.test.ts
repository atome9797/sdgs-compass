import type { Challenge } from "@sdgs-compass/core/domain";
import { describe, expect, it } from "vitest";
import { DEFAULT_PAGE_SIZE, MAX_OFFSET, MAX_PAGE_SIZE, createApp } from "./app";
import { type ApiRepo, createMemoryRepo } from "./repo";

// 가상의 과제예요 (실제 기업·과제가 아니에요)
function challenge(n: number, over: Partial<Challenge> = {}): Challenge {
  const id = `e0000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
  return {
    id,
    companyId: "e0000000-0000-0000-0000-0000000000d1",
    title: { ja: `テスト課題 ${n}`, ko: `시험 과제 ${n}` },
    summary: "要約",
    background: "",
    mission: "",
    deliverables: [],
    sdgIds: [14],
    skills: ["design"],
    prizeYen: 0,
    rewards: [],
    participation: "both",
    impactPoints: 120,
    opensOn: "2026-11-01",
    closesOn: `2026-12-${String(10 + n).padStart(2, "0")}`,
    status: "open",
    applicants: 0,
    hue: 200,
    ...over,
  };
}

const ORIGIN = "https://app.example";

function setup(options: { challenges?: Challenge[]; healthy?: boolean; repo?: ApiRepo } = {}) {
  const logs: Record<string, unknown>[] = [];
  const repo = options.repo ?? createMemoryRepo(options.challenges ?? [challenge(1), challenge(2), challenge(3)], { healthy: options.healthy });
  const app = createApp({ repo, corsOrigins: [ORIGIN], log: (entry) => logs.push({ ...entry }) });
  return { app, logs };
}

describe("상태 확인", () => {
  it("/healthz 는 DB 를 보지 않고 200", async () => {
    const { app } = setup({ healthy: false });
    const res = await app.request("/healthz");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });

  it("/readyz 는 DB 에 닿으면 200, 아니면 503 (이유는 응답에 싣지 않아요)", async () => {
    expect((await setup().app.request("/readyz")).status).toBe(200);
    const res = await setup({ healthy: false }).app.request("/readyz");
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: "unavailable" });
  });
});

describe("GET /v1/challenges", () => {
  it("공개된 과제를 쪽 단위로 돌려줘요", async () => {
    const { app } = setup();
    const res = await app.request("/v1/challenges?limit=2");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/^application\/json/);
    const body = (await res.json()) as { items: Challenge[]; limit: number; offset: number; hasMore: boolean };
    expect(body.items.map((item) => item.id)).toEqual([challenge(1).id, challenge(2).id]);
    expect(body).toMatchObject({ limit: 2, offset: 0, hasMore: true });

    const next = (await (await app.request("/v1/challenges?limit=2&offset=2")).json()) as { items: Challenge[]; hasMore: boolean };
    expect(next.items.map((item) => item.id)).toEqual([challenge(3).id]);
    expect(next.hasMore).toBe(false);
  });

  it("모집 중 → 심사 중 → 종료 순, 같은 상태에서는 마감이 가까운 순", async () => {
    const { app } = setup({ challenges: [challenge(1, { status: "closed" }), challenge(2, { status: "judging" }), challenge(3), challenge(4, { closesOn: "2026-12-01" })] });
    const body = (await (await app.request("/v1/challenges")).json()) as { items: Challenge[]; limit: number };
    expect(body.items.map((item) => item.id)).toEqual([challenge(4).id, challenge(3).id, challenge(2).id, challenge(1).id]);
    expect(body.limit).toBe(DEFAULT_PAGE_SIZE);
  });

  it.each([`limit=0`, `limit=${MAX_PAGE_SIZE + 1}`, "limit=abc", "limit=-1", "limit=1.5", "limit=", `offset=${MAX_OFFSET + 1}`, "offset=-1", "offset=x"])("?%s 는 400", async (query) => {
    const res = await setup().app.request(`/v1/challenges?${query}`);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("invalid_request");
  });

  it("가장 큰 쪽 크기와 가장 깊은 위치는 받아요", async () => {
    expect((await setup().app.request(`/v1/challenges?limit=${MAX_PAGE_SIZE}&offset=${MAX_OFFSET}`)).status).toBe(200);
  });
});

describe("GET /v1/challenges/:id", () => {
  it("있으면 그 과제, 없으면 404, UUID 가 아니면 400", async () => {
    const { app } = setup();
    const found = await app.request(`/v1/challenges/${challenge(2).id}`);
    expect(found.status).toBe(200);
    expect(await found.json()).toEqual(challenge(2));

    const upper = await app.request(`/v1/challenges/${challenge(2).id.toUpperCase()}`);
    expect(upper.status).toBe(200);

    expect((await app.request("/v1/challenges/e0000000-0000-0000-0000-000000000999")).status).toBe(404);
    for (const bad of ["1", "ch-plastic", "e0000000-0000-0000-0000-00000000000g", "%27%20OR%201=1"]) {
      expect((await app.request(`/v1/challenges/${bad}`)).status, bad).toBe(400);
    }
  });
});

describe("오류와 머리말", () => {
  it("없는 주소는 JSON 404", async () => {
    const res = await setup().app.request("/v1/nope");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: "not_found", message: "no such route" } });
  });

  it("쓰는 요청(POST 등)은 아직 받지 않아요", async () => {
    const res = await setup().app.request("/v1/challenges", { method: "POST", body: "{}" });
    expect(res.status).toBe(404);
  });

  it("예상하지 못한 오류는 500, 자세한 내용은 기록에만 남겨요", async () => {
    const repo: ApiRepo = {
      ping: async () => {},
      listChallenges: async () => {
        throw new Error("connection to 10.0.0.5 failed: password authentication failed");
      },
      getChallenge: async () => null,
    };
    const { app, logs } = setup({ repo });
    const res = await app.request("/v1/challenges");
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: { code: "internal", message: "internal error" } });
    expect(text).not.toContain("10.0.0.5");
    expect(logs.some((entry) => entry.level === "error" && String(entry.error).includes("password authentication failed"))).toBe(true);
  });

  it("모든 응답에 nosniff · no-referrer · no-store", async () => {
    for (const path of ["/healthz", "/v1/challenges", "/v1/nope"]) {
      const res = await setup().app.request(path);
      expect(res.headers.get("x-content-type-options"), path).toBe("nosniff");
      expect(res.headers.get("referrer-policy"), path).toBe("no-referrer");
      expect(res.headers.get("cache-control"), path).toBe("no-store");
    }
  });

  it("허용한 주소에만 CORS 머리말을 붙여요", async () => {
    const { app } = setup();
    const allowed = await app.request("/v1/challenges", { headers: { Origin: ORIGIN } });
    expect(allowed.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(allowed.headers.get("access-control-allow-credentials")).toBeNull();

    const other = await app.request("/v1/challenges", { headers: { Origin: "https://evil.example" } });
    expect(other.status).toBe(200);
    expect(other.headers.get("access-control-allow-origin")).toBeNull();

    const preflight = await app.request("/v1/challenges", { method: "OPTIONS", headers: { Origin: ORIGIN, "Access-Control-Request-Method": "GET" } });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-methods")).toBe("GET,HEAD,OPTIONS");
  });

  it("기록에는 경로만 남기고 ? 뒤는 남기지 않아요", async () => {
    const { app, logs } = setup();
    await app.request("/v1/challenges?limit=2&secret=abc");
    const entry = logs.find((item) => item.path === "/v1/challenges");
    expect(entry).toMatchObject({ method: "GET", status: 200 });
    expect(JSON.stringify(logs)).not.toContain("secret");
  });
});
