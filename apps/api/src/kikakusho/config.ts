// 한마디 → 기획서 AI 의 환경 변수. 모두 선택이에요: ANTHROPIC_API_KEY 가 없으면 AI 는 꺼진 채로 서버가 떠요.
// 비밀값(ANTHROPIC_API_KEY · ADMIN_API_TOKEN)은 저장소에 넣지 않고 실행 환경(호스팅의 비밀값 설정, 내 컴퓨터의 .env)에서만 줘요.
// 오류 문장에는 값 자체를 싣지 않아요.
import { ConfigError } from "../config";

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
}

const MIN_ADMIN_TOKEN_LENGTH = 32;

function secret(name: string, raw: string | undefined): string | null {
  const value = (raw ?? "").trim();
  if (value === "") return null;
  if (/\s/.test(value)) throw new ConfigError(`${name} 에 빈칸이 들어 있어요. 값을 다시 복사해 주세요`);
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

  const rawLimit = (source.KIKAKUSHO_HOURLY_LIMIT ?? "").trim();
  let hourlyLimit = 60;
  if (rawLimit !== "") {
    if (!/^[0-9]+$/.test(rawLimit)) throw new ConfigError("KIKAKUSHO_HOURLY_LIMIT 은(는) 숫자여야 해요");
    hourlyLimit = Number(rawLimit);
    if (hourlyLimit < 1 || hourlyLimit > 1000) throw new ConfigError("KIKAKUSHO_HOURLY_LIMIT 은(는) 1~1000 사이여야 해요");
  }

  return {
    apiKey: secret("ANTHROPIC_API_KEY", source.ANTHROPIC_API_KEY),
    model,
    effort: rawEffort as KikakushoEffort,
    adminToken,
    hourlyLimit,
  };
}
