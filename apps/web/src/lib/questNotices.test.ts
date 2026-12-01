// 퀘스트 응모 확인 메시지: 새것부터 · 20건까지 · 읽음 · 모양이 틀린 저장값 · 저장소가 막힌 브라우저 · 일본 시간 표시
import { describe, expect, it } from "vitest";
import { MAX_NOTICES, QUEST_NOTICES_KEY, addNotice, formatSubmittedAt, loadNotices, markNoticeRead, parseNotices } from "./questNotices";

function memoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    raw: () => map.get(QUEST_NOTICES_KEY) ?? null,
  };
}

const notice = (id: string, submittedAt: string) => ({ id, questId: "hitokoto-quest-01", submittedAt, hitokoto: `ひとこと ${id}`, summary: `まとめ ${id}` });

describe("questNotices", () => {
  it("남기면 읽지 않음으로 맨 앞에, 새것부터", () => {
    const storage = memoryStorage();
    addNotice(storage, notice("a", "2026-12-01T02:00:00.000Z"));
    const list = addNotice(storage, notice("b", "2026-12-01T03:00:00.000Z"));
    expect(list.map((item) => item.id)).toEqual(["b", "a"]);
    expect(list.every((item) => !item.read)).toBe(true);
    expect(loadNotices(storage)).toEqual(list);
    // 이름 · 메일 · 토큰 같은 것은 남기지 않아요 (남기는 칸이 정해져 있어요)
    expect(Object.keys(JSON.parse(storage.raw() ?? "[]")[0]).sort()).toEqual(["hitokoto", "id", "questId", "read", "submittedAt", "summary"]);
  });

  it(`${MAX_NOTICES}건까지만 남겨요`, () => {
    const storage = memoryStorage();
    for (let i = 0; i < MAX_NOTICES + 5; i += 1) addNotice(storage, notice(`n${i}`, new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString()));
    const list = loadNotices(storage);
    expect(list).toHaveLength(MAX_NOTICES);
    expect(list[0].id).toBe(`n${MAX_NOTICES + 4}`);
  });

  it("읽음으로 바꿔요 (없는 id · 이미 읽은 것은 그대로)", () => {
    const storage = memoryStorage();
    addNotice(storage, notice("a", "2026-12-01T02:00:00.000Z"));
    expect(markNoticeRead(storage, "a")[0].read).toBe(true);
    expect(loadNotices(storage)[0].read).toBe(true);
    const before = storage.raw();
    markNoticeRead(storage, "a");
    markNoticeRead(storage, "zzz");
    expect(storage.raw()).toBe(before);
  });

  it("모양이 틀린 저장값은 버리고, 막힌 저장소에서도 던지지 않아요", () => {
    expect(parseNotices("not json")).toEqual([]);
    expect(parseNotices(JSON.stringify({ id: "a" }))).toEqual([]);
    expect(parseNotices(JSON.stringify([{ id: "a", questId: "q", submittedAt: "x", hitokoto: "h", summary: "s" }, notice("b", "2026-12-01T00:00:00.000Z")])).map((item) => item.id)).toEqual(["b"]);
    expect(parseNotices(JSON.stringify([{ ...notice("c", "2026-12-01T00:00:00.000Z"), hitokoto: "あ".repeat(1000) }]))[0].hitokoto).toHaveLength(400);
    const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(loadNotices(broken)).toEqual([]);
    expect(() => addNotice(broken, notice("a", "2026-12-01T00:00:00.000Z"))).not.toThrow();
    expect(loadNotices(null)).toEqual([]);
  });

  it("응모 시각은 일본 시간으로 「12/1（火）11:55」", () => {
    expect(formatSubmittedAt("2026-12-01T02:55:00.000Z", "ja")).toBe("12/1（火）11:55");
    expect(formatSubmittedAt("2026-12-01T02:55:00.000Z", "ko")).toBe("12/1(화) 11:55");
    // 일본 시간으로 날짜가 바뀌는 때 (UTC 15:30 = 다음 날 0:30)
    expect(formatSubmittedAt("2026-12-03T15:30:00.000Z", "ja")).toBe("12/4（金）00:30");
    expect(formatSubmittedAt("nope", "ja")).toBe("");
  });
});
