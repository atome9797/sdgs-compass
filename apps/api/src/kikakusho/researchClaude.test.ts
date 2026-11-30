// 진짜 SDK(@anthropic-ai/sdk)의 스트리밍으로 만든 요청이 문서의 모양과 맞는지, HTTP 만 가짜(SSE)로 바꿔서 확인해요 (API 키 · 네트워크 없이)
// - 웹 검색 도구(web_search_20250305) · effort · 스트리밍
// - 서버 쪽 검색이 길어져 멈추면(pause_turn) 받은 답을 그대로 assistant 로 붙여서 이어 불러요
import { describe, expect, it } from "vitest";
import { KikakushoUpstreamError } from "./generate";
import { normalizeKikakusho } from "./normalize";
import { RESEARCH_MAX_TOKENS, RESEARCH_SYSTEM_PROMPT, createClaudeResearchModel, researchKikakusho } from "./research";
import { EXAMPLE_OK } from "./rules";

interface Captured {
  url: string;
  body: Record<string, unknown>;
}

type Event = Record<string, unknown> & { type: string };

function sse(events: readonly Event[]): Response {
  const body = events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join("");
  return new Response(body, { status: 200, headers: { "content-type": "text/event-stream", "request-id": "req_test" } });
}

function fakeFetch(responses: (() => Response)[]) {
  const captured: Captured[] = [];
  const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    captured.push({ url, body: JSON.parse(String(init?.body)) as Record<string, unknown> });
    const next = responses.shift();
    if (!next) throw new Error("no more fake responses");
    return next();
  }) as typeof globalThis.fetch;
  return { fetch, captured };
}

const start = (inputTokens: number): Event => ({
  type: "message_start",
  message: { id: "msg_test", type: "message", role: "assistant", model: "claude-opus-5-5", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: inputTokens, output_tokens: 1 } },
});
const end = (stopReason: string, outputTokens: number, searches: number): Event[] => [
  { type: "message_delta", delta: { stop_reason: stopReason, stop_sequence: null }, usage: { output_tokens: outputTokens, server_tool_use: { web_search_requests: searches } } },
  { type: "message_stop" },
];

/** 1회째: 생각 → 「調べます」 → 검색 → 결과 → 멈춤(pause_turn) */
const firstTurn = (): Response =>
  sse([
    start(1200),
    { type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "", signature: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "signature_delta", signature: "sig_1" } },
    { type: "content_block_stop", index: 0 },
    { type: "content_block_start", index: 1, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 1, delta: { type: "text_delta", text: "データを調べます。" } },
    { type: "content_block_stop", index: 1 },
    { type: "content_block_start", index: 2, content_block: { type: "server_tool_use", id: "srvtoolu_1", name: "web_search", input: {} } },
    { type: "content_block_delta", index: 2, delta: { type: "input_json_delta", partial_json: '{"query":"学食 食べ残し 量"}' } },
    { type: "content_block_stop", index: 2 },
    {
      type: "content_block_start",
      index: 3,
      content_block: {
        type: "web_search_tool_result",
        tool_use_id: "srvtoolu_1",
        content: [{ type: "web_search_result", url: "https://www.env.go.jp/a", title: "環境省 食品ロス", encrypted_content: "enc_1", page_age: null }],
      },
    },
    { type: "content_block_stop", index: 3 },
    ...end("pause_turn", 150, 1),
  ]);

/** 2회째: 인용이 붙은 보고서 → 끝 */
const secondTurn = (): Response =>
  sse([
    start(5200),
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "根拠の強さ：ふつう\n## 要点\n- 学食の食べ残しは多い" } },
    {
      type: "content_block_delta",
      index: 0,
      delta: { type: "citations_delta", citation: { type: "web_search_result_location", url: "https://www.env.go.jp/a", title: "環境省 食品ロス", cited_text: "食品ロスは…", encrypted_index: "idx_1" } },
    },
    { type: "content_block_stop", index: 0 },
    { type: "content_block_start", index: 1, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 1, delta: { type: "text_delta", text: "。\n## 企業が確かめること\n- 〔未確認〕" } },
    { type: "content_block_stop", index: 1 },
    ...end("end_turn", 900, 0),
  ]);

const input = { theme: "学食の食べ残しを減らすには？", hitokoto: "ごはんの量を選べるようにする", kikakusho: normalizeKikakusho(JSON.parse(JSON.stringify(EXAMPLE_OK))) };

describe("createClaudeResearchModel (진짜 SDK + 가짜 SSE)", () => {
  it("웹 검색 · effort max 로 스트리밍하고, pause_turn 이면 받은 답을 붙여 이어 불러요", async () => {
    const { fetch, captured } = fakeFetch([firstTurn, secondTurn]);
    const model = createClaudeResearchModel({ apiKey: "test-key", model: "claude-opus-5-5", effort: "max", maxSearches: 8, maxRetries: 0, fetch });
    const result = await researchKikakusho(input, model);

    expect(captured).toHaveLength(2);
    const [first, second] = captured;
    expect(first.url).toMatch(/\/v1\/messages$/);
    expect(first.body.model).toBe("claude-opus-5-5");
    expect(first.body.max_tokens).toBe(RESEARCH_MAX_TOKENS);
    expect(first.body.stream).toBe(true);
    expect(first.body.system).toBe(RESEARCH_SYSTEM_PROMPT);
    expect(first.body.output_config).toEqual({ effort: "max" });
    // Opus 5.5 는 생각(adaptive)이 늘 켜져 있어요: thinking 을 보내지 않아요 (disabled 는 400)
    expect(first.body).not.toHaveProperty("thinking");
    expect(first.body.tools).toEqual([
      { type: "web_search_20250305", name: "web_search", max_uses: 8, user_location: { type: "approximate", country: "JP", timezone: "Asia/Tokyo" } },
    ]);
    expect((first.body.messages as unknown[]).length).toBe(1);

    // 2회째: 사용자 메시지 + 1회째의 답 그대로(생각의 서명 · 검색 · 결과의 encrypted_content 포함)
    const messages = second.body.messages as { role: string; content: unknown }[];
    expect(messages.map((m) => m.role)).toEqual(["user", "assistant"]);
    expect(messages[1].content).toEqual([
      { type: "thinking", thinking: "", signature: "sig_1" },
      { type: "text", text: "データを調べます。" },
      { type: "server_tool_use", id: "srvtoolu_1", name: "web_search", input: { query: "学食 食べ残し 量" } },
      {
        type: "web_search_tool_result",
        tool_use_id: "srvtoolu_1",
        content: [{ type: "web_search_result", url: "https://www.env.go.jp/a", title: "環境省 食品ロス", encrypted_content: "enc_1", page_age: null }],
      },
    ]);

    expect(result.report).toBe("根拠の強さ：ふつう\n## 要点\n- 学食の食べ残しは多い[1]。\n## 企業が確かめること\n- 〔未確認〕");
    expect(result.sources).toEqual([{ n: 1, url: "https://www.env.go.jp/a", title: "環境省 食品ロス" }]);
    expect(result.strength).toBe("medium");
    expect(result.usage).toEqual({ inputTokens: 6400, outputTokens: 1050, searches: 1 });
  });

  it("API 가 오류로 답하면 상태 번호만 담은 KikakushoUpstreamError", async () => {
    const { fetch } = fakeFetch([
      () => new Response(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "credit balance is too low" } }), { status: 400, headers: { "content-type": "application/json" } }),
    ]);
    const model = createClaudeResearchModel({ apiKey: "test-key", model: "claude-opus-5-5", effort: "max", maxSearches: 8, maxRetries: 0, fetch });
    const error = await researchKikakusho(input, model).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(KikakushoUpstreamError);
    expect((error as KikakushoUpstreamError).status).toBe(400);
  });

  it("스트림 도중의 오류(과부하)는 상태 번호 없이 넘겨요 (나중에 다시)", async () => {
    const { fetch } = fakeFetch([() => sse([start(100), { type: "error", error: { type: "overloaded_error", message: "Overloaded" } }])]);
    const model = createClaudeResearchModel({ apiKey: "test-key", model: "claude-opus-5-5", effort: "max", maxSearches: 8, maxRetries: 0, fetch });
    const error = await researchKikakusho(input, model).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(KikakushoUpstreamError);
  });

  it("부르는 쪽이 멈추면(signal) 요청도 멈춰요", async () => {
    const controller = new AbortController();
    const fetch = (async (_input: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      })) as typeof globalThis.fetch;
    const model = createClaudeResearchModel({ apiKey: "test-key", model: "claude-opus-5-5", effort: "max", maxSearches: 8, maxRetries: 0, fetch });
    const pending = researchKikakusho(input, model, controller.signal).catch((e: unknown) => e);
    controller.abort();
    expect(await pending).toBeInstanceOf(KikakushoUpstreamError);
  });
});
