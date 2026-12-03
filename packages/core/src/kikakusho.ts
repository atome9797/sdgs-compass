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
/** 한마디의 최대 글자 수 (서버와 같게 줄바꿈 · 빈칸을 하나로 접은 뒤 UTF-16 단위로 세요). 2026-12-02 에 300 → 3000 */
export const HITOKOTO_MAX = 3000;
/** 확인 화면에서 한 칸을 고칠 때의 최대 글자 수 (세는 방법은 한마디와 같아요). 서버가 알려 주는 editMaxLength 가 먼저예요 */
export const KIKAKUSHO_EDIT_MAX = 3000;
/** AI 가 보탠 문장의 끝에 붙는 표시 (서버의 AI_ADDED_MARK 와 같은 말). 본인이 고친 칸에는 글 안에 그대로 남을 수 있어요 */
export const KIKAKUSHO_ADDED_MARK = "（AIが足した案）";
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
  /** 확인 화면에서 본인이 고쳐서 응모한 칸 (응모한 뒤에만. 그 전에는 빈 목록) */
  readonly edited: readonly KikakushoFieldKey[];
  /** 기획서를 쓴 말. 한국어 화면에서 부르면 ko (심사할 때는 서버가 일본어로 번역해요). 옛 서버는 늘 ja */
  readonly lang: KikakushoLang;
}

/** 기획서를 쓰는 말 (2026-12-03 추가) */
export type KikakushoLang = "ja" | "ko";

/** 확인 화면에서 본인이 고친 칸: 키 → 고친 글. 고치지 않은 칸은 넣지 않아요 */
export type KikakushoEdits = Readonly<Partial<Record<KikakushoFieldKey, string>>>;
/** 확인 화면에서 「直す」로 연 칸: 키 → 지금 칸에 있는 글 (아직 고치지 않았을 수도 있어요) */
export type KikakushoDrafts = Readonly<Partial<Record<KikakushoFieldKey, string>>>;

export interface KikakushoStatus {
  readonly enabled: boolean;
  readonly theme: string;
  readonly maxLength: number;
  /** 확인 화면에서 칸을 고칠 수 있으면 한 칸의 최대 글자 수. 고칠 수 없는 (옛) 서버면 null → 「直す」를 보이지 않아요 */
  readonly editMaxLength: number | null;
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
  | { readonly kind: "save" }
  /** 고친 칸을 서버가 받지 않았어요 (빈 칸 · 너무 긴 칸, 확정 때의 400 invalid_edit) → 고쳐서 다시 누르기 */
  | { readonly kind: "edit" };

export type KikakushoOutcome = { readonly ok: true; readonly value: KikakushoView } | { readonly ok: false; readonly failure: KikakushoFailure };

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

/** 서버와 같은 방법으로 접은 글 (줄바꿈 · 빈칸을 하나로 접고, 앞뒤 빈칸은 빼요) */
export function foldText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** 서버와 같은 방법으로 센 한마디의 글자 수 */
export function hitokotoLength(text: string): number {
  return foldText(text).length;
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

/** 서버의 6칸({ text, added })을 화면용 모양으로. 모양이 틀리면 null */
function parseFields(raw: unknown): Record<KikakushoFieldKey, KikakushoFieldView> | null {
  if (!isRecord(raw)) return null;
  const fields = {} as Record<KikakushoFieldKey, KikakushoFieldView>;
  for (const key of KIKAKUSHO_FIELD_KEYS) {
    const field = raw[key];
    if (!isRecord(field)) return null;
    const text = str(field.text);
    const added = str(field.added);
    if (text === null || added === null) return null;
    fields[key] = { text, added: splitSentences(added) };
  }
  return fields;
}

/** 〔要確認〕 이 남아 있는지 */
function needsCheckOf(fields: Readonly<Record<KikakushoFieldKey, KikakushoFieldView>>): boolean {
  return KIKAKUSHO_FIELD_KEYS.some((key) => [fields[key].text, ...fields[key].added].some((value) => value.includes(NEEDS_CHECK_MARK)));
}

/** AI 가 보탠 문장이 있는지 (본인이 고친 칸은 글 안에 표시가 남아 있을 수 있어요) */
export function hasAddedMark(fields: Readonly<Record<KikakushoFieldKey, KikakushoFieldView>>): boolean {
  return KIKAKUSHO_FIELD_KEYS.some((key) => fields[key].added.length > 0 || fields[key].text.includes(KIKAKUSHO_ADDED_MARK));
}

/** 서버의 답(200)을 화면용 모양으로. 모양이 틀리면 null */
export function parseKikakushoView(json: unknown): KikakushoView | null {
  if (!isRecord(json) || !isRecord(json.kikakusho)) return null;
  const k = json.kikakusho;
  const eligibility = k.eligibility;
  if (typeof eligibility !== "string" || !(KIKAKUSHO_ELIGIBILITIES as readonly string[]).includes(eligibility)) return null;
  const fields = parseFields(k.fields);
  if (fields === null) return null;
  const ok = eligibility === "ok";
  if (ok && KIKAKUSHO_FIELD_KEYS.every((key) => fields[key].text === "" && fields[key].added.length === 0)) return null;

  const questions = Array.isArray(k.questions) ? k.questions.map(str).filter((q): q is string => q !== null && q !== "") : [];
  const plainText = ok ? str(json.plainText) : null;
  const masked = Array.isArray(json.maskedInInput) && json.maskedInInput.length > 0;

  return {
    eligibility: eligibility as KikakushoEligibility,
    reason: ok ? "" : (str(k.reason) ?? ""),
    fields,
    questions,
    plainText: plainText === "" ? null : plainText,
    masked,
    needsCheck: needsCheckOf(fields),
    hasAdded: hasAddedMark(fields),
    recorded: json.recorded === true,
    hitokoto: str(json.hitokoto) ?? "",
    draftId: ok && json.recorded !== true ? draftIdOf(json.draft) : null,
    edited: [],
    lang: json.lang === "ko" ? "ko" : "ja",
  };
}

/**
 * 「直す」를 눌렀을 때 칸에 넣는 글: 서버의 복사용 글과 같은 모양이에요.
 * 한마디에서 읽은 문장(끝에 「。」) + AI 가 보탠 문장마다 「（AIが足した案）」 → 「…する。小は少し安くする（AIが足した案）。」
 */
export function fieldEditText(field: KikakushoFieldView): string {
  const text = field.text.trim();
  const head = text === "" || /[。！？!?」』）)]$/.test(text) ? text : `${text}。`;
  const added = field.added.map((sentence) => {
    const end = /[。！？!?]$/.exec(sentence)?.[0] ?? "。";
    return `${sentence.replace(/[。！？!?]$/, "")}${KIKAKUSHO_ADDED_MARK}${end}`;
  });
  return head + added.join("");
}

/** 고친 칸을 보내기 전에 확인해요. 문제가 없으면 null */
export function checkEdit(text: string, max: number = KIKAKUSHO_EDIT_MAX): "empty" | "too_long" | null {
  const length = foldText(text).length;
  if (length === 0) return "empty";
  if (length > max) return "too_long";
  return null;
}

/** 「直す」로 연 칸이 AI 의 글과 달라졌는지 (줄바꿈 · 빈칸만 다르면 같아요) */
export function isEditChanged(field: KikakushoFieldView, draft: string | undefined): boolean {
  return draft !== undefined && foldText(draft) !== foldText(fieldEditText(field));
}

/** 확인 화면에 지금 보이는 글(연 칸은 고치는 글)에 〔要確認〕 · AI 가 보탠 문장이 남아 있는지 */
export function reviewMarks(view: KikakushoView, drafts: KikakushoDrafts): { readonly needsCheck: boolean; readonly hasAdded: boolean } {
  let needsCheck = false;
  let hasAdded = false;
  for (const key of KIKAKUSHO_FIELD_KEYS) {
    const draft = drafts[key];
    const field = view.fields[key];
    const texts = draft !== undefined ? [draft] : [field.text, ...field.added];
    if (texts.some((value) => value.includes(NEEDS_CHECK_MARK))) needsCheck = true;
    if (draft !== undefined ? draft.includes(KIKAKUSHO_ADDED_MARK) : field.added.length > 0 || field.text.includes(KIKAKUSHO_ADDED_MARK)) hasAdded = true;
  }
  return { needsCheck, hasAdded };
}

/** 보낼 고친 칸: 「直す」로 연 칸 중 AI 의 글과 달라진 것만, 접은 글로 */
export function collectEdits(view: KikakushoView, drafts: KikakushoDrafts): KikakushoEdits {
  const edits: Partial<Record<KikakushoFieldKey, string>> = {};
  for (const key of KIKAKUSHO_FIELD_KEYS) {
    const draft = drafts[key];
    if (draft !== undefined && isEditChanged(view.fields[key], draft)) edits[key] = foldText(draft);
  }
  return edits;
}

/** 확정의 답(200)으로 응모한 기획서를 만들어요. 고친 칸 · 복사용 글이 없으면(옛 서버) 확인한 그대로. 모양이 틀리면 null */
function confirmedView(view: KikakushoView, json: unknown): KikakushoView | null {
  if (!isRecord(json) || json.recorded !== true) return null;
  const base: KikakushoView = { ...view, recorded: true, draftId: null };
  const fields = isRecord(json.kikakusho) ? parseFields(json.kikakusho.fields) : null;
  if (fields === null) return base;
  const edited = Array.isArray(json.edited) ? KIKAKUSHO_FIELD_KEYS.filter((key) => (json.edited as unknown[]).includes(key)) : [];
  const plainText = str(json.plainText);
  return {
    ...base,
    fields,
    edited,
    plainText: plainText !== null && plainText !== "" ? plainText : view.plainText,
    needsCheck: needsCheckOf(fields),
    hasAdded: hasAddedMark(fields),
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
    const editMaxLength = typeof json.editMaxLength === "number" && Number.isInteger(json.editMaxLength) && json.editMaxLength > 0 ? json.editMaxLength : null;
    return {
      enabled: json.enabled,
      theme: theme !== null && theme !== "" ? theme : KIKAKUSHO_FALLBACK_THEME,
      maxLength,
      editMaxLength,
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
  options: { readonly preview?: boolean; readonly lang?: KikakushoLang } = {},
): Promise<KikakushoOutcome> {
  if (checkHitokoto(hitokoto) !== null) return { ok: false, failure: { kind: "invalid" } };
  if (idToken.trim() === "") return { ok: false, failure: { kind: "login" } };
  try {
    const res = await fetchImpl(`${apiBaseUrl(baseUrl)}${KIKAKUSHO_API_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken.trim()}` },
      body: JSON.stringify({ hitokoto, ...(options.preview ? { preview: true } : {}), ...(options.lang === "ko" ? { lang: "ko" } : {}) }),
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

/**
 * 「この内容で応募する」: 확인한 초안(view.draftId)을 응모로 남겨요 (AI 를 다시 부르지 않아요). 던지지 않고 결과로 돌려줘요.
 * edits = 확인 화면에서 본인이 고친 칸 (collectEdits). 성공하면 응모된 기획서(고친 칸 · 복사용 글)를 돌려줘요
 */
export async function confirmKikakusho(baseUrl: string, view: KikakushoView, idToken: string, fetchImpl: FetchLike, edits: KikakushoEdits = {}): Promise<KikakushoOutcome> {
  if (view.draftId === null) return { ok: false, failure: { kind: "expired" } };
  if (idToken.trim() === "") return { ok: false, failure: { kind: "login" } };
  const fields = KIKAKUSHO_FIELD_KEYS.filter((key) => edits[key] !== undefined).length > 0 ? edits : null;
  try {
    const res = await fetchImpl(`${apiBaseUrl(baseUrl)}${KIKAKUSHO_CONFIRM_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken.trim()}` },
      body: JSON.stringify(fields ? { draftId: view.draftId, fields } : { draftId: view.draftId }),
    });
    if (res.ok) {
      const confirmed = confirmedView(view, await res.json());
      return confirmed ? { ok: true, value: confirmed } : { ok: false, failure: { kind: "network" } };
    }
    if (res.status === 401) return { ok: false, failure: { kind: "login" } };
    if (res.status === 400) {
      // 고친 칸이 틀렸으면(빈 칸 · 너무 긺) 고쳐서 다시 누를 수 있어요
      let code: unknown = null;
      try {
        const json = await res.json();
        code = isRecord(json) && isRecord(json.error) ? json.error.code : null;
      } catch {
        // 본문을 읽지 못하면 초안 문제로 봐요
      }
      if (code === "invalid_edit") return { ok: false, failure: { kind: "edit" } };
    }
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
    case "edit":
      return { key: "kikakusho.error.edit", params: { max: KIKAKUSHO_EDIT_MAX } };
  }
}
