// 기업용 화면 「企画書と根拠レポート」: 운영 서버의 GET /v1/company/kikakusho(목록) · /:id(상세)를 접속 코드(Authorization: Bearer)로 불러요.
// 퀘스트로 모인 대상(ok) 기획서와, AI(Claude + 웹 검색)가 모은 근거 보고서예요. 응모자에게는 보이지 않고, 서버는 이름 · 메일을 보내지 않아요.
// 이 파일은 네트워크 · 타이머를 직접 만지지 않아요 — 앱이 fetch 를 넘겨 줘요(시간 제한 · 취소 신호도 앱이 붙여요).
// 서버의 답은 그대로 믿지 않고 모양을 확인해요. 보고서의 글은 HTML 로 넣지 않고, 정해진 블록(제목 · 항목 · 문단 · 출처 번호)으로만 그려요.
import { apiBaseUrl, type FetchLike, KIKAKUSHO_FIELD_KEYS, type KikakushoFieldKey, type KikakushoFieldView, splitSentences } from "./kikakusho";
import type { MessageKey } from "./messages";

export const COMPANY_KIKAKUSHO_API_PATH = "/v1/company/kikakusho";
export const COMPANY_PAGE_SIZE = 20;
/** 서버가 잠들어 있으면 깨어나는 데 1분쯤 걸려서 넉넉히 */
export const COMPANY_TIMEOUT_MS = 70_000;

export const RESEARCH_STATUSES = ["pending", "queued", "running", "done", "failed", "skipped"] as const;
export type ResearchStatus = (typeof RESEARCH_STATUSES)[number];
export const RESEARCH_STRENGTHS = ["strong", "medium", "weak"] as const;
export type ResearchStrength = (typeof RESEARCH_STRENGTHS)[number];

export interface CompanyEntryItem {
  readonly id: string;
  readonly createdAt: string;
  /** 응모자 표시 (이름 · 메일 대신. 같은 사람이면 같은 표시) */
  readonly entrant: string;
  readonly hitokoto: string;
  /** ③ ひとことで言うと？ */
  readonly summary: string;
  readonly status: ResearchStatus;
  readonly strength: ResearchStrength | null;
}

export interface CompanyList {
  readonly items: readonly CompanyEntryItem[];
  readonly hasMore: boolean;
  readonly counts: { readonly entries: number; readonly researched: number };
}

export interface ResearchSourceView {
  readonly n: number;
  readonly url: string;
  readonly title: string;
  /** 보여 줄 도메인 */
  readonly host: string;
}

export interface CompanyEntryView {
  readonly id: string;
  readonly createdAt: string;
  readonly entrant: string;
  readonly theme: string;
  readonly hitokoto: string;
  readonly fields: Readonly<Record<KikakushoFieldKey, KikakushoFieldView>>;
  /** 응모자가 확인 화면에서 AI 의 초안을 직접 고친 칸 (없으면 빈 목록) */
  readonly edited: readonly KikakushoFieldKey[];
  readonly status: ResearchStatus;
  readonly strength: ResearchStrength | null;
  /** 다 된 보고서 (없으면 null) */
  readonly report: string | null;
  readonly sources: readonly ResearchSourceView[];
  readonly searches: number;
  readonly finishedAt: string | null;
}

/** 실패의 종류: 화면이 알맞은 안내를 골라요 */
export type CompanyFailure =
  /** 접속 코드가 없거나 틀려요 (401) */
  | { readonly kind: "code" }
  /** 틀린 코드가 많아서 잠시 막혔어요 (429). retryAfterSec = 다시 해도 되는 때까지의 초 */
  | { readonly kind: "locked"; readonly retryAfterSec: number | null }
  /** 기업용 화면이 꺼져 있어요 (503) */
  | { readonly kind: "off" }
  /** 그 기획서가 없어요 (404 · 400) */
  | { readonly kind: "not_found" }
  /** 서버에 닿지 않았거나, 시간이 넘었거나, 알 수 없는 답이에요 */
  | { readonly kind: "network" };

export type CompanyOutcome<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly failure: CompanyFailure };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function str(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function statusOf(value: unknown): ResearchStatus | null {
  return typeof value === "string" && (RESEARCH_STATUSES as readonly string[]).includes(value) ? (value as ResearchStatus) : null;
}

function strengthOf(value: unknown): ResearchStrength | null {
  return typeof value === "string" && (RESEARCH_STRENGTHS as readonly string[]).includes(value) ? (value as ResearchStrength) : null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 서버의 목록(200)을 화면용 모양으로. 모양이 틀리면 null (틀린 항목 하나는 빼요) */
export function parseCompanyList(json: unknown): CompanyList | null {
  if (!isRecord(json) || !Array.isArray(json.items) || !isRecord(json.counts)) return null;
  const items = json.items.flatMap((raw): CompanyEntryItem[] => {
    if (!isRecord(raw) || !isRecord(raw.research)) return [];
    const id = str(raw.id);
    const status = statusOf(raw.research.status);
    if (id === null || !UUID.test(id) || status === null) return [];
    return [
      {
        id,
        createdAt: str(raw.createdAt) ?? "",
        entrant: str(raw.entrant) ?? "",
        hitokoto: str(raw.hitokoto) ?? "",
        summary: str(raw.summary) ?? "",
        status,
        strength: strengthOf(raw.research.strength),
      },
    ];
  });
  const count = (value: unknown) => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0);
  return { items, hasMore: json.hasMore === true, counts: { entries: count(json.counts.entries), researched: count(json.counts.researched) } };
}

/** "https://www.env.go.jp/a?b" → "www.env.go.jp". http(s) 가 아니거나 빈칸이 있으면 null (core 에는 URL 이 없어서 정규식으로) */
function hostOf(url: string): string | null {
  if (/\s/.test(url) || url.length > 2048) return null;
  const match = /^https?:\/\/(?:[^/?#@]*@)?([^/?#:@]+)(?::\d{1,5})?(?:[/?#]|$)/i.exec(url);
  return match ? match[1].toLowerCase() : null;
}

/** 서버의 상세(200)를 화면용 모양으로. 모양이 틀리면 null */
export function parseCompanyEntry(json: unknown): CompanyEntryView | null {
  if (!isRecord(json) || !isRecord(json.fields) || !isRecord(json.research)) return null;
  const id = str(json.id);
  const status = statusOf(json.research.status);
  if (id === null || !UUID.test(id) || status === null) return null;
  const rawFields = json.fields;
  const fields = {} as Record<KikakushoFieldKey, KikakushoFieldView>;
  for (const key of KIKAKUSHO_FIELD_KEYS) {
    const field = rawFields[key];
    if (!isRecord(field)) return null;
    fields[key] = { text: (str(field.text) ?? "").trim(), added: splitSentences(str(field.added) ?? "") };
  }
  const research = json.research;
  const sources = Array.isArray(research.sources)
    ? research.sources.flatMap((raw): ResearchSourceView[] => {
        if (!isRecord(raw) || typeof raw.n !== "number" || !Number.isInteger(raw.n)) return [];
        const url = str(raw.url);
        const host = url === null ? null : hostOf(url);
        if (url === null || host === null) return [];
        return [{ n: raw.n, url, title: str(raw.title)?.trim() || host, host }];
      })
    : [];
  const report = status === "done" ? str(research.report) : null;
  return {
    id,
    createdAt: str(json.createdAt) ?? "",
    entrant: str(json.entrant) ?? "",
    theme: str(json.theme) ?? "",
    hitokoto: str(json.hitokoto) ?? "",
    fields,
    edited: Array.isArray(json.edited) ? KIKAKUSHO_FIELD_KEYS.filter((key) => (json.edited as unknown[]).includes(key)) : [],
    status,
    strength: strengthOf(research.strength),
    report: report !== null && report.trim() !== "" ? report : null,
    sources,
    searches: typeof research.searches === "number" && Number.isInteger(research.searches) && research.searches >= 0 ? research.searches : 0,
    finishedAt: str(research.finishedAt),
  };
}

function retryAfterOf(value: string | null): number | null {
  if (value === null || !/^[0-9]{1,6}$/.test(value.trim())) return null;
  return Number(value.trim());
}

async function failureOf(res: Awaited<ReturnType<FetchLike>>): Promise<CompanyFailure> {
  if (res.status === 401) return { kind: "code" };
  if (res.status === 429) {
    let bodyRetryAfter: number | null = null;
    try {
      const json = await res.json();
      const error = isRecord(json) && isRecord(json.error) ? json.error : null;
      if (typeof error?.retryAfter === "number" && Number.isInteger(error.retryAfter) && error.retryAfter > 0) bodyRetryAfter = error.retryAfter;
    } catch {
      // 본문을 읽지 못해도 막힌 것으로 안내해요
    }
    return { kind: "locked", retryAfterSec: retryAfterOf(res.headers.get("Retry-After")) ?? bodyRetryAfter };
  }
  if (res.status === 503) return { kind: "off" };
  if (res.status === 404 || res.status === 400) return { kind: "not_found" };
  return { kind: "network" };
}

function authHeaders(code: string): Record<string, string> {
  return { Authorization: `Bearer ${code.trim()}` };
}

/** 접속 코드는 빈칸 없는 한 덩어리예요 (붙여 넣을 때 따라온 앞뒤 빈칸은 떼요) */
export function normalizeAccessCode(raw: string): string | null {
  const code = raw.trim();
  return code !== "" && !/\s/.test(code) && code.length <= 200 ? code : null;
}

export async function fetchCompanyList(
  baseUrl: string,
  code: string,
  fetchImpl: FetchLike,
  options: { readonly offset?: number; readonly limit?: number } = {},
): Promise<CompanyOutcome<CompanyList>> {
  if (normalizeAccessCode(code) === null) return { ok: false, failure: { kind: "code" } };
  const limit = options.limit ?? COMPANY_PAGE_SIZE;
  const offset = options.offset ?? 0;
  try {
    const res = await fetchImpl(`${apiBaseUrl(baseUrl)}${COMPANY_KIKAKUSHO_API_PATH}?limit=${limit}&offset=${offset}`, { method: "GET", headers: authHeaders(code) });
    if (!res.ok) return { ok: false, failure: await failureOf(res) };
    const list = parseCompanyList(await res.json());
    return list ? { ok: true, value: list } : { ok: false, failure: { kind: "network" } };
  } catch {
    return { ok: false, failure: { kind: "network" } };
  }
}

export async function fetchCompanyEntry(baseUrl: string, code: string, id: string, fetchImpl: FetchLike): Promise<CompanyOutcome<CompanyEntryView>> {
  if (normalizeAccessCode(code) === null) return { ok: false, failure: { kind: "code" } };
  if (!UUID.test(id)) return { ok: false, failure: { kind: "not_found" } };
  try {
    const res = await fetchImpl(`${apiBaseUrl(baseUrl)}${COMPANY_KIKAKUSHO_API_PATH}/${encodeURIComponent(id)}`, { method: "GET", headers: authHeaders(code) });
    if (!res.ok) return { ok: false, failure: await failureOf(res) };
    const view = parseCompanyEntry(await res.json());
    return view ? { ok: true, value: view } : { ok: false, failure: { kind: "network" } };
  } catch {
    return { ok: false, failure: { kind: "network" } };
  }
}

// ───────── 보고서를 그릴 모양 ─────────

export type ReportInline = { readonly type: "text"; readonly text: string } | { readonly type: "cite"; readonly n: number };
export type ReportBlock =
  | { readonly type: "heading"; readonly inlines: readonly ReportInline[] }
  | { readonly type: "item"; readonly inlines: readonly ReportInline[] }
  | { readonly type: "para"; readonly inlines: readonly ReportInline[] };

/** 「…だ[1][2]。」 → 글 · 출처 번호(목록에 있는 번호만) */
function inlinesOf(line: string, known: ReadonlySet<number>): ReportInline[] {
  const plain = line.replace(/\*\*(.+?)\*\*/g, "$1").replace(/__(.+?)__/g, "$1");
  const inlines: ReportInline[] = [];
  let rest = plain;
  for (;;) {
    const match = /\[(\d{1,3})\]/.exec(rest);
    if (!match) break;
    const n = Number(match[1]);
    const before = rest.slice(0, match.index);
    if (known.has(n)) {
      if (before) inlines.push({ type: "text", text: before });
      inlines.push({ type: "cite", n });
    } else {
      inlines.push({ type: "text", text: before + match[0] });
    }
    rest = rest.slice(match.index + match[0].length);
  }
  if (rest) inlines.push({ type: "text", text: rest });
  // 이웃한 글은 하나로
  return inlines.reduce<ReportInline[]>((acc, inline) => {
    const last = acc[acc.length - 1];
    if (inline.type === "text" && last?.type === "text") acc[acc.length - 1] = { type: "text", text: last.text + inline.text };
    else acc.push(inline);
    return acc;
  }, []);
}

/**
 * 보고서(「## 見出し」 · 「- 項目」 · 문단 · [1])를 블록으로 나눠요. HTML 은 만들지 않아요.
 * dropStrengthLine = 1행의 「根拠の強さ：…」를 빼요 (화면이 따로 표시를 그릴 때)
 */
export function parseReport(report: string, sourceNumbers: readonly number[], options: { readonly dropStrengthLine?: boolean } = {}): ReportBlock[] {
  const known = new Set(sourceNumbers);
  const blocks: ReportBlock[] = [];
  for (const raw of report.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (line === "") continue;
    if (options.dropStrengthLine && /^根拠の強さ\s*[:：]/.test(line)) continue;
    const heading = /^#{1,6}\s+(.+)$/.exec(line);
    if (heading) {
      blocks.push({ type: "heading", inlines: inlinesOf(heading[1], known) });
      continue;
    }
    const item = /^(?:[-*・•]\s*)(.+)$/.exec(line);
    if (item && !/^\*\*/.test(line)) {
      blocks.push({ type: "item", inlines: inlinesOf(item[1], known) });
      continue;
    }
    if (/^\d{1,2}[.)．）]\s*\S/.test(line)) {
      blocks.push({ type: "item", inlines: inlinesOf(line, known) });
      continue;
    }
    blocks.push({ type: "para", inlines: inlinesOf(line, known) });
  }
  return blocks;
}

// ───────── 화면 문구 키 ─────────

export const RESEARCH_STATUS_KEYS: Readonly<Record<ResearchStatus, MessageKey>> = {
  pending: "company.status.waiting",
  queued: "company.status.waiting",
  running: "company.status.running",
  done: "company.status.done",
  failed: "company.status.failed",
  skipped: "company.status.skipped",
};

export const RESEARCH_STATUS_NOTE_KEYS: Readonly<Record<Exclude<ResearchStatus, "done">, MessageKey>> = {
  pending: "company.statusNote.waiting",
  queued: "company.statusNote.waiting",
  running: "company.statusNote.running",
  failed: "company.statusNote.failed",
  skipped: "company.statusNote.skipped",
};

export const RESEARCH_STRENGTH_KEYS: Readonly<Record<ResearchStrength, MessageKey>> = {
  strong: "company.strength.strong",
  medium: "company.strength.medium",
  weak: "company.strength.weak",
};

/** 실패를 안내 문구로. minutes = 다시 해도 되는 때까지의 분(올림, 1분 이상) */
export function companyFailureMessage(failure: CompanyFailure): { key: MessageKey; params?: { minutes?: number } } {
  switch (failure.kind) {
    case "code":
      return { key: "company.error.code" };
    case "locked":
      return { key: "company.error.locked", params: { minutes: Math.max(1, Math.ceil((failure.retryAfterSec ?? 900) / 60)) } };
    case "off":
      return { key: "company.error.off" };
    case "not_found":
      return { key: "company.error.notFound" };
    case "network":
      return { key: "company.error.network" };
  }
}
