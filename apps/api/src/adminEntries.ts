// 운영팀이 퀘스트 응모를 구글 스프레드시트로 보는 표 (GET /v1/admin/quest/entries → apps/api/sheets/quest-entries.gs).
// - 이름 · 메일이 들어 있어서 관리자 토큰으로만 열어요 (app.ts). 서버 기록에는 건수만 남겨요
// - 시트에 그대로 붙이는 모양으로 만들어요: 날짜는 일본 시간 글자, 판정 · 상태는 일본어. 계산은 모두 여기서 해요(시험할 수 있게)
// - 입상 연락 · 상품 안내에만 써요. 시트도 2027-01-31 까지 지워요 (docs/ai-kikakusho.md 의 「응모 기록」)
import { QUEST_EVENT } from "@sdgs-compass/core/questEvent";
import { editedKeysOf } from "./kikakusho/edits";
import { fieldText } from "./kikakusho/render";
import { FIELD_KEYS, FIELD_LABELS, type FieldKey } from "./kikakusho/rules";
import { ENTRANT_LABEL_SQL, type QueryPool } from "./researchStore";

/** 한 번에 내보내는 최대 건수. 넘으면 새것부터 이만큼만 (truncated: true) */
export const MAX_EXPORT_ROWS = 2000;
/** 시트가 「運営メモ」를 다시 붙일 때 쓰는 열 (apps/api/sheets/quest-entries.gs 와 같은 이름) */
export const ID_COLUMN = "ID";

/** DB 의 한 줄 (응모 + 응모자 + 근거 보고서의 상태) */
export interface AdminEntryRow {
  readonly id: string;
  readonly createdAt: Date;
  /** 같은 사람을 묶을 때만 써요 (표에는 싣지 않아요) */
  readonly entrantId: string;
  /** 기업용 화면과 같은 응모자 표시 (md5 의 앞 6자리) */
  readonly entrant: string;
  readonly name: string;
  readonly email: string;
  readonly eligibility: string;
  readonly hitokoto: string;
  /** quest.entries.kikakusho (jsonb) 그대로 */
  readonly kikakusho: unknown;
  /** quest.research 의 상태 · 근거의 강도 (줄이 없으면 null) */
  readonly researchStatus: string | null;
  readonly researchStrength: string | null;
}

export interface AdminEntriesPage {
  /** 새것부터 */
  readonly rows: readonly AdminEntryRow[];
  /** DB 에 있는 전체 건수 */
  readonly total: number;
}

export interface AdminEntriesReader {
  list(limit: number): Promise<AdminEntriesPage>;
}

/** 시트에 붙이는 표. columns · rows 는 모두 글자예요 */
export interface EntriesTable {
  readonly generatedAt: string;
  /** 시트의 1행에 쓰는 한 줄 (최종 갱신 · 건수 · 마감) */
  readonly summary: string;
  readonly total: number;
  /** 응모 기간 안 · 운영팀이 빼지 않은 것 */
  readonly inPeriod: number;
  /** 그중 사람 수 */
  readonly entrants: number;
  readonly truncated: boolean;
  readonly columns: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

export const ENTRY_COLUMNS: readonly string[] = [
  "応募日時（日本時間）",
  "受付期間",
  "同じ人の最新",
  "名前",
  "メール",
  "AIの判定（参考）",
  "ひとこと",
  ...FIELD_KEYS.map((key) => FIELD_LABELS[key]),
  "判定の理由",
  "AIからの質問",
  "確認が必要なこと",
  "根拠レポート",
  "根拠の強さ",
  "応募者コード",
  ID_COLUMN,
  // 2026-12-02 추가: 확인 화면에서 본인이 고친 칸. 이미 쓰고 있는 시트의 열 너비가 어긋나지 않게 맨 뒤에 붙여요
  "本人が直した欄",
  "直す前のAIの案",
  // 2026-12-03 추가: 한국어 화면에서 만든 기획서. 위의 6칸 · 理由 · 質問은 심사용 일본어 번역이고, 한국어 원문은 여기에 있어요
  "原文の言語",
  "原文の企画書",
];

const ELIGIBILITY_LABELS: Readonly<Record<string, string>> = { ok: "対象", no_method: "方法がない", off_theme: "テーマ外", needs_review: "要確認" };
// 기업용 화면(packages/core/src/messages/company.ts)과 같은 말
const RESEARCH_LABELS: Readonly<Record<string, string>> = {
  queued: "調査待ち",
  running: "調査中",
  done: "レポートあり",
  failed: "調査できず",
  skipped: "書き直し前",
  hidden: "除外（運営）",
};
const STRENGTH_LABELS: Readonly<Record<string, string>> = { strong: "強い", medium: "ふつう", weak: "弱い" };
const WARNING_LABELS: Readonly<Record<string, string>> = {
  needs_check: "〔要確認〕がある",
  too_long: "長い",
  summary_added_removed: "③のAIの追記を消した",
  fields_cleared: "対象外なので欄を空にした",
  personal_info_masked: "連絡先らしいものを伏せた",
  refused: "AIが答えなかった",
};

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 2026-11-30T10:41:00Z → 「2026/11/30 19:41」 (일본 시간. 글자끼리 정렬해도 시간 순서예요) */
export function formatJst(date: Date): string {
  const d = new Date(date.getTime() + JST_OFFSET_MS);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}/${two(d.getUTCMonth() + 1)}/${two(d.getUTCDate())} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringOf(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function stringsOf(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim() !== "") : [];
}

/** 칸의 모양({ text, added })에서 글. 모양이 틀리면 빈 글 */
function textOf(field: unknown): string {
  return isRecord(field) ? fieldText({ text: stringOf(field.text), added: stringOf(field.added) }) : "";
}

/** DB 의 kikakusho(jsonb)에서 한 칸의 글. 모양이 틀리면 빈 글 */
function fieldOf(kikakusho: unknown, key: FieldKey): string {
  const fields = isRecord(kikakusho) && isRecord(kikakusho.fields) ? kikakusho.fields : {};
  return textOf(fields[key]);
}

/** 「④ どうする？」 → 「④」 */
function fieldNumber(key: FieldKey): string {
  return FIELD_LABELS[key].split(" ")[0] ?? key;
}

/** 본인이 고친 칸의 고치기 전(AI 의 칸): 「④ …」를 줄마다 */
function originalsOf(kikakusho: unknown, edited: readonly FieldKey[]): string {
  const original = isRecord(kikakusho) && isRecord(kikakusho.original) ? kikakusho.original : {};
  return edited
    .map((key) => {
      const text = textOf(original[key]);
      return text === "" ? "" : `${fieldNumber(key)} ${text}`;
    })
    .filter((line) => line !== "")
    .join("\n");
}

/** 한국어로 만든 기획서인지 · 번역했는지 */
function sourceLanguageOf(kikakusho: unknown): string {
  if (!isRecord(kikakusho) || kikakusho.lang !== "ko") return "";
  return kikakusho.translationFailed === true ? "韓国語（翻訳できませんでした）" : "韓国語";
}

/** 한마디 칸: 한국어로 쓴 한마디는 아래에 일본어 번역을 붙여요 */
function hitokotoOf(hitokoto: string, kikakusho: unknown): string {
  const translated = isRecord(kikakusho) ? stringOf(kikakusho.hitokotoJa).trim() : "";
  return translated === "" ? hitokoto : `${hitokoto}\n（日本語訳）${translated}`;
}

/** 한국어 원문의 6칸: 「① …」를 줄마다 (번역했을 때만) */
function sourceFieldsOf(kikakusho: unknown): string {
  const source = isRecord(kikakusho) && isRecord(kikakusho.source) && isRecord(kikakusho.source.fields) ? kikakusho.source.fields : null;
  if (source === null) return "";
  return FIELD_KEYS.map((key) => {
    const text = textOf(source[key]);
    return text === "" ? "" : `${fieldNumber(key)} ${text}`;
  })
    .filter((line) => line !== "")
    .join("\n");
}

type Period = "before" | "open" | "after";

function periodOf(createdAt: Date, opensAt: number, closesAt: number): Period {
  const t = createdAt.getTime();
  if (t < opensAt) return "before";
  return t < closesAt ? "open" : "after";
}

const PERIOD_LABELS: Readonly<Record<Period, string>> = { before: "受付前", open: "○", after: "締切後" };

export interface TableOptions {
  readonly now: Date;
  /** 시험에서 바꿔 끼워요. 기본은 packages/core 의 QUEST_EVENT */
  readonly opensAt?: string;
  readonly closesAt?: string;
}

/** DB 의 줄들 → 시트의 표 */
export function buildEntriesTable(page: AdminEntriesPage, options: TableOptions): EntriesTable {
  const opensAt = Date.parse(options.opensAt ?? QUEST_EVENT.opensAt);
  const closesAt = Date.parse(options.closesAt ?? QUEST_EVENT.closesAt);
  const counted = (row: AdminEntryRow) => row.researchStatus !== "hidden" && periodOf(row.createdAt, opensAt, closesAt) === "open";

  // 같은 사람의 응모 중 가장 새것 (기간 안 · 운영팀이 뺀 것은 빼고)
  const latest = new Map<string, AdminEntryRow>();
  for (const row of page.rows) {
    if (!counted(row)) continue;
    const seen = latest.get(row.entrantId);
    if (seen === undefined || row.createdAt.getTime() > seen.createdAt.getTime()) latest.set(row.entrantId, row);
  }
  const inPeriod = page.rows.filter(counted).length;

  const rows = page.rows.map((row) => {
    const k = row.kikakusho;
    const questions = isRecord(k) ? stringsOf(k.questions) : [];
    const warnings = isRecord(k) ? stringsOf(k.warnings) : [];
    const edited = editedKeysOf(k);
    // 근거 보고서는 대상(ok)만 조사해요. 줄이 아직 없으면 「調査待ち」, 대상이 아니면 빈칸
    const research = row.researchStatus !== null ? (RESEARCH_LABELS[row.researchStatus] ?? row.researchStatus) : row.eligibility === "ok" ? "調査待ち" : "";
    return [
      formatJst(row.createdAt),
      PERIOD_LABELS[periodOf(row.createdAt, opensAt, closesAt)],
      latest.get(row.entrantId) === row ? "○" : "",
      row.name,
      row.email,
      ELIGIBILITY_LABELS[row.eligibility] ?? row.eligibility,
      hitokotoOf(row.hitokoto, k),
      ...FIELD_KEYS.map((key) => fieldOf(k, key)),
      isRecord(k) ? stringOf(k.reason) : "",
      questions.map((question) => `・${question}`).join("\n"),
      warnings.map((warning) => WARNING_LABELS[warning] ?? warning).join("、"),
      research,
      row.researchStatus === "done" && row.researchStrength !== null ? (STRENGTH_LABELS[row.researchStrength] ?? "") : "",
      row.entrant,
      row.id,
      edited.map(fieldNumber).join("、"),
      originalsOf(k, edited),
      sourceLanguageOf(k),
      sourceFieldsOf(k),
    ];
  });

  const truncated = page.total > page.rows.length;
  const summary = [
    `最終更新 ${formatJst(options.now)}（日本時間）`,
    `受付期間内の応募 ${inPeriod}件（${latest.size}人）`,
    `全部で ${page.total}件`,
    `締切 ${formatJst(new Date(closesAt - 60 * 1000))}`,
    ...(truncated ? [`新しい${page.rows.length}件だけ表示`] : []),
  ].join("｜");

  return { generatedAt: options.now.toISOString(), summary, total: page.total, inPeriod, entrants: latest.size, truncated, columns: ENTRY_COLUMNS, rows };
}

// ───────── PostgreSQL ─────────

// 서버의 DB 세션은 읽기 전용이에요. 읽기만 하는 질의 하나 (전체 건수는 창 함수로 같이)
const LIST = `
SELECT e.id, e.created_at, e.entrant_id, ${ENTRANT_LABEL_SQL} AS entrant, p.display_name, p.email,
       e.eligibility, e.hitokoto, e.kikakusho, r.status AS research_status, r.strength AS research_strength,
       count(*) OVER () AS total
FROM quest.entries e
JOIN quest.entrants p ON p.id = e.entrant_id
LEFT JOIN quest.research r ON r.entry_id = e.id
ORDER BY e.created_at DESC, e.id
LIMIT $1`;

function dateOf(value: unknown): Date {
  if (value instanceof Date) return value;
  return new Date(String(value));
}

export function createPgAdminEntriesReader(pool: Pick<QueryPool, "query">): AdminEntriesReader {
  return {
    async list(limit) {
      const { rows } = await pool.query(LIST, [limit]);
      return {
        rows: rows.map((row) => ({
          id: String(row.id),
          createdAt: dateOf(row.created_at),
          entrantId: String(row.entrant_id),
          entrant: String(row.entrant),
          name: String(row.display_name),
          email: String(row.email),
          eligibility: String(row.eligibility),
          hitokoto: String(row.hitokoto),
          kikakusho: row.kikakusho,
          researchStatus: typeof row.research_status === "string" ? row.research_status : null,
          researchStrength: typeof row.research_strength === "string" ? row.research_strength : null,
        })),
        // 줄이 없으면 창 함수도 없어요 → 0
        total: rows.length > 0 ? Number(rows[0].total) : 0,
      };
    },
  };
}
