// DB 의 한 줄(db/schema.sql 의 challenges + 딸린 표) → 앱이 쓰는 모양(packages/core 의 Challenge).
// 화면(apps/web · apps/mobile)은 지금 packages/data 의 샘플을 이 모양으로 쓰고 있어요. 서버가 같은 모양을 돌려주면 화면을 고치지 않고 바꿔 끼울 수 있어요.
// 이 파일은 순수 함수만 있어요(DB·네트워크 없음) — 시험은 challenges.test.ts.
import type { Challenge, ChallengeStatus, Participation, RewardKind, SkillId } from "@sdgs-compass/core/domain";
import type { Locale, Text } from "@sdgs-compass/core/i18n";
import type { SdgId } from "@sdgs-compass/core/sdg";

/** pgRepo 의 질의가 돌려주는 한 줄 */
export interface ChallengeRow {
  id: string;
  company_id: string;
  title: string;
  summary: string;
  background: string | null;
  mission: string | null;
  /** 글을 쓴 언어. 반대 언어는 content_translations 에 있을 때만 붙어요 */
  source_lang: string;
  status: string;
  participation: string;
  impact_points: number;
  cover_hue: number;
  skill_name: string | null;
  /** 일본 시간(JST) 기준 날짜 YYYY-MM-DD */
  opens_on: string;
  closes_on: string;
  sdg_ids: number[];
  skills: string[];
  deliverables: string[];
  rewards: string[];
  prize_yen: number;
  applicants: number;
}

/** content_translations 의 한 줄 (entity = 'challenge') */
export interface TranslationRow {
  entity_id: string;
  field: string;
  locale: string;
  body: string;
}

// 아래 목록은 packages/core 의 타입과 어긋나면 컴파일이 안 돼요 (satisfies = 없는 값을 적으면 오류, ListsCoverCoreTypes = 빠뜨리면 오류).
// 값을 직접 가져오지 않고 타입만 가져오는 이유: 서버가 화면용 코드(문구·그림)를 함께 싣지 않게 하려고요.
const PUBLIC_STATUSES = ["open", "judging", "closed"] as const satisfies readonly ChallengeStatus[];
const PARTICIPATIONS = ["individual", "team", "both"] as const satisfies readonly Participation[];
const REWARD_KINDS = ["prize", "internship", "offer"] as const satisfies readonly RewardKind[];
const SKILLS = ["design", "marketing", "programming", "data", "research", "writing", "video", "planning", "languages", "finance"] as const satisfies readonly SkillId[];
const LOCALES = ["ja", "ko"] as const satisfies readonly Locale[];

type AssertNever<T extends never> = T;
/** 위 목록에서 빠진 값이 있으면(= packages/core 에 새 값이 생기면) 여기서 컴파일 오류가 나요 */
export type ListsCoverCoreTypes = AssertNever<
  | Exclude<ChallengeStatus, (typeof PUBLIC_STATUSES)[number]>
  | Exclude<Participation, (typeof PARTICIPATIONS)[number]>
  | Exclude<RewardKind, (typeof REWARD_KINDS)[number]>
  | Exclude<SkillId, (typeof SKILLS)[number]>
  | Exclude<Locale, (typeof LOCALES)[number]>
>;

/** 공개 목록에 나가는 상태 (초안 · 승인 대기 · 가림 처리는 나가지 않아요) */
export const PUBLIC_CHALLENGE_STATUSES: readonly string[] = PUBLIC_STATUSES;

/** DB 에 약속과 다른 값이 들어 있을 때. 응답으로는 내용을 싣지 않고 500 으로 답해요 */
export class DataShapeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DataShapeError";
  }
}

function oneOf<T extends string>(list: readonly T[], value: string, what: string): T {
  if (!(list as readonly string[]).includes(value)) throw new DataShapeError(`${what} 값이 약속과 달라요`);
  return value as T;
}

function isSdgId(n: number): n is SdgId {
  return Number.isInteger(n) && n >= 1 && n <= 17;
}

/** 한 과제의 번역을 "필드 → 언어 → 글" 로 모아요 */
export type TranslationIndex = ReadonlyMap<string, ReadonlyMap<string, ReadonlyMap<string, string>>>;

export function indexTranslations(rows: readonly TranslationRow[]): TranslationIndex {
  const byId = new Map<string, Map<string, Map<string, string>>>();
  for (const row of rows) {
    let fields = byId.get(row.entity_id);
    if (!fields) byId.set(row.entity_id, (fields = new Map()));
    let locales = fields.get(row.field);
    if (!locales) fields.set(row.field, (locales = new Map()));
    locales.set(row.locale, row.body);
  }
  return byId;
}

/** 쓴 글 + (있으면) 반대 언어의 번역 → 화면이 쓰는 Text. 번역이 없으면 쓴 글 그대로(두 언어에 똑같이 보여요) */
function localized(original: string, sourceLang: Locale, translations: ReadonlyMap<string, string> | undefined): Text {
  const other: Locale = sourceLang === "ja" ? "ko" : "ja";
  const translated = translations?.get(other);
  if (translated === undefined || translated.trim() === "") return original;
  return sourceLang === "ja" ? { ja: original, ko: translated } : { ja: translated, ko: original };
}

export function rowToChallenge(row: ChallengeRow, translations: TranslationIndex = new Map()): Challenge {
  const sourceLang = oneOf(LOCALES, row.source_lang, "source_lang");
  const fields = translations.get(row.id);
  const text = (field: string, original: string | null): Text => localized(original ?? "", sourceLang, fields?.get(field));

  const challenge: Challenge = {
    id: row.id,
    companyId: row.company_id,
    title: text("title", row.title),
    summary: text("summary", row.summary),
    background: text("background", row.background),
    mission: text("mission", row.mission),
    deliverables: [...row.deliverables],
    sdgIds: row.sdg_ids.filter(isSdgId),
    // DB 에 앱이 아직 모르는 스킬 코드가 생겨도 목록이 깨지지 않게, 아는 것만 내보내요
    skills: row.skills.filter((code): code is SkillId => (SKILLS as readonly string[]).includes(code)),
    prizeYen: row.prize_yen,
    rewards: row.rewards.map((kind) => oneOf(REWARD_KINDS, kind, "reward kind")),
    participation: oneOf(PARTICIPATIONS, row.participation, "participation"),
    impactPoints: row.impact_points,
    opensOn: row.opens_on,
    closesOn: row.closes_on,
    status: oneOf(PUBLIC_STATUSES, row.status, "status"),
    applicants: row.applicants,
    hue: row.cover_hue,
  };
  if (row.skill_name !== null && row.skill_name.trim() !== "") challenge.skillName = text("skill_name", row.skill_name);
  return challenge;
}
