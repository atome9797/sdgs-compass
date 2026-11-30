// 한마디 → 기획서 AI 의 환경 변수. 모두 선택이에요: ANTHROPIC_API_KEY 가 없으면 AI 는 꺼진 채로 서버가 떠요.
// 비밀값(ANTHROPIC_API_KEY · ADMIN_API_TOKEN · COMPANY_ACCESS_CODE)은 저장소에 넣지 않고 실행 환경(호스팅의 비밀값 설정, 내 컴퓨터의 .env)에서만 줘요.
// 오류 문장에는 값 자체를 싣지 않아요.
import { ConfigError } from "../config";
import { GOOGLE_CLIENT_ID_PATTERN } from "./googleAuth";
import { DEFAULT_RESEARCH_MODEL, RESEARCH_EFFORTS, type ResearchEffort } from "./research";
import { DEFAULT_THEME, MAX_THEME_LENGTH } from "./rules";

/** 기본 모델. 속도와 품질의 균형 (docs/ai-kikakusho.md 의 「모델과 비용」) */
export const DEFAULT_KIKAKUSHO_MODEL = "claude-sonnet-5-5";
export const KIKAKUSHO_EFFORTS = ["low", "medium", "high"] as const;
export type KikakushoEffort = (typeof KIKAKUSHO_EFFORTS)[number];

export interface KikakushoConfig {
  /** Claude API 키. 없으면 null (AI 꺼짐) */
  readonly apiKey: string | null;
  readonly model: string;
  /** 생각에 쓰는 노력의 정도 (output_config.effort) */
  readonly effort: KikakushoEffort;
  /** 관리자 API(POST /v1/admin/kikakusho)의 토큰. 없으면 null (그 주소는 꺼짐) */
  readonly adminToken: string | null;
  /** 프로세스 하나가 한 시간에 AI 를 부르는 최대 횟수 (비용이 새지 않게) */
  readonly hourlyLimit: number;
  /** 웹의 「企画書にする」 버튼이 부르는 공개 주소(POST /v1/kikakusho)를 켤지. KIKAKUSHO_PUBLIC=on (Google 로그인한 사람만 써요) */
  readonly publicEnabled: boolean;
  /** 공개 주소가 쓰는 테마. 요청에서 받지 않아요 (누구나 부르는 주소라, AI 에 가는 글을 한마디 하나로 좁혀요) */
  readonly publicTheme: string;
  readonly publicLimits: PublicLimits;
  /** Google 로그인의 웹 클라이언트 ID (공개값). 없으면 공개 주소는 꺼져요 */
  readonly googleClientId: string | null;
  /** 근거 보고서 (대상 기획서마다 AI 가 웹 검색으로 근거 · 자료를 모아요. 기업용 화면에서만 보여요) */
  readonly research: ResearchConfig;
  /** 기업용 화면의 접속 코드 (GET /v1/company/kikakusho). 없으면 null (그 주소는 꺼짐) */
  readonly companyAccessCode: string | null;
}

export interface ResearchConfig {
  /** KIKAKUSHO_RESEARCH=on|off (기본 on). ANTHROPIC_API_KEY 가 없으면 켜도 돌지 않아요 */
  readonly enabled: boolean;
  readonly model: string;
  readonly effort: ResearchEffort;
  /** 하루(24시간)에 조사를 시작하는 최대 건수 — 하루 비용의 상한이에요 */
  readonly dailyLimit: number;
  /** 보고서 한 건에서 웹 검색을 쓰는 최대 횟수 */
  readonly maxSearches: number;
  /** 기획서가 들어오고 이만큼(분) 기다렸다가 조사해요. 그 사이에 같은 사람이 고쳐 쓰면 새 것만 조사해요 */
  readonly settleMinutes: number;
}

export const DEFAULT_RESEARCH: Omit<ResearchConfig, "enabled" | "model" | "effort"> = { dailyLimit: 30, maxSearches: 8, settleMinutes: 10 };

const MIN_COMPANY_CODE_LENGTH = 24;

/** 공개 주소의 횟수 제한. 프로세스 하나의 메모리에서 세요 (다시 배포하거나 다시 켜면 처음부터 세요) */
export interface PublicLimits {
  /** 같은 사람(Google 계정)이 한 시간에 */
  readonly perUserHourly: number;
  /** 모두 합쳐 한 시간에 */
  readonly hourly: number;
  /** 모두 합쳐 하루(24시간)에 — 하루 비용의 상한이에요 */
  readonly daily: number;
}

export const DEFAULT_PUBLIC_LIMITS: PublicLimits = { perUserHourly: 10, hourly: 60, daily: 200 };

const MIN_ADMIN_TOKEN_LENGTH = 32;

function secret(name: string, raw: string | undefined): string | null {
  const value = (raw ?? "").trim();
  if (value === "") return null;
  if (/\s/.test(value)) throw new ConfigError(`${name} 에 빈칸이 들어 있어요. 값을 다시 복사해 주세요`);
  return value;
}

/** 비어 있으면 fallback. 숫자가 아니거나 범위를 벗어나면 ConfigError */
function intSetting(source: Readonly<Record<string, string | undefined>>, name: string, fallback: number, min: number, max: number): number {
  const raw = (source[name] ?? "").trim();
  if (raw === "") return fallback;
  if (!/^[0-9]+$/.test(raw)) throw new ConfigError(`${name} 은(는) 숫자여야 해요`);
  const value = Number(raw);
  if (value < min || value > max) throw new ConfigError(`${name} 은(는) ${min}~${max} 사이여야 해요`);
  return value;
}

/** on · off 스위치. 비어 있으면 fallback */
function onOff(name: string, raw: string | undefined, fallback: boolean): boolean {
  const value = (raw ?? "").trim().toLowerCase();
  if (value === "") return fallback;
  if (value === "off") return false;
  if (value === "on") return true;
  throw new ConfigError(`${name} 은(는) on 또는 off 여야 해요`);
}

function researchSetting(source: Readonly<Record<string, string | undefined>>): ResearchConfig {
  const model = (source.KIKAKUSHO_RESEARCH_MODEL ?? "").trim() || DEFAULT_RESEARCH_MODEL;
  if (!/^claude-[a-z0-9.-]+$/.test(model)) throw new ConfigError("KIKAKUSHO_RESEARCH_MODEL 은 claude- 로 시작하는 모델 ID 여야 해요 (예: claude-opus-5-5)");
  const effort = (source.KIKAKUSHO_RESEARCH_EFFORT ?? "").trim() || "max";
  if (!(RESEARCH_EFFORTS as readonly string[]).includes(effort)) throw new ConfigError("KIKAKUSHO_RESEARCH_EFFORT 는 low · medium · high · xhigh · max 중 하나여야 해요");
  return {
    enabled: onOff("KIKAKUSHO_RESEARCH", source.KIKAKUSHO_RESEARCH, true),
    model,
    effort: effort as ResearchEffort,
    dailyLimit: intSetting(source, "KIKAKUSHO_RESEARCH_DAILY_LIMIT", DEFAULT_RESEARCH.dailyLimit, 1, 500),
    maxSearches: intSetting(source, "KIKAKUSHO_RESEARCH_MAX_SEARCHES", DEFAULT_RESEARCH.maxSearches, 1, 20),
    settleMinutes: intSetting(source, "KIKAKUSHO_RESEARCH_SETTLE_MINUTES", DEFAULT_RESEARCH.settleMinutes, 0, 120),
  };
}

function companyCodeSetting(raw: string | undefined): string | null {
  const code = secret("COMPANY_ACCESS_CODE", raw);
  if (code !== null && code.length < MIN_COMPANY_CODE_LENGTH) {
    throw new ConfigError(`COMPANY_ACCESS_CODE 는 ${MIN_COMPANY_CODE_LENGTH}자 이상의 무작위 문자열이어야 해요 (예: openssl rand -hex 16)`);
  }
  return code;
}

function googleClientIdSetting(raw: string | undefined): string | null {
  const value = (raw ?? "").trim();
  if (value === "") return null;
  if (!GOOGLE_CLIENT_ID_PATTERN.test(value)) throw new ConfigError("GOOGLE_CLIENT_ID 는 「숫자-글자.apps.googleusercontent.com」 모양의 웹 클라이언트 ID 여야 해요");
  return value;
}

function publicThemeSetting(raw: string | undefined): string {
  const value = (raw ?? "").trim();
  if (value === "") return DEFAULT_THEME;
  if (/[\r\n]/.test(value)) throw new ConfigError("KIKAKUSHO_PUBLIC_THEME 은(는) 한 줄이어야 해요");
  if (value.length > MAX_THEME_LENGTH) throw new ConfigError(`KIKAKUSHO_PUBLIC_THEME 은(는) ${MAX_THEME_LENGTH}자 이하여야 해요`);
  return value;
}

export function loadKikakushoConfig(source: Readonly<Record<string, string | undefined>>): KikakushoConfig {
  const model = (source.KIKAKUSHO_MODEL ?? "").trim() || DEFAULT_KIKAKUSHO_MODEL;
  if (!/^claude-[a-z0-9.-]+$/.test(model)) throw new ConfigError("KIKAKUSHO_MODEL 은 claude- 로 시작하는 모델 ID 여야 해요 (예: claude-sonnet-5-5)");

  const rawEffort = (source.KIKAKUSHO_EFFORT ?? "").trim() || "medium";
  if (!(KIKAKUSHO_EFFORTS as readonly string[]).includes(rawEffort)) throw new ConfigError("KIKAKUSHO_EFFORT 는 low · medium · high 중 하나여야 해요");

  const adminToken = secret("ADMIN_API_TOKEN", source.ADMIN_API_TOKEN);
  if (adminToken !== null && adminToken.length < MIN_ADMIN_TOKEN_LENGTH) {
    throw new ConfigError(`ADMIN_API_TOKEN 은 ${MIN_ADMIN_TOKEN_LENGTH}자 이상의 무작위 문자열이어야 해요 (예: openssl rand -hex 32)`);
  }

  const hourlyLimit = intSetting(source, "KIKAKUSHO_HOURLY_LIMIT", 60, 1, 1000);

  return {
    apiKey: secret("ANTHROPIC_API_KEY", source.ANTHROPIC_API_KEY),
    model,
    effort: rawEffort as KikakushoEffort,
    adminToken,
    hourlyLimit,
    publicEnabled: onOff("KIKAKUSHO_PUBLIC", source.KIKAKUSHO_PUBLIC, false),
    publicTheme: publicThemeSetting(source.KIKAKUSHO_PUBLIC_THEME),
    googleClientId: googleClientIdSetting(source.GOOGLE_CLIENT_ID),
    publicLimits: {
      perUserHourly: intSetting(source, "KIKAKUSHO_PUBLIC_PER_USER_HOURLY", DEFAULT_PUBLIC_LIMITS.perUserHourly, 1, 1000),
      hourly: intSetting(source, "KIKAKUSHO_PUBLIC_HOURLY_LIMIT", DEFAULT_PUBLIC_LIMITS.hourly, 1, 1000),
      daily: intSetting(source, "KIKAKUSHO_PUBLIC_DAILY_LIMIT", DEFAULT_PUBLIC_LIMITS.daily, 1, 10000),
    },
    research: researchSetting(source),
    companyAccessCode: companyCodeSetting(source.COMPANY_ACCESS_CODE),
  };
}
