// 확인 화면에서 응모자가 고친 칸을 기획서에 넣어요 (POST /v1/kikakusho/confirm 의 fields, 2026-12-02 추가).
// - 마음에 들지 않으면 AI 를 다시 부르지 않고, 칸을 직접 고쳐서 응모할 수 있어요
// - 고친 칸은 응모자의 글이에요: text 에 고친 글, added 는 비워요. 응모자가 남겨 둔 「（AIが足した案）」 표시는 글 그대로 남아요
// - 고치기 전의 AI 의 칸은 original 에 남겨요 (운영팀이 비교할 수 있게. 응모자 · 기업의 화면에는 보내지 않아요)
// - 연락처처럼 보이는 것은 AI 의 결과와 같이 가려요. 줄바꿈 · 빈칸은 하나로 접어요 (다른 칸과 같은 모양)
import { type Kikakusho, type KikakushoField, type KikakushoWarning, LONG_TOTAL } from "./normalize";
import { fieldText } from "./render";
import { FIELD_KEYS, type FieldKey, NEEDS_CHECK_MARK } from "./rules";
import { scrubPersonalInfo } from "./scrub";

/** 한 칸에 쓸 수 있는 글자 수 (줄바꿈 · 빈칸을 하나로 접은 뒤 UTF-16 단위) */
export const MAX_EDIT_LENGTH = 3000;

/** 고친 칸: 키 → 고친 글 (줄바꿈 · 빈칸을 접은 뒤). 고치지 않은 칸은 없어요 */
export type KikakushoEdits = Readonly<Partial<Record<FieldKey, string>>>;

/** 고친 칸이 있는 기획서. DB 의 kikakusho(jsonb)에 이 모양 그대로 남아요 */
export interface EditedKikakusho extends Kikakusho {
  /** 응모자가 고친 칸 (FIELD_KEYS 순서) */
  readonly edited: readonly FieldKey[];
  /** 고치기 전의 AI 의 칸 (고친 칸만) */
  readonly original: Readonly<Partial<Record<FieldKey, KikakushoField>>>;
}

/** 고친 칸의 모양이 틀렸어요 (400 invalid_edit) */
export class KikakushoEditError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KikakushoEditError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 줄바꿈 · 빈칸을 하나로 접고 앞뒤 빈칸을 빼요 (한마디와 같은 방법) */
function oneLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function isFieldKey(key: string): key is FieldKey {
  return (FIELD_KEYS as readonly string[]).includes(key);
}

/** 요청의 fields 를 확인해요. 없으면(undefined · null) 고친 칸 없음. 틀리면 KikakushoEditError */
export function parseEdits(raw: unknown): KikakushoEdits {
  if (raw === undefined || raw === null) return {};
  if (!isRecord(raw)) throw new KikakushoEditError("fields must be an object");
  const edits: Partial<Record<FieldKey, string>> = {};
  for (const [key, value] of Object.entries(raw)) {
    // 응모자가 보낸 키는 되돌려 보내지 않아요
    if (!isFieldKey(key)) throw new KikakushoEditError("fields has an unknown key");
    if (typeof value !== "string") throw new KikakushoEditError(`fields.${key} must be a string`);
    const text = oneLine(value);
    if (text === "") throw new KikakushoEditError(`fields.${key} is empty`);
    if (text.length > MAX_EDIT_LENGTH) throw new KikakushoEditError(`fields.${key} must be at most ${MAX_EDIT_LENGTH} characters`);
    edits[key] = text;
  }
  return edits;
}

/** 고친 칸을 넣은 기획서와, 실제로 바뀐 칸. 바뀐 칸이 없으면 기획서를 그대로 돌려줘요 */
export function applyEdits(kikakusho: Kikakusho, edits: KikakushoEdits): { readonly kikakusho: Kikakusho | EditedKikakusho; readonly edited: readonly FieldKey[] } {
  const fields = { ...kikakusho.fields } as Record<FieldKey, KikakushoField>;
  const original: Partial<Record<FieldKey, KikakushoField>> = {};
  const edited: FieldKey[] = [];
  let masked = false;
  for (const key of FIELD_KEYS) {
    const value = edits[key];
    if (value === undefined) continue;
    const before = kikakusho.fields[key];
    // AI 의 글(표시 포함)과 같으면 고치지 않은 것으로 봐요 → AI 의 칸과 표시가 그대로 남아요
    if (value === oneLine(fieldText(before))) continue;
    const scrubbed = scrubPersonalInfo(value);
    if (scrubbed.removed.length > 0) masked = true;
    fields[key] = { text: scrubbed.text, added: "" };
    original[key] = before;
    edited.push(key);
  }
  if (edited.length === 0) return { kikakusho, edited };

  // 칸의 글로 정하는 경고는 고친 뒤의 글로 다시 봐요. 나머지(AI 가 답한 모양에 대한 것)는 그대로
  const kept = kikakusho.warnings.filter((warning) => warning !== "needs_check" && warning !== "too_long");
  const warnings = new Set<KikakushoWarning>(kept);
  const all = FIELD_KEYS.flatMap((key) => [fields[key].text, fields[key].added]);
  if (all.some((value) => value.includes(NEEDS_CHECK_MARK))) warnings.add("needs_check");
  if (all.join("").length > LONG_TOTAL) warnings.add("too_long");
  if (masked) warnings.add("personal_info_masked");

  const next: EditedKikakusho = { ...kikakusho, fields, warnings: [...warnings], edited, original };
  return { kikakusho: next, edited };
}

/** DB 에서 읽은 kikakusho(jsonb)의 고친 칸 (모양이 틀리면 빈 목록) */
export function editedKeysOf(kikakusho: unknown): FieldKey[] {
  if (!isRecord(kikakusho) || !Array.isArray(kikakusho.edited)) return [];
  const edited = kikakusho.edited.filter((key): key is FieldKey => typeof key === "string" && isFieldKey(key));
  return FIELD_KEYS.filter((key) => edited.includes(key));
}
