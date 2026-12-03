// 한마디 → 기획서. 입력 확인 → 연락처 가리기 → Claude API → 결과 확인 → 글로 만들기.
// Claude 를 부르는 부분(KikakushoModel)은 바꿔 끼울 수 있어서, 시험은 API 키 없이 돌아요.
import Anthropic from "@anthropic-ai/sdk";
import { jsonSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/json-schema";
import type { KikakushoEffort } from "./config";
import { type Kikakusho, KikakushoFormatError, normalizeKikakusho, refusedKikakusho } from "./normalize";
import { renderMarkdown, renderPlainText } from "./render";
import { KIKAKUSHO_SCHEMA, MAX_HITOKOTO_LENGTH, MAX_THEME_LENGTH, type OutputLang, RULES_VERSION, buildUserMessage, kikakushoSystemPrompt, outputLangOf } from "./rules";
import { type ScrubbedKind, scrubPersonalInfo } from "./scrub";

export interface KikakushoUsage {
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cacheReadTokens: number;
  readonly cacheWriteTokens: number;
}

export interface ModelResult {
  /** Structured Outputs 로 받은 JSON (확인 전). 받지 못했으면 null */
  readonly output: unknown;
  readonly stopReason: string | null;
  readonly model: string;
  readonly usage: KikakushoUsage;
}

/** AI 에 보내는 것. schema 가 없으면 기획서의 모양(KIKAKUSHO_SCHEMA), 있으면 그 모양으로 받아요 (번역 · translate.ts) */
export interface ModelPrompt {
  readonly system: string;
  readonly user: string;
  readonly schema?: Record<string, unknown>;
}

/** AI 를 부르는 창구. 운영에서는 Claude API, 시험에서는 가짜를 끼워요 */
export interface KikakushoModel {
  generate(prompt: ModelPrompt): Promise<ModelResult>;
}

export interface KikakushoRequest {
  readonly hitokoto: string;
  readonly theme: string;
  /** 기획서를 쓰는 말 (없으면 일본어). 한국어 화면은 ko */
  readonly lang?: OutputLang;
}

export interface KikakushoResult {
  readonly kikakusho: Kikakusho;
  /** AI 에 보낸 한마디 (연락처를 가린 뒤) */
  readonly hitokoto: string;
  /** 한마디에서 가린 것의 종류 */
  readonly maskedInInput: readonly ScrubbedKind[];
  /** DM 에 붙여 넣는 글 (대상일 때만) */
  readonly plainText: string | null;
  /** 견본과 같은 표 (대상일 때만) */
  readonly markdown: string | null;
  /** 기획서를 쓴 말 */
  readonly lang: OutputLang;
  readonly model: string;
  readonly rulesVersion: string;
  readonly usage: KikakushoUsage;
}

/** 입력이 틀렸어요 (400) */
export class KikakushoInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KikakushoInputError";
  }
}

/** AI 의 답을 쓸 수 없어요 (끝까지 쓰지 못했거나, 모양이 틀렸어요) */
export class KikakushoModelError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KikakushoModelError";
  }
}

/** Claude API 에 닿지 않았거나, API 가 오류로 답했어요 (키가 틀림 · 요청이 너무 많음 · 서버 오류 등) */
export class KikakushoUpstreamError extends Error {
  /** API 가 돌려준 HTTP 상태. 닿지 않았으면 null */
  readonly status: number | null;
  constructor(message: string, status: number | null) {
    super(message);
    this.name = "KikakushoUpstreamError";
    this.status = status;
  }
}

const MAX_TOKENS = 4096;

export function createClaudeModel(options: {
  readonly apiKey: string;
  readonly model: string;
  readonly effort: KikakushoEffort;
  readonly timeoutMs?: number;
  readonly maxRetries?: number;
  /** 시험에서 HTTP 를 바꿔 끼워요 (보내는 요청의 모양을 확인해요) */
  readonly fetch?: typeof globalThis.fetch;
}): KikakushoModel {
  const client = new Anthropic({ apiKey: options.apiKey, timeout: options.timeoutMs ?? 60_000, maxRetries: options.maxRetries ?? 2, fetch: options.fetch });
  const format = jsonSchemaOutputFormat(KIKAKUSHO_SCHEMA);
  const formats = new Map<Record<string, unknown>, ReturnType<typeof jsonSchemaOutputFormat>>();
  const formatOf = (schema: Record<string, unknown> | undefined) => {
    if (schema === undefined) return format;
    let found = formats.get(schema);
    if (found === undefined) {
      found = jsonSchemaOutputFormat(schema as Parameters<typeof jsonSchemaOutputFormat>[0]);
      formats.set(schema, found);
    }
    return found;
  };
  return {
    async generate({ system, user, schema }) {
      let message;
      try {
        message = await client.messages.parse({
          model: options.model,
          max_tokens: MAX_TOKENS,
          // 규칙(system)은 매번 같아서, 여러 건을 이어서 만들 때는 캐시에서 읽어요
          system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
          messages: [{ role: "user", content: user }],
          output_config: { format: formatOf(schema), effort: options.effort },
        });
      } catch (error) {
        // SDK 의 오류는 상태 번호만 남겨서 넘겨요 (요청 내용은 싣지 않아요)
        if (error instanceof Anthropic.APIError) throw new KikakushoUpstreamError(`Claude API error (${error.name})`, typeof error.status === "number" ? error.status : null);
        throw error;
      }
      return {
        output: message.parsed_output,
        stopReason: message.stop_reason,
        model: message.model,
        usage: {
          inputTokens: message.usage.input_tokens,
          outputTokens: message.usage.output_tokens,
          cacheReadTokens: message.usage.cache_read_input_tokens ?? 0,
          cacheWriteTokens: message.usage.cache_creation_input_tokens ?? 0,
        },
      };
    },
  };
}

/** 앞뒤 빈칸을 없애고, 줄바꿈은 빈칸 하나로 (한마디는 1~2문장이에요) */
function oneLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function checkKikakushoRequest(input: { readonly hitokoto?: unknown; readonly theme?: unknown; readonly lang?: unknown }): KikakushoRequest {
  if (typeof input.hitokoto !== "string") throw new KikakushoInputError("hitokoto must be a string");
  if (typeof input.theme !== "string") throw new KikakushoInputError("theme must be a string");
  const hitokoto = oneLine(input.hitokoto);
  const theme = oneLine(input.theme);
  if (hitokoto === "") throw new KikakushoInputError("hitokoto is empty");
  if (theme === "") throw new KikakushoInputError("theme is empty");
  if (hitokoto.length > MAX_HITOKOTO_LENGTH) throw new KikakushoInputError(`hitokoto must be at most ${MAX_HITOKOTO_LENGTH} characters`);
  if (theme.length > MAX_THEME_LENGTH) throw new KikakushoInputError(`theme must be at most ${MAX_THEME_LENGTH} characters`);
  return { hitokoto, theme, lang: outputLangOf(input.lang) };
}

export async function generateKikakusho(request: KikakushoRequest, model: KikakushoModel): Promise<KikakushoResult> {
  const { hitokoto, theme, lang = "ja" } = checkKikakushoRequest(request);
  const scrubbed = scrubPersonalInfo(hitokoto);
  const result = await model.generate({ system: kikakushoSystemPrompt(lang), user: buildUserMessage(theme, scrubbed.text) });

  let kikakusho: Kikakusho;
  if (result.stopReason === "refusal") {
    kikakusho = refusedKikakusho();
  } else if (result.stopReason === "max_tokens" || result.output === null || result.output === undefined) {
    throw new KikakushoModelError(`the model did not finish (stop_reason: ${result.stopReason ?? "none"})`);
  } else {
    try {
      kikakusho = normalizeKikakusho(result.output);
    } catch (error) {
      if (error instanceof KikakushoFormatError) throw new KikakushoModelError(`unusable output: ${error.message}`);
      throw error;
    }
  }

  return {
    kikakusho,
    hitokoto: scrubbed.text,
    maskedInInput: scrubbed.removed,
    plainText: renderPlainText(scrubbed.text, kikakusho),
    markdown: renderMarkdown(scrubbed.text, kikakusho),
    lang,
    model: result.model,
    rulesVersion: RULES_VERSION,
    usage: result.usage,
  };
}
