import { describe, expect, it } from "vitest";
import { DRAFT_ID_PATTERN, DRAFT_TTL_MS, type DraftContent, createDraftStore } from "./drafts";
import { EXAMPLE_OK } from "./rules";
import type { Kikakusho } from "./normalize";

// 한마디 · 사람은 모두 가짜 값이에요
function content(hitokoto: string): DraftContent {
  return { theme: "テーマ", hitokoto, kikakusho: EXAMPLE_OK as unknown as Kikakusho, plainText: `【ひとこと】${hitokoto}`, rulesVersion: "test" };
}

describe("createDraftStore", () => {
  it("맡긴 사람만 찾을 수 있고, 지우기 전까지는 몇 번이든 찾아요", async () => {
    const store = createDraftStore(() => 1000);
    const draft = await store.put("sub-a", content("A"));
    expect(draft.id).toMatch(DRAFT_ID_PATTERN);
    expect(draft.expiresAt).toBe(1000 + DRAFT_TTL_MS);
    expect(await store.find(draft.id, "sub-a")).toEqual({ kind: "ok", draft });
    expect((await store.find(draft.id, "sub-a")).kind).toBe("ok");
    // 다른 사람 · 없는 번호는 같은 답 (있는지 알려 주지 않아요)
    expect(await store.find(draft.id, "sub-b")).toEqual({ kind: "missing" });
    expect(await store.find("AAAAAAAAAAAAAAAAAAAAAA", "sub-a")).toEqual({ kind: "missing" });
    await store.remove(draft.id);
    expect(await store.find(draft.id, "sub-a")).toEqual({ kind: "missing" });
    expect(store.size).toBe(0);
  });

  it("한 사람에 하나: 새로 맡기면 앞의 초안은 못 써요. 다른 사람의 초안은 그대로", async () => {
    const store = createDraftStore(() => 0);
    const first = await store.put("sub-a", content("A1"));
    const other = await store.put("sub-b", content("B"));
    const second = await store.put("sub-a", content("A2"));
    expect(second.id).not.toBe(first.id);
    expect((await store.find(first.id, "sub-a")).kind).toBe("missing");
    expect((await store.find(second.id, "sub-a")).kind).toBe("ok");
    expect((await store.find(other.id, "sub-b")).kind).toBe("ok");
    expect(store.size).toBe(2);
  });

  it("60분이 지나면 expired 이고 지워져요. 새로 맡길 때 지난 것들도 치워요", async () => {
    let now = 0;
    const store = createDraftStore(() => now);
    const a = await store.put("sub-a", content("A"));
    await store.put("sub-b", content("B"));
    now = DRAFT_TTL_MS - 1;
    expect((await store.find(a.id, "sub-a")).kind).toBe("ok");
    now = DRAFT_TTL_MS;
    expect(await store.find(a.id, "sub-a")).toEqual({ kind: "expired" });
    expect(await store.find(a.id, "sub-a")).toEqual({ kind: "missing" });
    await store.put("sub-c", content("C"));
    expect(store.size).toBe(1);
  });

  it("최대 개수를 넘으면 가장 오래된 초안부터 지워요", async () => {
    const store = createDraftStore(() => 0, { max: 2 });
    const a = await store.put("sub-a", content("A"));
    const b = await store.put("sub-b", content("B"));
    const c = await store.put("sub-c", content("C"));
    expect(store.size).toBe(2);
    expect((await store.find(a.id, "sub-a")).kind).toBe("missing");
    expect((await store.find(b.id, "sub-b")).kind).toBe("ok");
    expect((await store.find(c.id, "sub-c")).kind).toBe("ok");
  });

  it("번호는 맞혀 볼 수 없는 난수예요 (128비트 · 겹치지 않아요)", async () => {
    const store = createDraftStore(() => 0, { max: 10_000 });
    const ids = new Set<string>();
    for (let i = 0; i < 500; i += 1) ids.add((await store.put(`sub-${i}`, content("A"))).id);
    expect(ids.size).toBe(500);
    for (const id of ids) expect(Buffer.from(id, "base64url")).toHaveLength(16);
  });
});
