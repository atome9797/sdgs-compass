// Google 로그인(Sign in with Google)의 ID 토큰을 확인해요.
// 웹이 받은 ID 토큰(JWT)을 `Authorization: Bearer <토큰>` 으로 보내면, Google 의 공개키(JWKS)로 서명을 보고
// 받는 쪽(aud = 우리 클라이언트 ID) · 발급자(iss) · 만료(exp) · 메일 확인 여부를 확인해요. 쓰는 것은 sub · 메일 · 이름뿐이에요.
// https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
import { type JWTVerifyGetKey, createRemoteJWKSet, errors, jwtVerify } from "jose";

export const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
export const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
/** 웹 클라이언트 ID 의 모양 (공개값이에요 — 웹 화면에도 그대로 실려요) */
export const GOOGLE_CLIENT_ID_PATTERN = /^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/;
const MAX_NAME_LENGTH = 100;

/** 로그인한 사람. 이름은 Google 계정의 프로필 이름 그대로예요 */
export interface GoogleUser {
  /** Google 계정의 바뀌지 않는 번호 (사람을 가리는 열쇠) */
  readonly sub: string;
  readonly email: string;
  readonly name: string;
}

export type GoogleAuthFailure =
  /** 토큰이 없어요 */
  | "missing"
  /** 서명 · 받는 쪽 · 발급자가 맞지 않거나 모양이 틀려요 */
  | "invalid"
  /** 시간이 지났어요 (Google 의 ID 토큰은 1시간) */
  | "expired"
  /** 메일 주소가 확인되지 않은 계정이에요 */
  | "unverified_email";

export class GoogleAuthError extends Error {
  readonly reason: GoogleAuthFailure;
  constructor(reason: GoogleAuthFailure) {
    super(`google id token rejected (${reason})`);
    this.name = "GoogleAuthError";
    this.reason = reason;
  }
}

export interface GoogleVerifier {
  verify(token: string): Promise<GoogleUser>;
}

export function createGoogleVerifier(options: {
  readonly clientId: string;
  /** 시험에서 공개키를 바꿔 끼워요. 없으면 Google 의 JWKS 를 받아서 캐시해요 */
  readonly keys?: JWTVerifyGetKey;
  /** 시험에서 시계를 바꿔 끼워요 */
  readonly now?: () => number;
}): GoogleVerifier {
  const keys = options.keys ?? createRemoteJWKSet(new URL(GOOGLE_JWKS_URL));
  return {
    async verify(token) {
      if (token.trim() === "") throw new GoogleAuthError("missing");
      let payload;
      try {
        ({ payload } = await jwtVerify(token, keys, {
          issuer: GOOGLE_ISSUERS,
          audience: options.clientId,
          algorithms: ["RS256"],
          // 휴대폰 · 서버의 시계가 조금 어긋나도 괜찮게
          clockTolerance: 30,
          currentDate: options.now ? new Date(options.now()) : undefined,
        }));
      } catch (error) {
        if (error instanceof errors.JWTExpired) throw new GoogleAuthError("expired");
        throw new GoogleAuthError("invalid");
      }
      const sub = payload.sub;
      const email = payload.email;
      if (typeof sub !== "string" || sub === "" || typeof email !== "string" || !/^[^\s@]+@[^\s@]+$/.test(email)) throw new GoogleAuthError("invalid");
      if (payload.email_verified !== true) throw new GoogleAuthError("unverified_email");
      const rawName = typeof payload.name === "string" ? payload.name.replace(/\s+/g, " ").trim() : "";
      // 이름이 없는 계정은 메일의 @ 앞을 이름으로 써요
      const name = (rawName || email.slice(0, email.indexOf("@"))).slice(0, MAX_NAME_LENGTH);
      return { sub, email, name };
    },
  };
}

/** `Authorization: Bearer <토큰>` 에서 토큰만. 없거나 모양이 틀리면 null */
export function bearerToken(header: string | undefined): string | null {
  if (header === undefined) return null;
  const match = /^Bearer +(\S+)$/i.exec(header.trim());
  return match ? match[1] : null;
}
