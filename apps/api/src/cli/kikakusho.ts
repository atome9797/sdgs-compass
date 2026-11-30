// 운영팀이 내 컴퓨터에서 한마디를 기획서로 바꾸는 명령이에요. 서버 · DB 없이 Claude API 만 써요.
//
//   npm run kikakusho -- "ひとこと"                    (저장소 맨 위에서)
//   npm run kikakusho -- --in hitokoto.txt             (한 줄에 한마디 하나. 빈 줄과 # 로 시작하는 줄은 건너뛰어요)
//   (선택) --theme "テーマ"   --json (결과를 JSON 배열로)
//
// API 키는 apps/api/.env 의 ANTHROPIC_API_KEY 에서 읽어요 (.env 는 커밋하지 않아요).
// 한마디만 넣어요: 계정 이름 · 닉네임 · 대화 내용은 넣지 않아요 (모집 요강의 약속).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { ConfigError } from "../config";
import { loadKikakushoConfig } from "../kikakusho/config";
import { type KikakushoResult, KikakushoInputError, KikakushoModelError, KikakushoUpstreamError, createClaudeModel, generateKikakusho } from "../kikakusho/generate";
import type { KikakushoWarning } from "../kikakusho/normalize";
import type { Eligibility } from "../kikakusho/rules";

/** 퀘스트 #01 의 테마. 다른 퀘스트에서는 --theme 로 바꿔요 */
export const DEFAULT_THEME = "身のまわりのプラスチックごみを、1つ減らすアイデア";

const USAGE = `使い方:
  npm run kikakusho -- "ひとこと"
  npm run kikakusho -- --in hitokoto.txt      (1行に1つ。空の行と # で始まる行は読みません)
  オプション: --theme "テーマ"（今は「${DEFAULT_THEME}」）  --json
ひとことの文だけを入れてください。アカウント名・ニックネーム・会話は入れません。`;

const ELIGIBILITY_TEXT: Readonly<Record<Eligibility, string>> = {
  ok: "対象",
  no_method: "対象外の目安（減らす方法が書かれていない）",
  off_theme: "対象外の目安（テーマと関係がない）",
  needs_review: "運営チームが先に読む",
};

const WARNING_TEXT: Readonly<Record<KikakushoWarning, string>> = {
  needs_check: "〔要確認〕があります。自分で確かめて入れるか、消してください",
  too_long: "全体が長めです（目安は300字ほど）",
  summary_added_removed: "③にAIが足した文が来たので、消しました",
  fields_cleared: "対象外の目安なので、欄を空にしました",
  personal_info_masked: "AIの答えの中の連絡先のようなものを伏せました",
  refused: "AIが答えませんでした。運営チームで読んでください",
};

function printReadable(result: KikakushoResult): void {
  const k = result.kikakusho;
  console.log(`判定の目安（決めるのは運営チーム）：${ELIGIBILITY_TEXT[k.eligibility]}`);
  if (k.reason !== "") console.log(`理由：${k.reason}`);
  if (result.maskedInInput.length > 0) console.log("確認：ひとことの中の連絡先のようなものを伏せてから、AIに送りました");
  for (const warning of k.warnings) console.log(`確認：${WARNING_TEXT[warning]}`);
  if (result.plainText !== null) {
    console.log("");
    console.log(result.plainText);
  }
  if (k.questions.length > 0) {
    console.log("");
    console.log("応募者に聞くとよいこと：");
    for (const question of k.questions) console.log(`・${question}`);
  }
}

async function main(): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      options: { in: { type: "string" }, theme: { type: "string" }, json: { type: "boolean", default: false }, help: { type: "boolean", short: "h", default: false } },
      allowPositionals: true,
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    console.error(USAGE);
    return 2;
  }
  const { values, positionals } = parsed;
  if (values.help) {
    console.log(USAGE);
    return 0;
  }

  // npm 을 실행한 폴더 기준으로 파일을 찾아요 (npm -w 는 apps/api 에서 돌기 때문이에요)
  const base = process.env.INIT_CWD ?? process.cwd();
  const entries = positionals.map((value) => value.trim()).filter((value) => value !== "");
  if (values.in !== undefined) {
    const text = readFileSync(resolve(base, values.in), "utf8");
    entries.push(...text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== "" && !line.startsWith("#")));
  }
  if (entries.length === 0) {
    console.error(USAGE);
    return 2;
  }

  let config;
  try {
    config = loadKikakushoConfig(process.env);
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(`設定エラー：${error.message}`);
      return 1;
    }
    throw error;
  }
  if (config.apiKey === null) {
    console.error("ANTHROPIC_API_KEY がありません。apps/api/.env に入れてください（docs/ai-kikakusho.md）");
    return 1;
  }

  const model = createClaudeModel({ apiKey: config.apiKey, model: config.model, effort: config.effort });
  const theme = values.theme ?? DEFAULT_THEME;
  const results: KikakushoResult[] = [];
  const total = { input: 0, output: 0, cacheRead: 0 };
  let failures = 0;

  for (const [index, hitokoto] of entries.entries()) {
    if (!values.json) console.log(`===== ${index + 1} / ${entries.length} =====`);
    try {
      const result = await generateKikakusho({ hitokoto, theme }, model);
      total.input += result.usage.inputTokens;
      total.output += result.usage.outputTokens;
      total.cacheRead += result.usage.cacheReadTokens;
      if (values.json) results.push(result);
      else printReadable(result);
    } catch (error) {
      failures += 1;
      if (error instanceof KikakushoInputError) console.error(`入力エラー（${index + 1}件目）：${error.message}`);
      else if (error instanceof KikakushoUpstreamError) console.error(`Claude API エラー（${index + 1}件目、${error.status ?? "接続できない"}）：キーと残高を確かめて、時間をおいてもう一度試してください`);
      else if (error instanceof KikakushoModelError) console.error(`AIの答えが使えませんでした（${index + 1}件目）：もう一度試してください`);
      else throw error;
    }
    if (!values.json) console.log("");
  }

  if (values.json) console.log(JSON.stringify(results, null, 2));
  console.error(`モデル ${config.model} ／ トークン：入力 ${total.input}（キャッシュから ${total.cacheRead}）・出力 ${total.output} ／ 失敗 ${failures}件`);
  return failures > 0 ? 1 : 0;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error instanceof Error ? `${error.name}: ${error.message}` : String(error));
    process.exitCode = 1;
  },
);
