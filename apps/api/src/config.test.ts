import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig, parseCorsOrigins } from "./config";

const DB = "postgres://user:secret-password@127.0.0.1:5432/sdgs_compass";

describe("loadConfig", () => {
  it("기본값: 개발 환경, 127.0.0.1:8787, CORS 없음", () => {
    expect(loadConfig({ DATABASE_URL: DB })).toEqual({
      env: "development",
      host: "127.0.0.1",
      port: 8787,
      databaseUrl: DB,
      corsOrigins: [],
      statementTimeoutMs: 5000,
      poolMax: 5,
    });
  });

  it("값을 주면 그 값을 써요", () => {
    const config = loadConfig({ NODE_ENV: "production", HOST: "0.0.0.0", PORT: "3000", DATABASE_URL: DB, CORS_ORIGINS: "https://a.example, https://b.example", DB_STATEMENT_TIMEOUT_MS: "2000", DB_POOL_MAX: "10" });
    expect(config).toMatchObject({ env: "production", host: "0.0.0.0", port: 3000, corsOrigins: ["https://a.example", "https://b.example"], statementTimeoutMs: 2000, poolMax: 10 });
  });

  it("DATABASE_URL 이 없거나 postgres 주소가 아니면 멈춰요", () => {
    expect(() => loadConfig({})).toThrow(ConfigError);
    expect(() => loadConfig({ DATABASE_URL: "   " })).toThrow(ConfigError);
    expect(() => loadConfig({ DATABASE_URL: "mysql://localhost/x" })).toThrow(ConfigError);
  });

  it("오류 문장에 접속 주소(비밀번호)를 싣지 않아요", () => {
    for (const bad of [{ DATABASE_URL: DB, PORT: "abc" }, { DATABASE_URL: DB, NODE_ENV: "staging" }, { DATABASE_URL: DB, CORS_ORIGINS: "*" }, { DATABASE_URL: `x${DB}` }]) {
      let message = "";
      try {
        loadConfig(bad);
      } catch (error) {
        message = error instanceof Error ? error.message : "";
      }
      expect(message).not.toBe("");
      expect(message).not.toContain("secret-password");
    }
  });

  it.each(["0", "65536", "-1", "80.5", "abc", "1e3"])("PORT=%s 는 거절해요", (port) => {
    expect(() => loadConfig({ DATABASE_URL: DB, PORT: port })).toThrow(ConfigError);
  });

  it("NODE_ENV 는 세 가지 중 하나여야 해요", () => {
    expect(() => loadConfig({ DATABASE_URL: DB, NODE_ENV: "staging" })).toThrow(ConfigError);
    expect(loadConfig({ DATABASE_URL: DB, NODE_ENV: "test" }).env).toBe("test");
  });

  it("DB 제한 값의 범위를 지켜요", () => {
    expect(() => loadConfig({ DATABASE_URL: DB, DB_POOL_MAX: "0" })).toThrow(ConfigError);
    expect(() => loadConfig({ DATABASE_URL: DB, DB_POOL_MAX: "51" })).toThrow(ConfigError);
    expect(() => loadConfig({ DATABASE_URL: DB, DB_STATEMENT_TIMEOUT_MS: "50" })).toThrow(ConfigError);
  });
});

describe("parseCorsOrigins", () => {
  it("비어 있으면 아무 주소도 허용하지 않아요", () => {
    expect(parseCorsOrigins(undefined, "production")).toEqual([]);
    expect(parseCorsOrigins("  ", "production")).toEqual([]);
  });

  it("쉼표로 나누고, 빈 칸과 같은 주소는 한 번만", () => {
    expect(parseCorsOrigins("https://a.example,, https://a.example ,http://localhost:3000", "development")).toEqual(["https://a.example", "http://localhost:3000"]);
  });

  it("* · 경로가 붙은 주소 · http(s) 가 아닌 주소 · 주소가 아닌 값은 거절해요", () => {
    for (const bad of ["*", "https://a.example/app", "https://a.example/", "ftp://a.example", "a.example", "null"]) {
      expect(() => parseCorsOrigins(bad, "development"), bad).toThrow(ConfigError);
    }
  });

  it("운영에서는 https 만 (내 컴퓨터 주소는 예외)", () => {
    expect(() => parseCorsOrigins("http://a.example", "production")).toThrow(ConfigError);
    expect(parseCorsOrigins("http://a.example", "development")).toEqual(["http://a.example"]);
    expect(parseCorsOrigins("http://localhost:3000", "production")).toEqual(["http://localhost:3000"]);
  });
});
