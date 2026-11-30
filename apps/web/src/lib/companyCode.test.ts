import { describe, expect, it } from "vitest";
import { clearCompanyCode, formatJst, loadCompanyCode, saveCompanyCode } from "./companyCode";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
}

describe("접속 코드 (이 탭에서만)", () => {
  it("저장 → 읽기 → 지우기, 빈칸이 들어간 값은 읽지 않아요", () => {
    const storage = memoryStorage();
    expect(loadCompanyCode(storage)).toBeNull();
    saveCompanyCode(storage, "company-code-0123456789abcdef");
    expect(loadCompanyCode(storage)).toBe("company-code-0123456789abcdef");
    clearCompanyCode(storage);
    expect(loadCompanyCode(storage)).toBeNull();
    storage.setItem("sdgs-compass:company-code:v1", "two words");
    expect(loadCompanyCode(storage)).toBeNull();
  });

  it("저장소가 없거나 막혀 있어도 던지지 않아요", () => {
    const blocked = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {
        throw new Error("SecurityError");
      },
    };
    expect(loadCompanyCode(blocked)).toBeNull();
    expect(() => saveCompanyCode(blocked, "x")).not.toThrow();
    expect(() => clearCompanyCode(blocked)).not.toThrow();
    expect(loadCompanyCode(null)).toBeNull();
  });
});

describe("formatJst", () => {
  it("일본 시간으로 (날짜가 넘어가는 때도)", () => {
    expect(formatJst("2026-11-30T04:05:00.000Z")).toBe("2026/11/30 13:05");
    expect(formatJst("2026-12-03T15:30:00Z")).toBe("2026/12/04 00:30");
    expect(formatJst(null)).toBe("");
    expect(formatJst("nope")).toBe("");
  });
});
