import { describe, expect, it } from "vitest";
import { clearLogin, decodeIdToken, isFresh, loadLogin, saveLogin } from "./googleLogin";

// 토큰 · 이름 · 메일은 모두 가짜 값이에요 (서명 부분도 가짜 — 확인은 서버가 해요)
function fakeToken(payload: Record<string, unknown>): string {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "RS256", typ: "JWT" })}.${encode(payload)}.c2lnbmF0dXJl`;
}

const NOW = Date.UTC(2026, 10, 30, 9, 0, 0);
const EXP = Math.floor(NOW / 1000) + 3000;

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
}

describe("decodeIdToken", () => {
  it("이름(일본어도) · 메일 · 만료를 꺼내요", () => {
    expect(decodeIdToken(fakeToken({ name: "テスト 太郎", email: "tester@example.com", exp: EXP }))).toEqual({ name: "テスト 太郎", email: "tester@example.com", exp: EXP });
  });

  it("이름이 없으면 메일의 @ 앞", () => {
    expect(decodeIdToken(fakeToken({ email: "tester@example.com", exp: EXP }))?.name).toBe("tester");
  });

  it("모양이 틀리면 null", () => {
    expect(decodeIdToken("")).toBeNull();
    expect(decodeIdToken("a.b")).toBeNull();
    expect(decodeIdToken("a.b+c.d")).toBeNull();
    expect(decodeIdToken(`x.${Buffer.from("not json").toString("base64url")}.y`)).toBeNull();
    expect(decodeIdToken(fakeToken({ name: "x", exp: EXP }))).toBeNull();
    expect(decodeIdToken(fakeToken({ email: "tester@example.com" }))).toBeNull();
  });
});

describe("로그인 기억 (이 탭에서만)", () => {
  it("만료 1분 전까지만 써요", () => {
    const profile = { name: "a", email: "a@example.com", exp: EXP };
    expect(isFresh(profile, NOW)).toBe(true);
    expect(isFresh(profile, (EXP - 30) * 1000)).toBe(false);
  });

  it("저장 → 불러오기 → 지나면 지워요 → 로그아웃", () => {
    const storage = memoryStorage();
    const token = fakeToken({ name: "テスト 太郎", email: "tester@example.com", exp: EXP });
    expect(loadLogin(storage, NOW)).toBeNull();
    saveLogin(storage, token);
    expect(loadLogin(storage, NOW)).toEqual({ token, profile: { name: "テスト 太郎", email: "tester@example.com", exp: EXP } });
    expect(loadLogin(storage, EXP * 1000)).toBeNull();
    expect(storage.map.size).toBe(0);
    saveLogin(storage, token);
    clearLogin(storage);
    expect(loadLogin(storage, NOW)).toBeNull();
    expect(loadLogin(null, NOW)).toBeNull();
  });
});
