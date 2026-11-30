// 진짜 SDK(@anthropic-ai/sdk)로 만든 요청이 문서의 모양과 맞는지, HTTP 만 가짜로 바꿔서 확인해요 (API 키 · 네트워크 없이)
import { describe, expect, it } from "vitest";
import { KikakushoUpstreamError, createClaudeModel, generateKikakusho } from "./generate";
import { EXAMPLE_OK, KIKAKUSHO_SYSTEM_PROMPT } from "./rules";

interface Captured {
  url: string;
  headers: Headers;
  body: Record<string, unknown>;
}

function fakeFetch(respond: () => Response) {
  const captured: Captured[] = [];
  const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    captured.push({ url, headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) as Record<string, unknown> });
    return respond();
  }) as typeof globalThis.fetch;
  return { fetch, captured };
}

function apiResponse(text: string, stopReason = "end_turn"): Response {
  const body = {
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: "claude-sonnet-5-5",
    content: [{ type: "text", text }],
    stop_reason: stopReason,
    stop_sequence: null,
    usage: { input_tokens: 2400, output_tokens: 380, cache_creation_input_tokens: 0, cache_read_input_tokens: 2200 },
  };
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json", "request-id": "req_test" } });
}

describe("createClaudeModel (진짜 SDK + 가짜 HTTP)", () => {
  it("모델 · 규칙(캐시) · Structured Outputs · effort 를 실어 보내고, 답의 JSON 을 읽어요", async () => {
    const { fetch, captured } = fakeFetch(() => apiResponse(JSON.stringify(EXAMPLE_OK)));
    const model = createClaudeModel({ apiKey: "test-key", model: "claude-sonnet-5-5", effort: "medium", maxRetries: 0, fetch });
    const result = await generateKikakusho({ hitokoto: "ごはんの量を、注文のときに3段階で選べるようにする", theme: "学食の食べ残しを減らすには？" }, model);

    expect(captured).toHaveLength(1);
    const { url, headers, body } = captured[0];
    expect(url).toMatch(/\/v1\/messages$/);
    // SDK 1.x(API 버전 2026-10-21)는 키를 Authorization 머리말로 보내요
    expect(headers.get("authorization")).toBe("Bearer test-key");
    expect(body.model).toBe("claude-sonnet-5-5");
    expect(body.system).toEqual([{ type: "text", text: KIKAKUSHO_SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }]);
    expect(body.messages).toEqual([{ role: "user", content: "【テーマ】学食の食べ残しを減らすには？\n【ひとこと】ごはんの量を、注文のときに3段階で選べるようにする" }]);
    const outputConfig = body.output_config as { effort: string; format: { type: string; schema: { required: string[] } } };
    expect(outputConfig.effort).toBe("medium");
    expect(outputConfig.format.type).toBe("json_schema");
    expect(outputConfig.format.schema.required).toContain("firstStep");

    expect(result.kikakusho.eligibility).toBe("ok");
    expect(result.usage).toEqual({ inputTokens: 2400, outputTokens: 380, cacheReadTokens: 2200, cacheWriteTokens: 0 });
    expect(result.model).toBe("claude-sonnet-5-5");
  });

  it("API 가 오류로 답하면 상태 번호만 담은 KikakushoUpstreamError", async () => {
    const { fetch } = fakeFetch(
      () => new Response(JSON.stringify({ type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }), { status: 401, headers: { "content-type": "application/json" } }),
    );
    const model = createClaudeModel({ apiKey: "wrong-key", model: "claude-sonnet-5-5", effort: "medium", maxRetries: 0, fetch });
    const error = await generateKikakusho({ hitokoto: "給水機を置く", theme: "テーマ" }, model).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(KikakushoUpstreamError);
    expect((error as KikakushoUpstreamError).status).toBe(401);
    expect((error as Error).message).not.toContain("wrong-key");
  });
});
