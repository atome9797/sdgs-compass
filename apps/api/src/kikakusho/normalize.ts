// AI 가 돌려준 JSON 을 확인하고 정리해요. Structured Outputs 로 모양은 맞춰 오지만, 내용의 약속(규칙)은 여기서 한 번 더 지켜요.
// - 대상이 아니라고 본 한마디(ok 이외)는 6칸을 비워요 (방법을 AI 가 대신 만들지 않게)
// - ③에는 보탠 문장을 두지 않아요
// - 사람이 확인해야 할 것(〔要確認〕, 너무 긴 글, 연락처처럼 보이는 것)은 warnings 로 알려요
import { AI_ADDED_MARK, ELIGIBILITIES, type Eligibility, FIELD_KEYS, type FieldKey, NEEDS_CHECK_MARK } from "./rules";
import { scrubPersonalInfo } from "./scrub";

export interface KikakushoField {
  /** 한마디에서 읽어 낼 수 있는 것 */
  readonly text: string;
  /** AI 가 보탠 문장 (없으면 빈 문자열). 보여 줄 때 문장마다 「（AIが足した案）」를 붙여요 */
  readonly added: string;
}

export type KikakushoWarning =
  /** 〔要確認〕 이 있어요: 사람이 확인해서 채우거나 지워요 */
  | "needs_check"
  /** 전체가 길어요 (기준은 300자 정도) */
  | "too_long"
  /** ③에 보탠 문장이 와서 지웠어요 */
  | "summary_added_removed"
  /** 대상이 아닌데 칸이 채워져 와서 비웠어요 */
  | "fields_cleared"
  /** 결과에 연락처처럼 보이는 것이 있어서 가렸어요 */
  | "personal_info_masked"
  /** AI 가 답하지 않았어요 (운영팀이 직접 읽어요) */
  | "refused";

export interface Kikakusho {
  readonly eligibility: Eligibility;
  /** ok 이외일 때 그 이유 (한 문장) */
  readonly reason: string;
  readonly fields: Readonly<Record<FieldKey, KikakushoField>>;
  /** 응모자에게 물어보면 기획서가 좋아지는 질문 (0~3개) */
  readonly questions: readonly string[];
  readonly warnings: readonly KikakushoWarning[];
}

export class KikakushoFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KikakushoFormatError";
  }
}

const MAX_FIELD_LENGTH = 200;
const MAX_REASON_LENGTH = 200;
const MAX_QUESTION_LENGTH = 100;
const MAX_QUESTIONS = 3;
/** 운영 가이드의 기준은 「全体で300字ほど」. 넉넉히 450자를 넘으면 알려요 (본인이 고친 기획서에도 같은 기준) */
export const LONG_TOTAL = 450;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function str(value: unknown, where: string): string {
  if (typeof value !== "string") throw new KikakushoFormatError(`${where} must be a string`);
  return value.trim();
}

function clip(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value;
}

/** AI 가 표시를 직접 붙여 오면 떼어요 (표시는 그릴 때 한 번만 붙여요) */
function withoutMark(value: string): string {
  return value.split(AI_ADDED_MARK).join("");
}

export function normalizeKikakusho(raw: unknown): Kikakusho {
  if (!isRecord(raw)) throw new KikakushoFormatError("output must be an object");
  const eligibility = raw.eligibility;
  if (typeof eligibility !== "string" || !(ELIGIBILITIES as readonly string[]).includes(eligibility)) {
    throw new KikakushoFormatError("eligibility is not one of the allowed values");
  }
  const warnings = new Set<KikakushoWarning>();
  let masked = false;
  const mask = (value: string): string => {
    const result = scrubPersonalInfo(value);
    if (result.removed.length > 0) masked = true;
    return result.text;
  };

  const fields = {} as Record<FieldKey, KikakushoField>;
  for (const key of FIELD_KEYS) {
    const field = raw[key];
    if (!isRecord(field)) throw new KikakushoFormatError(`${key} must be an object`);
    const text = mask(clip(withoutMark(str(field.text, `${key}.text`)), MAX_FIELD_LENGTH));
    const added = mask(clip(withoutMark(str(field.added, `${key}.added`)), MAX_FIELD_LENGTH));
    fields[key] = { text, added };
  }

  if (fields.summary.added !== "") {
    fields.summary = { text: fields.summary.text, added: "" };
    warnings.add("summary_added_removed");
  }

  const ok = eligibility === "ok";
  if (!ok && FIELD_KEYS.some((key) => fields[key].text !== "" || fields[key].added !== "")) {
    for (const key of FIELD_KEYS) fields[key] = { text: "", added: "" };
    warnings.add("fields_cleared");
  }
  if (ok && FIELD_KEYS.every((key) => fields[key].text === "")) {
    throw new KikakushoFormatError("eligibility is ok but every field is empty");
  }

  const reason = ok ? "" : mask(clip(str(raw.reason, "reason"), MAX_REASON_LENGTH));

  if (!Array.isArray(raw.questions)) throw new KikakushoFormatError("questions must be an array");
  const questions = raw.questions
    .filter((q): q is string => typeof q === "string")
    .map((q) => mask(clip(q.trim(), MAX_QUESTION_LENGTH)))
    .filter((q) => q !== "")
    .slice(0, MAX_QUESTIONS);

  const all = FIELD_KEYS.flatMap((key) => [fields[key].text, fields[key].added]);
  if (all.some((value) => value.includes(NEEDS_CHECK_MARK))) warnings.add("needs_check");
  if (all.join("").length > LONG_TOTAL) warnings.add("too_long");
  if (masked) warnings.add("personal_info_masked");

  return { eligibility: eligibility as Eligibility, reason, fields, questions, warnings: [...warnings] };
}

/** AI 가 답하지 않았을 때(거절 등): 칸을 비우고 운영팀이 직접 읽게 해요 */
export function refusedKikakusho(): Kikakusho {
  const fields = {} as Record<FieldKey, KikakushoField>;
  for (const key of FIELD_KEYS) fields[key] = { text: "", added: "" };
  return {
    eligibility: "needs_review",
    reason: "AIが答えませんでした。運営チームで読んでください。",
    fields,
    questions: [],
    warnings: ["refused"],
  };
}
