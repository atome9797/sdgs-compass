import { describe, expect, it } from "vitest";
import { ConfigError } from "../config";
import { DEFAULT_KIKAKUSHO_MODEL, DEFAULT_PUBLIC_LIMITS, DEFAULT_RESEARCH, loadKikakushoConfig } from "./config";
import { DEFAULT_RESEARCH_MODEL } from "./research";
import { DEFAULT_THEME } from "./rules";

// 시험의 키 · 토큰은 가짜 값이에요
const TOKEN = "0123456789abcdef0123456789abcdef";
const COMPANY_CODE = "company-code-0123456789abcdef";
const RESEARCH_DEFAULTS = { enabled: true, model: DEFAULT_RESEARCH_MODEL, effort: "max", ...DEFAULT_RESEARCH };

describe("loadKikakushoConfig", () => {
  it("아무것도 없으면 AI 는 꺼진 채(키 · 토큰 null)로 기본값", () => {
    expect(loadKikakushoConfig({})).toEqual({
      apiKey: null,
      model: DEFAULT_KIKAKUSHO_MODEL,
      effort: "medium",
      adminToken: null,
      hourlyLimit: 60,
      publicEnabled: false,
      publicTheme: DEFAULT_THEME,
      publicLimits: DEFAULT_PUBLIC_LIMITS,
      googleClientId: null,
      research: RESEARCH_DEFAULTS,
      companyAccessCode: null,
    });
  });

  it("값을 주면 그 값을 써요", () => {
    expect(loadKikakushoConfig({ ANTHROPIC_API_KEY: " test-key ", ADMIN_API_TOKEN: TOKEN, KIKAKUSHO_MODEL: "claude-haiku-5-5", KIKAKUSHO_EFFORT: "low", KIKAKUSHO_HOURLY_LIMIT: "10" })).toEqual({
      apiKey: "test-key",
      model: "claude-haiku-5-5",
      effort: "low",
      adminToken: TOKEN,
      hourlyLimit: 10,
      publicEnabled: false,
      publicTheme: DEFAULT_THEME,
      publicLimits: DEFAULT_PUBLIC_LIMITS,
      googleClientId: null,
      research: RESEARCH_DEFAULTS,
      companyAccessCode: null,
    });
  });

  it("공개 주소: KIKAKUSHO_PUBLIC=on 이면 켜지고, 테마 · 횟수를 바꿀 수 있어요", () => {
    const config = loadKikakushoConfig({
      KIKAKUSHO_PUBLIC: "on",
      KIKAKUSHO_PUBLIC_THEME: " 学食の食べ残しを減らすには？ ",
      KIKAKUSHO_PUBLIC_PER_USER_HOURLY: "5",
      GOOGLE_CLIENT_ID: " 1234567890-abcdefghij.apps.googleusercontent.com ",
      KIKAKUSHO_PUBLIC_HOURLY_LIMIT: "30",
      KIKAKUSHO_PUBLIC_DAILY_LIMIT: "100",
    });
    expect(config.publicEnabled).toBe(true);
    expect(config.publicTheme).toBe("学食の食べ残しを減らすには？");
    expect(config.publicLimits).toEqual({ perUserHourly: 5, hourly: 30, daily: 100 });
    expect(config.googleClientId).toBe("1234567890-abcdefghij.apps.googleusercontent.com");
    expect(loadKikakushoConfig({ KIKAKUSHO_PUBLIC: "OFF" }).publicEnabled).toBe(false);
    expect(loadKikakushoConfig({ KIKAKUSHO_PUBLIC: "" }).publicEnabled).toBe(false);
  });

  it("공개 주소의 값이 틀리면 멈춰요", () => {
    expect(() => loadKikakushoConfig({ KIKAKUSHO_PUBLIC: "yes" })).toThrow(ConfigError);
    expect(() => loadKikakushoConfig({ KIKAKUSHO_PUBLIC_THEME: "あ".repeat(101) })).toThrow(ConfigError);
    expect(() => loadKikakushoConfig({ KIKAKUSHO_PUBLIC_THEME: "一行目\n二行目" })).toThrow(ConfigError);
    expect(() => loadKikakushoConfig({ KIKAKUSHO_PUBLIC_PER_USER_HOURLY: "0" })).toThrow(ConfigError);
    expect(() => loadKikakushoConfig({ GOOGLE_CLIENT_ID: "my-client" })).toThrow(ConfigError);
    expect(() => loadKikakushoConfig({ GOOGLE_CLIENT_ID: "123-abc.apps.googleusercontent.com.evil.example" })).toThrow(ConfigError);
    expect(() => loadKikakushoConfig({ KIKAKUSHO_PUBLIC_HOURLY_LIMIT: "1001" })).toThrow(ConfigError);
    expect(() => loadKikakushoConfig({ KIKAKUSHO_PUBLIC_DAILY_LIMIT: "-1" })).toThrow(ConfigError);
  });

  it("근거 보고서: 기본은 켜짐 · Opus · max · 하루 30건, 끄거나 바꿀 수 있어요", () => {
    expect(loadKikakushoConfig({}).research).toEqual({ enabled: true, model: "claude-opus-5-5", effort: "max", dailyLimit: 30, maxSearches: 8, settleMinutes: 10 });
    const config = loadKikakushoConfig({
      KIKAKUSHO_RESEARCH: "off",
      KIKAKUSHO_RESEARCH_MODEL: "claude-sonnet-5-5",
      KIKAKUSHO_RESEARCH_EFFORT: "xhigh",
      KIKAKUSHO_RESEARCH_DAILY_LIMIT: "5",
      KIKAKUSHO_RESEARCH_MAX_SEARCHES: "4",
      KIKAKUSHO_RESEARCH_SETTLE_MINUTES: "0",
    });
    expect(config.research).toEqual({ enabled: false, model: "claude-sonnet-5-5", effort: "xhigh", dailyLimit: 5, maxSearches: 4, settleMinutes: 0 });
    for (const bad of [
      { KIKAKUSHO_RESEARCH: "maybe" },
      { KIKAKUSHO_RESEARCH_MODEL: "gpt-x" },
      { KIKAKUSHO_RESEARCH_EFFORT: "ultra" },
      { KIKAKUSHO_RESEARCH_DAILY_LIMIT: "0" },
      { KIKAKUSHO_RESEARCH_MAX_SEARCHES: "21" },
      { KIKAKUSHO_RESEARCH_SETTLE_MINUTES: "121" },
    ]) {
      expect(() => loadKikakushoConfig(bad)).toThrow(ConfigError);
    }
  });

  it("기업용 화면의 접속 코드: 24자 이상, 빈칸 없이. 오류 문장에 코드를 싣지 않아요", () => {
    expect(loadKikakushoConfig({ COMPANY_ACCESS_CODE: ` ${COMPANY_CODE} ` }).companyAccessCode).toBe(COMPANY_CODE);
    expect(loadKikakushoConfig({ COMPANY_ACCESS_CODE: "" }).companyAccessCode).toBeNull();
    for (const bad of ["short-code", "has space in the middle of it!!"]) {
      try {
        loadKikakushoConfig({ COMPANY_ACCESS_CODE: bad });
        expect.unreachable();
      } catch (error) {
        expect(error).toBeInstanceOf(ConfigError);
        expect((error as Error).message).not.toContain(bad);
      }
    }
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
