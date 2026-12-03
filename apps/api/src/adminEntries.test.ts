// 운영팀의 응모 목록 표 (buildEntriesTable): 일본 시간 · 응모 기간 · 같은 사람의 최신 · 일본어 판정 · 근거 보고서의 상태 (사람 · 메일은 가짜 값)
import { describe, expect, it } from "vitest";
import { type AdminEntryRow, ENTRY_COLUMNS, ID_COLUMN, buildEntriesTable, formatJst } from "./adminEntries";
import { applyEdits } from "./kikakusho/edits";
import { normalizeKikakusho } from "./kikakusho/normalize";
import { fieldText } from "./kikakusho/render";
import { AI_ADDED_MARK, EXAMPLE_NO_METHOD, EXAMPLE_OK, FIELD_KEYS, FIELD_LABELS } from "./kikakusho/rules";

const OK = normalizeKikakusho(JSON.parse(JSON.stringify(EXAMPLE_OK)));
const NO_METHOD = normalizeKikakusho(JSON.parse(JSON.stringify(EXAMPLE_NO_METHOD)));
const NOW = new Date("2026-12-01T01:00:00Z");
const column = (name: string) => ENTRY_COLUMNS.indexOf(name);

let n = 0;
function row(entrantId: string, createdAt: string, extra: Partial<AdminEntryRow> = {}): AdminEntryRow {
  n += 1;
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    createdAt: new Date(createdAt),
    entrantId,
    entrant: entrantId.slice(0, 6).toUpperCase(),
    name: `テスト ${entrantId}`,
    email: `${entrantId}@example.com`,
    eligibility: "ok",
    hitokoto: `ひとこと ${n}`,
    kikakusho: OK,
    researchStatus: null,
    researchStrength: null,
    ...extra,
  };
}

describe("formatJst", () => {
  it("일본 시간(UTC+9)의 「年/月/日 時:分」", () => {
    expect(formatJst(new Date("2026-11-30T10:41:59Z"))).toBe("2026/11/30 19:41");
    expect(formatJst(new Date("2026-12-03T14:59:00Z"))).toBe("2026/12/03 23:59");
    expect(formatJst(new Date("2026-12-03T15:00:00Z"))).toBe("2026/12/04 00:00");
  });
});

describe("buildEntriesTable", () => {
  it("열: 일시 · 기간 · 최신 · 이름 · 메일 · 판정 · 한마디 · ①〜⑥ … ID, 그 뒤에 본인이 고친 칸(12/2 추가 — 이미 쓰는 시트의 열이 밀리지 않게 맨 뒤). 칸은 모두 글자", () => {
    expect(ENTRY_COLUMNS.slice(0, 7)).toEqual(["応募日時（日本時間）", "受付期間", "同じ人の最新", "名前", "メール", "AIの判定（参考）", "ひとこと"]);
    expect(ENTRY_COLUMNS.slice(7, 13)).toEqual(FIELD_KEYS.map((key) => FIELD_LABELS[key]));
    expect(ENTRY_COLUMNS.slice(-5)).toEqual([ID_COLUMN, "本人が直した欄", "直す前のAIの案", "原文の言語", "原文の企画書"]);

    const entry = row("aaaa1111", "2026-11-30T10:41:00Z");
    const table = buildEntriesTable({ rows: [entry], total: 1 }, { now: NOW });
    expect(table.columns).toEqual(ENTRY_COLUMNS);
    const [cells] = table.rows;
    expect(cells).toHaveLength(ENTRY_COLUMNS.length);
    for (const cell of cells) expect(typeof cell).toBe("string");
    expect(cells.slice(0, 7)).toEqual(["2026/11/30 19:41", "○", "○", "テスト aaaa1111", "aaaa1111@example.com", "対象", entry.hitokoto]);
    expect(cells[column(ID_COLUMN)]).toBe(entry.id);
    expect(cells[column("応募者コード")]).toBe("AAAA11");
    expect(cells[column("本人が直した欄")]).toBe("");
    expect(cells[column("直す前のAIの案")]).toBe("");
    expect(cells[column("原文の言語")]).toBe("");
    expect(cells[column("原文の企画書")]).toBe("");
  });

  it("한국어로 만든 기획서(12/3 추가): 6칸은 일본어 번역, 한마디 칸에 번역을 붙이고, 원문은 맨 뒤 「原文の企画書」. 번역하지 못했으면 그렇다고", () => {
    const koFields = Object.fromEntries(FIELD_KEYS.map((key) => [key, { text: `한국어 ${key}.`, added: "" }])) as typeof OK.fields;
    const translated = {
      ...OK,
      lang: "ko",
      source: { hitokoto: "편의점 봉투", reason: "", fields: koFields, questions: ["어디서?"] },
      hitokotoJa: "コンビニの袋",
    };
    const done = row("kkkk1111", "2026-11-30T10:41:00Z", { hitokoto: "편의점 봉투", kikakusho: translated });
    const failed = row("kkkk2222", "2026-11-30T10:42:00Z", { hitokoto: "한국어 한마디", kikakusho: { ...OK, fields: koFields, lang: "ko", translationFailed: true } });
    const table = buildEntriesTable({ rows: [done, failed], total: 2 }, { now: NOW });
    const [a, b] = table.rows;
    expect(a[column("ひとこと")]).toBe("편의점 봉투\n（日本語訳）コンビニの袋");
    expect(a[column(FIELD_LABELS.action)]).toBe(fieldText(OK.fields.action));
    expect(a[column("原文の言語")]).toBe("韓国語");
    expect(a[column("原文の企画書")]).toBe(FIELD_KEYS.map((key) => `${FIELD_LABELS[key].split(" ")[0]} 한국어 ${key}.`).join("\n"));
    expect(b[column("ひとこと")]).toBe("한국어 한마디");
    expect(b[column(FIELD_LABELS.action)]).toBe("한국어 action.");
    expect(b[column("原文の言語")]).toBe("韓国語（翻訳できませんでした）");
    expect(b[column("原文の企画書")]).toBe("");
  });

  it("본인이 고친 칸: 칸에는 고친 글, 「本人が直した欄」에 번호, 「直す前のAIの案」에 고치기 전의 AI 의 글 (줄마다)", () => {
    const { kikakusho } = applyEdits(OK, { metric: "1週間の重さ。", action: "量を選べるようにする。" });
    const [cells] = buildEntriesTable({ rows: [row("gggg7777", "2026-12-02T03:00:00Z", { kikakusho })], total: 1 }, { now: NOW }).rows;
    expect(cells[column(FIELD_LABELS.action)]).toBe("量を選べるようにする。");
    expect(cells[column("本人が直した欄")]).toBe("④、⑥");
    expect(cells[column("直す前のAIの案")]).toBe(`④ ${fieldText(OK.fields.action)}\n⑥ ${fieldText(OK.fields.metric)}`);
  });

  it("6칸은 보여 줄 글로 (AI 가 보탠 문장에는 표시). 질문은 「・」 줄, 경고는 일본어", () => {
    const kikakusho = {
      ...OK,
      fields: { ...OK.fields, firstStep: { text: "まず1週間ためす", added: "結果を表にする。" } },
      questions: ["どこで試しますか？", "だれと？"],
      warnings: ["needs_check", "too_long"],
    };
    const [cells] = buildEntriesTable({ rows: [row("bbbb2222", "2026-11-30T11:00:00Z", { kikakusho })], total: 1 }, { now: NOW }).rows;
    expect(cells[column(FIELD_LABELS.firstStep)]).toBe(`まず1週間ためす。結果を表にする${AI_ADDED_MARK}。`);
    expect(cells[column(FIELD_LABELS.summary)]).toBe(fieldText(OK.fields.summary));
    expect(cells[column("AIからの質問")]).toBe("・どこで試しますか？\n・だれと？");
    expect(cells[column("確認が必要なこと")]).toBe("〔要確認〕がある、長い");
  });

  it("대상이 아닌 응모: 칸은 비고 판정 · 이유만. 모양이 틀린 기획서도 빈칸으로 (던지지 않아요)", () => {
    const table = buildEntriesTable(
      {
        rows: [row("cccc3333", "2026-11-30T12:00:00Z", { eligibility: "no_method", kikakusho: NO_METHOD }), row("dddd4444", "2026-11-30T12:30:00Z", { eligibility: "needs_review", kikakusho: null })],
        total: 2,
      },
      { now: NOW },
    );
    const [noMethod, broken] = table.rows;
    expect(noMethod[column("AIの判定（参考）")]).toBe("方法がない");
    expect(noMethod[column("判定の理由")]).toBe(NO_METHOD.reason);
    for (const key of FIELD_KEYS) expect(noMethod[column(FIELD_LABELS[key])]).toBe("");
    // 근거 보고서는 대상만 조사해요 → 빈칸
    expect(noMethod[column("根拠レポート")]).toBe("");
    expect(broken[column("AIの判定（参考）")]).toBe("要確認");
    for (const key of FIELD_KEYS) expect(broken[column(FIELD_LABELS[key])]).toBe("");
  });

  it("응모 기간: 11/29 0:00 전은 受付前, 12/3 23:59:59 까지 ○, 12/4 0:00 부터 締切後. 같은 사람의 최신은 기간 안 · 빼지 않은 것 중에서", () => {
    const before = row("eeee5555", "2026-11-28T14:59:59Z");
    const older = row("eeee5555", "2026-11-30T01:00:00Z");
    const last = row("eeee5555", "2026-12-03T14:59:59Z");
    const after = row("eeee5555", "2026-12-03T15:00:00Z");
    const hidden = row("ffff6666", "2026-12-01T00:00:00Z", { researchStatus: "hidden" });
    const other = row("ffff6666", "2026-11-30T05:00:00Z");
    const table = buildEntriesTable({ rows: [after, last, hidden, other, older, before], total: 6 }, { now: NOW });
    const period = table.rows.map((cells) => cells[column("受付期間")]);
    const latest = table.rows.map((cells) => cells[column("同じ人の最新")]);
    expect(period).toEqual(["締切後", "○", "○", "○", "○", "受付前"]);
    expect(latest).toEqual(["", "○", "", "○", "", ""]);
    expect(table.rows[2][column("根拠レポート")]).toBe("除外（運営）");
    // 기간 안 · 빼지 않은 것: last · other · older = 3건, 2명
    expect(table.inPeriod).toBe(3);
    expect(table.entrants).toBe(2);
    expect(table.summary).toBe("最終更新 2026/12/01 10:00（日本時間）｜受付期間内の応募 3件（2人）｜全部で 6件｜締切 2026/12/03 23:59");
    expect(table.truncated).toBe(false);
  });

  it("근거 보고서: 줄이 없으면 調査待ち, 다 되면 レポートあり + 강도 (다 되기 전에는 강도를 비워요)", () => {
    const rows = [
      row("gggg7777", "2026-11-30T01:00:00Z"),
      row("gggg7778", "2026-11-30T02:00:00Z", { researchStatus: "done", researchStrength: "strong" }),
      row("gggg7779", "2026-11-30T03:00:00Z", { researchStatus: "running", researchStrength: "weak" }),
      row("gggg7780", "2026-11-30T04:00:00Z", { researchStatus: "skipped" }),
      row("gggg7781", "2026-11-30T05:00:00Z", { researchStatus: "failed" }),
      row("gggg7782", "2026-11-30T06:00:00Z", { researchStatus: "done", researchStrength: "medium" }),
    ];
    const table = buildEntriesTable({ rows, total: rows.length }, { now: NOW });
    expect(table.rows.map((cells) => [cells[column("根拠レポート")], cells[column("根拠の強さ")]])).toEqual([
      ["調査待ち", ""],
      ["レポートあり", "強い"],
      ["調査中", ""],
      ["書き直し前", ""],
      ["調査できず", ""],
      ["レポートあり", "ふつう"],
    ]);
  });

  it("DB 에 더 있으면 (상한에 걸리면) truncated 와 한 줄 안내", () => {
    const table = buildEntriesTable({ rows: [row("hhhh8888", "2026-11-30T01:00:00Z")], total: 2500 }, { now: NOW });
    expect(table.truncated).toBe(true);
    expect(table.total).toBe(2500);
    expect(table.summary.endsWith("｜新しい1件だけ表示")).toBe(true);
  });

  it("응모가 없어도 표의 머리글과 요약은 있어요", () => {
    const table = buildEntriesTable({ rows: [], total: 0 }, { now: NOW });
    expect(table.rows).toEqual([]);
    expect(table.columns).toEqual(ENTRY_COLUMNS);
    expect(table.summary).toContain("受付期間内の応募 0件（0人）｜全部で 0件");
  });
});
