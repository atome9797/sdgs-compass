import { describe, expect, it } from "vitest";
import { ConfigError } from "../config";
import { DEFAULT_KIKAKUSHO_MODEL, loadKikakushoConfig } from "./config";

// 시험의 키 · 토큰은 가짜 값이에요
const TOKEN = "0123456789abcdef0123456789abcdef";

describe("loadKikakushoConfig", () => {
  it("아무것도 없으면 AI 는 꺼진 채(키 · 토큰 null)로 기본값", () => {
    expect(loadKikakushoConfig({})).toEqual({ apiKey: null, model: DEFAULT_KIKAKUSHO_MODEL, effort: "medium", adminToken: null, hourlyLimit: 60 });
  });

  it("값을 주면 그 값을 써요", () => {
    expect(loadKikakushoConfig({ ANTHROPIC_API_KEY: " test-key ", ADMIN_API_TOKEN: TOKEN, KIKAKUSHO_MODEL: "claude-haiku-5-5", KIKAKUSHO_EFFORT: "low", KIKAKUSHO_HOURLY_LIMIT: "10" })).toEqual({
      apiKey: "test-key",
      model: "claude-haiku-5-5",
      effort: "low",
      adminToken: TOKEN,
      hourlyLimit: 10,
    });
  });

  it("틀린 값이면 멈춰요", () => {
    expect(() => loadKikakushoConfig({ KIKAKUSHO_MODEL: "gpt-x" })).toThrow(ConfigError);
    expect(() => loadKikakushoConfig({ KIKAKUSHO_EFFORT: "max" })).toThrow(ConfigError);
    expect(() => loadKikakushoConfig({ ADMIN_API_TOKEN: "short" })).toThrow(ConfigError);
    expect(() => loadKikakushoConfig({ KIKAKUSHO_HOURLY_LIMIT: "0" })).toThrow(ConfigError);
    expect(() => loadKikakushoConfig({ KIKAKUSHO_HOURLY_LIMIT: "abc" })).toThrow(ConfigError);
    expect(() => loadKikakushoConfig({ ANTHROPIC_API_KEY: "two words" })).toThrow(ConfigError);
  });

  it("오류 문장에 비밀값을 싣지 않아요", () => {
    const secret = "secret-key with-space";
    try {
      loadKikakushoConfig({ ANTHROPIC_API_KEY: secret });
      expect.unreachable();
    } catch (error) {
      expect((error as Error).message).not.toContain("secret-key");
    }
  });
});
