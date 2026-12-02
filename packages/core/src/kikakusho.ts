// 한마디 → 기획서 (AI · 試験版): 웹의 「企画書にする」 버튼이 운영 서버의 공개 주소(GET · POST /v1/kikakusho)를 불러요.
// Google 로그인한 사람만 써요(ID 토큰을 Authorization: Bearer 로). 만든 기획서는 퀘스트 응모로 남아요. 앱은 웹의 이 화면을 브라우저로 열어요.
// 이 파일은 네트워크 · 타이머를 직접 만지지 않아요 — 앱이 fetch 를 넘겨 줘요(시험에서는 가짜 fetch).
// 시간 제한(KIKAKUSHO_TIMEOUT_MS)과 화면을 떠날 때의 취소는 앱이 넘겨 주는 fetch 에 AbortSignal 을 붙여서 해요.
// 서버의 답은 그대로 믿지 않고 모양을 확인해서 화면에 그릴 모양(KikakushoView)으로 바꿔요.
// 규칙(6칸 · 판정 · 「（AIが足した案）」)은 서버(apps/api/src/kikakusho/rules.ts)와 같아요 — docs/ai-kikakusho.md
import type { MessageKey } from "./messages";

/** 운영 서버(Render). 웹은 NEXT_PUBLIC_API_URL 로 바꿀 수 있어요 */
export const DEFAULT_API_BASE_URL = "https://sdgs-compass-api.onrender.com";
export const KIKAKUSHO_API_PATH = "/v1/kikakusho";
/** 확인한 기획서(초안)를 응모로 남기는 주소 (「この内容で応募する」) */
export const KIKAKUSHO_CONFIRM_PATH = "/v1/kikakusho/confirm";
/** 앱의 홈 배너가 브라우저로 여는 웹의 이벤트 소개 화면 (GitHub Pages — 여기서 「ひとことを書く」로 작성 화면에 가요). 앱은 EXPO_PUBLIC_KIKAKUSHO_URL 로 바꿀 수 있어요 */
export const KIKAKUSHO_WEB_URL = "https://atome9797.github.io/sdgs-compass/kikakusho/";
/** 한마디의 최대 글자 수 (서버와 같게 줄바꿈 · 빈칸을 하나로 접은 뒤 UTF-16 단위로 세요) */
export const HITOKOTO_MAX = 300;
/** 서버가 테마를 알려 주지 못할 때 보여 주는 테마 (퀘스트 #01) */
export const KIKAKUSHO_FALLBACK_THEME = "身のまわりのプラスチックごみを、1つ減らすアイデア";
/** AI 를 기다리는 최대 시간. 서버가 Claude 를 다시 부르는 시간까지 넉넉히 (앱이 fetch 에 걸어요) */
export const KIKAKUSHO_TIMEOUT_MS = 90_000;
/** 버튼을 쓸 수 있는지 물어보는 최대 시간 */
export const KIKAKUSHO_STATUS_TIMEOUT_MS = 20_000;

/** 6칸의 키. 순서가 곧 기획서의 순서예요 */
export const KIKAKUSHO_FIELD_KEYS = ["who", "problem", "summary", "action", "firstStep", "metric"] as const;
export type KikakushoFieldKey = (typeof KIKAKUSHO_FIELD_KEYS)[number];

export const KIKAKUSHO_ELIGIBILITIES = ["ok", "no_method", "off_theme", "needs_review"] as const;
export type KikakushoEligibility = (typeof KIKAKUSHO_ELIGIBILITIES)[number];

export interface KikakushoFieldView {
  /** 한마디에서 읽어 낸 문장 */
  readonly text: string;
  /** AI 가 보탠 문장들 (문장마다 「AIが足した案」 표시를 붙여 그려요) */
  readonly added: readonly string[];
}

export interface KikakushoView {
  readonly eligibility: KikakushoEligibility;
  /** ok 가 아닐 때 AI 의 한 줄 코멘트 (없으면 빈 문자열) */
  readonly reason: string;
  readonly fields: Readonly<Record<KikakushoFieldKey, KikakushoFieldView>>;
  /** 이렇게 쓰면 더 좋아진다는 AI 의 질문 (0~3개) */
  readonly questions: readonly string[];
  /** 복사 · 공유용 글 (ok 일 때만) */
  readonly plainText: string | null;
  /** 한마디의 연락처 같은 부분을 AI 에 보내기 전에 가렸는지 */
  readonly masked: boolean;
  /** 〔要確認〕 이 있어서 본인이 확인해야 하는지 */
  readonly needsCheck: boolean;
  /** AI 가 보탠 문장이 하나라도 있는지 */
  readonly hasAdded: boolean;
  /** 퀘스트 응모로 남았는지 */
  readonly recorded: boolean;
  /** 서버가 받은 한마디 (연락처 같은 부분을 가린 뒤). 없으면 빈 문자열 */
  readonly hitokoto: string;
  /** 확인 전의 초안 번호 (preview 로 보냈고 대상일 때만). 이 번호로 confirmKikakusho 를 부르면 응모가 돼요 */
  readonly draftId: string | null;
}

export interface KikakushoStatus {
  readonly enabled: boolean;
  readonly theme: string;
  readonly maxLength: number;
  /** Google 로그인 버튼에 쓰는 웹 클라이언트 ID (공개값). 없으면 로그인할 수 없어요 */
  readonly googleClientId: string | null;
}

export type LimitScope = "user" | "hourly" | "daily";

/** 실패의 종류: 화면이 알맞은 안내를 골라요 */
export type KikakushoFailure =
  /** 한마디가 비었거나 너무 길어요 (400 · 413) */
  | { readonly kind: "invalid" }
  /** 로그인하지 않았거나 로그인이 만료됐어요 (401) → 다시 로그인 */
  | { readonly kind: "login" }
  /** 횟수 제한 (429). retryAfterSec = 다시 해도 되는 때까지의 초 */
  | { readonly kind: "rate_limited"; readonly scope: LimitScope; readonly retryAfterSec: number | null }
  /** 버튼이 꺼져 있어요 (503) */
  | { readonly kind: "off" }
  /** AI 가 답하지 못했어요 (502) */
  | { readonly kind: "ai" }
  /** 서버에 닿지 않았거나, 시간이 넘었거나, 알 수 없는 답이에요 */
  | { readonly kind: "network" }
  /** 확인하던 기획서(초안)를 서버가 더 들고 있지 않아요 (60분이 지났거나 서버가 다시 켜짐, 410) → 다시 만들기 */
  | { readonly kind: "expired" }
  /** 응모로 남기지 못했어요 (확정 때의 503) → 같은 초안으로 다시 누르기 */
  | { readonly kind: "save" };

export type KikakushoOutcome = { readonly ok: true; readonly value: KikakushoView } | { readonly ok: false; readonly failure: KikakushoFailure };
export type ConfirmOutcome = { readonly ok: true } | { readonly ok: false; readonly failure: KikakushoFailure };

/** 앱이 넘겨 주는 fetch (웹: window.fetch, 앱: React Native 의 fetch, 시험: 가짜). 시간 제한 · 취소 신호는 앱이 붙여요 */
export type FetchLike = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<{
  readonly ok: boolean;
  readonly status: number;
  readonly headers: { get(name: string): string | null };
  json(): Promise<unknown>;
}>;

const NEEDS_CHECK_MARK = "〔要確認〕";

/** "https://x.example/" → "https://x.example". 비었거나 http(s) 가 아니면 기본 주소 */
export function apiBaseUrl(raw: string | null | undefined): string {
  const value = (raw ?? "").trim().replace(/\/+$/, "");
  return /^https?:\/\/[^\s/]+(\/[^\s]*)?$/.test(value) ? value : DEFAULT_API_BASE_URL;
}

/** 서버와 같은 방법으로 센 한마디의 글자 수 (줄바꿈 · 빈칸을 하나로 접고, 앞뒤 빈칸은 빼요) */
export function hitokotoLength(text: string): number {
  return text.replace(/\s+/g, " ").trim().length;
}

/** 보내기 전에 확인해요. 문제가 없으면 null */
export function checkHitokoto(text: string, max: number = HITOKOTO_MAX): "empty" | "too_long" | null {
  const length = hitokotoLength(text);
  if (length === 0) return "empty";
  if (length > max) return "too_long";
  return null;
}

/** 「A。B！」 → ["A。", "B！"] (보탠 문장마다 표시를 붙이려고 나눠요) */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[。！？!?])/)
    .map((part) => part.trim())
    .filter((part) => part !== "");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function str(value: unknown): string | null {
  return typeof value === "string" ? value.trim() : null;
}

/** 서버의 답(200)을 화면용 모양으로. 모양이 틀리면 null */
export function parseKikakushoView(json: unknown): KikakushoView | null {
  if (!isRecord(json) || !isRecord(json.kikakusho)) return null;
  const k = json.kikakusho;
  const eligibility = k.eligibility;
  if (typeof eligibility !== "string" || !(KIKAKUSHO_ELIGIBILITIES as readonly string[]).includes(eligibility)) return null;
  if (!isRecord(k.fields)) return null;
  const rawFields = k.fields;

  const fields = {} as Record<KikakushoFieldKey, KikakushoFieldView>;
  for (const key of KIKAKUSHO_FIELD_KEYS) {
    const field = rawFields[key];
    if (!isRecord(field)) return null;
    const text = str(field.text);
    const added = str(field.added);
    if (text === null || added === null) return null;
    fields[key] = { text, added: splitSentences(added) };
  }
  const ok = eligibility === "ok";
  if (ok && KIKAKUSHO_FIELD_KEYS.every((key) => fields[key].text === "" && fields[key].added.length === 0)) return null;

  const questions = Array.isArray(k.questions) ? k.questions.map(str).filter((q): q is string => q !== null && q !== "") : [];
  const plainText = ok ? str(json.plainText) : null;
  const masked = Array.isArray(json.maskedInInput) && json.maskedInInput.length > 0;
  const all = KIKAKUSHO_FIELD_KEYS.flatMap((key) => [fields[key].text, ...fields[key].added]);

  return {
    eligibility: eligibility as KikakushoEligibility,
    reason: ok ? "" : (str(k.reason) ?? ""),
    fields,
    questions,
    plainText: plainText === "" ? null : plainText,
    masked,
    needsCheck: all.some((value) => value.includes(NEEDS_CHECK_MARK)),
    hasAdded: KIKAKUSHO_FIELD_KEYS.some((key) => fields[key].added.length > 0),
    recorded: json.recorded === true,
    hitokoto: str(json.hitokoto) ?? "",
    draftId: ok && json.recorded !== true ? draftIdOf(json.draft) : null,
  };
}

/** 서버의 draft: { id, expiresAt } 에서 번호만. 모양이 틀리면 null (그러면 확인 화면 없이 지금처럼) */
function draftIdOf(value: unknown): string | null {
  if (!isRecord(value)) return null;
  const id = str(value.id);
  return id !== null && /^[A-Za-z0-9_-]{16,64}$/.test(id) ? id : null;
}

/** 버튼을 쓸 수 있는지와 테마. 닿지 않으면 null (화면은 그래도 버튼을 보여 줘요) */
export async function fetchKikakushoStatus(baseUrl: string, fetchImpl: FetchLike): Promise<KikakushoStatus | null> {
  try {
    const res = await fetchImpl(`${apiBaseUrl(baseUrl)}${KIKAKUSHO_API_PATH}`, { method: "GET" });
    if (!res.ok) return null;
    const json = await res.json();
    if (!isRecord(json) || typeof json.enabled !== "boolean") return null;
    const theme = str(json.theme);
    const maxLength = typeof json.maxLength === "number" && Number.isInteger(json.maxLength) && json.maxLength > 0 ? json.maxLength : HITOKOTO_MAX;
    const clientId = str(json.googleClientId);
    return {
      enabled: json.enabled,
      theme: theme !== null && theme !== "" ? theme : KIKAKUSHO_FALLBACK_THEME,
      maxLength,
      googleClientId: clientId !== null && /^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(clientId) ? clientId : null,
    };
  } catch {
    return null;
  }
}

function retryAfterOf(value: string | null): number | null {
  if (value === null || !/^[0-9]{1,6}$/.test(value.trim())) return null;
  return Number(value.trim());
}

/**
 * 한마디를 보내서 기획서를 받아요. idToken = Google 로그인의 ID 토큰. 던지지 않고 결과(ok / failure)로 돌려줘요.
 * preview = 응모 전에 확인하는 화면이 있으면 true: 대상인 기획서는 아직 남지 않고 view.draftId 가 와요 (옛 서버는 지금처럼 바로 남겨요)
 */
export async function requestKikakusho(
  baseUrl: string,
  hitokoto: string,
  idToken: string,
  fetchImpl: FetchLike,
  options: { readonly preview?: boolean } = {},
): Promise<KikakushoOutcome> {
  if (checkHitokoto(hitokoto) !== null) return { ok: false, failure: { kind: "invalid" } };
  if (idToken.trim() === "") return { ok: false, failure: { kind: "login" } };
  try {
    const res = await fetchImpl(`${apiBaseUrl(baseUrl)}${KIKAKUSHO_API_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken.trim()}` },
      body: JSON.stringify(options.preview ? { hitokoto, preview: true } : { hitokoto }),
    });
    if (res.ok) {
      const view = parseKikakushoView(await res.json());
      return view ? { ok: true, value: view } : { ok: false, failure: { kind: "network" } };
    }
    if (res.status === 400 || res.status === 413) return { ok: false, failure: { kind: "invalid" } };
    if (res.status === 401) return { ok: false, failure: { kind: "login" } };
    if (res.status === 429) {
      let scope: LimitScope = "hourly";
      let bodyRetryAfter: number | null = null;
      try {
        const json = await res.json();
        const error = isRecord(json) && isRecord(json.error) ? json.error : null;
        if (error?.scope === "user" || error?.scope === "hourly" || error?.scope === "daily") scope = error.scope;
        if (typeof error?.retryAfter === "number" && Number.isInteger(error.retryAfter) && error.retryAfter > 0) bodyRetryAfter = error.retryAfter;
      } catch {
        // 본문을 읽지 못해도 횟수 제한으로 안내해요
      }
      // 머리말이 먼저, 없으면 본문 (다른 주소의 브라우저는 서버가 열어 주지 않으면 Retry-After 를 읽지 못해요)
      return { ok: false, failure: { kind: "rate_limited", scope, retryAfterSec: retryAfterOf(res.headers.get("Retry-After")) ?? bodyRetryAfter } };
    }
    if (res.status === 503) return { ok: false, failure: { kind: "off" } };
    if (res.status === 502) return { ok: false, failure: { kind: "ai" } };
    return { ok: false, failure: { kind: "network" } };
  } catch {
    // 닿지 않았거나, 앱이 건 시간 제한 · 취소로 멈췄어요
    return { ok: false, failure: { kind: "network" } };
  }
}

/** 「この内容で応募する」: 확인한 초안을 응모로 남겨요 (AI 를 다시 부르지 않아요). 던지지 않고 결과로 돌려줘요 */
export async function confirmKikakusho(baseUrl: string, draftId: string, idToken: string, fetchImpl: FetchLike): Promise<ConfirmOutcome> {
  if (idToken.trim() === "") return { ok: false, failure: { kind: "login" } };
  try {
    const res = await fetchImpl(`${apiBaseUrl(baseUrl)}${KIKAKUSHO_CONFIRM_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken.trim()}` },
      body: JSON.stringify({ draftId }),
    });
    if (res.ok) {
      const json = await res.json();
      return isRecord(json) && json.recorded === true ? { ok: true } : { ok: false, failure: { kind: "network" } };
    }
    if (res.status === 401) return { ok: false, failure: { kind: "login" } };
    // 410 = 초안이 없어졌어요. 400 · 413 · 404 도 같은 초안으로는 다시 해도 안 되니, 다시 만들도록 안내해요
    if (res.status === 410 || res.status === 400 || res.status === 413 || res.status === 404) return { ok: false, failure: { kind: "expired" } };
    if (res.status === 503) return { ok: false, failure: { kind: "save" } };
    return { ok: false, failure: { kind: "network" } };
  } catch {
    return { ok: false, failure: { kind: "network" } };
  }
}

/** 6칸의 이름(화면 문구 키) */
export const KIKAKUSHO_FIELD_LABEL_KEYS: Readonly<Record<KikakushoFieldKey, MessageKey>> = {
  who: "kikakusho.field.who",
  problem: "kikakusho.field.problem",
  summary: "kikakusho.field.summary",
  action: "kikakusho.field.action",
  firstStep: "kikakusho.field.firstStep",
  metric: "kikakusho.field.metric",
};

/** ok 가 아닐 때의 안내 */
export const KIKAKUSHO_RESULT_KEYS: Readonly<Record<Exclude<KikakushoEligibility, "ok">, MessageKey>> = {
  no_method: "kikakusho.result.no_method",
  off_theme: "kikakusho.result.off_theme",
  needs_review: "kikakusho.result.needs_review",
};

/** 실패를 안내 문구로. minutes = 다시 해도 되는 때까지의 분(올림, 1분 이상) */
export function failureMessage(failure: KikakushoFailure): { key: MessageKey; params?: { minutes?: number; max?: number } } {
  switch (failure.kind) {
    case "invalid":
      return { key: "kikakusho.error.tooLong", params: { max: HITOKOTO_MAX } };
    case "login":
      return { key: "kikakusho.error.login" };
    case "rate_limited": {
      if (failure.scope === "daily") return { key: "kikakusho.error.daily" };
      const minutes = Math.max(1, Math.ceil((failure.retryAfterSec ?? 600) / 60));
      return { key: failure.scope === "user" ? "kikakusho.error.user" : "kikakusho.error.hourly", params: { minutes } };
    }
    case "off":
      return { key: "kikakusho.error.off" };
    case "ai":
      return { key: "kikakusho.error.ai" };
    case "network":
      return { key: "kikakusho.error.network" };
    case "expired":
      return { key: "kikakusho.error.expired" };
    case "save":
      return { key: "kikakusho.error.save" };
  }
}
