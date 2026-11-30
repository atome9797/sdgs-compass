// Google 의 ID 토큰 확인: 시험용 키로 서명한 진짜 JWT 로 확인해요 (네트워크 없이).
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from "jose";
import { describe, expect, it } from "vitest";
import { GoogleAuthError, bearerToken, createGoogleVerifier } from "./googleAuth";

// 클라이언트 ID · 사람 · 메일은 모두 가짜 값이에요
const CLIENT_ID = "1234567890-abcdefghij.apps.googleusercontent.com";
const NOW = Date.UTC(2026, 10, 30, 9, 0, 0);

async function keys() {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(publicKey)), kid: "test-key", alg: "RS256", use: "sig" };
  const other = await generateKeyPair("RS256");
  return { jwks: createLocalJWKSet({ keys: [jwk] }), privateKey, otherKey: other.privateKey };
}

type PrivateKey = Awaited<ReturnType<typeof generateKeyPair>>["privateKey"];

async function sign(privateKey: PrivateKey, claims: Record<string, unknown>, options: { iss?: string; aud?: string; exp?: number } = {}) {
  return new SignJWT({ email: "tester@example.com", email_verified: true, name: "テスト 太郎", ...claims })
    .setProtectedHeader({ alg: "RS256", kid: "test-key" })
    .setIssuer(options.iss ?? "https://accounts.google.com")
    .setAudience(options.aud ?? CLIENT_ID)
    .setSubject("110000000000000000001")
    .setIssuedAt(Math.floor(NOW / 1000) - 60)
    .setExpirationTime(options.exp ?? Math.floor(NOW / 1000) + 3540)
    .sign(privateKey);
}

async function reason(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return "ok";
  } catch (error) {
    return error instanceof GoogleAuthError ? error.reason : `other: ${String(error)}`;
  }
}

describe("createGoogleVerifier", () => {
  it("맞는 토큰이면 sub · 메일 · 프로필 이름 그대로", async () => {
    const { jwks, privateKey } = await keys();
    const verifier = createGoogleVerifier({ clientId: CLIENT_ID, keys: jwks, now: () => NOW });
    expect(await verifier.verify(await sign(privateKey, {}))).toEqual({ sub: "110000000000000000001", email: "tester@example.com", name: "テスト 太郎" });
    // 발급자는 "accounts.google.com" 도 맞아요
    expect(await reason(verifier.verify(await sign(privateKey, {}, { iss: "accounts.google.com" })))).toBe("ok");
  });

  it("이름이 없으면 메일의 @ 앞을 써요", async () => {
    const { jwks, privateKey } = await keys();
    const verifier = createGoogleVerifier({ clientId: CLIENT_ID, keys: jwks, now: () => NOW });
    expect((await verifier.verify(await sign(privateKey, { name: undefined }))).name).toBe("tester");
  });

  it("다른 앱(aud) · 다른 발급자 · 다른 키 · 망가진 토큰 · 빈 토큰은 거절", async () => {
    const { jwks, privateKey, otherKey } = await keys();
    const verifier = createGoogleVerifier({ clientId: CLIENT_ID, keys: jwks, now: () => NOW });
    expect(await reason(verifier.verify(await sign(privateKey, {}, { aud: "999-other.apps.googleusercontent.com" })))).toBe("invalid");
    expect(await reason(verifier.verify(await sign(privateKey, {}, { iss: "https://evil.example" })))).toBe("invalid");
    expect(await reason(verifier.verify(await sign(otherKey, {})))).toBe("invalid");
    expect(await reason(verifier.verify("not.a.jwt"))).toBe("invalid");
    expect(await reason(verifier.verify(""))).toBe("missing");
  });

  it("시간이 지났으면 expired (30초까지는 시계 차이로 봐줘요)", async () => {
    const { jwks, privateKey } = await keys();
    const exp = Math.floor(NOW / 1000);
    const soon = createGoogleVerifier({ clientId: CLIENT_ID, keys: jwks, now: () => NOW + 20_000 });
    expect(await reason(soon.verify(await sign(privateKey, {}, { exp })))).toBe("ok");
    const late = createGoogleVerifier({ clientId: CLIENT_ID, keys: jwks, now: () => NOW + 120_000 });
    expect(await reason(late.verify(await sign(privateKey, {}, { exp })))).toBe("expired");
  });

  it("메일이 확인되지 않았거나 없으면 거절", async () => {
    const { jwks, privateKey } = await keys();
    const verifier = createGoogleVerifier({ clientId: CLIENT_ID, keys: jwks, now: () => NOW });
    expect(await reason(verifier.verify(await sign(privateKey, { email_verified: false })))).toBe("unverified_email");
    expect(await reason(verifier.verify(await sign(privateKey, { email: undefined })))).toBe("invalid");
  });
});

describe("bearerToken", () => {
  it("Bearer 뒤의 토큰만", () => {
    expect(bearerToken("Bearer abc.def")).toBe("abc.def");
    expect(bearerToken("bearer  abc")).toBe("abc");
    expect(bearerToken(undefined)).toBeNull();
    expect(bearerToken("Basic abc")).toBeNull();
    expect(bearerToken("Bearer a b")).toBeNull();
  });
});
