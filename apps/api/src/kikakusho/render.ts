// 기획서를 사람에게 보여 줄 글로 만들어요.
// - plainText: DM 에 그대로 붙여 넣는 글 (X · Instagram 의 DM 은 표를 그리지 못해요)
// - markdown: 모집 요강의 견본과 같은 표
// AI 가 보탠 문장에는 문장마다 「（AIが足した案）」를 붙이고, 마지막에 「AI を使って整えた」 한 줄을 넣어요.
import type { Kikakusho, KikakushoField } from "./normalize";
import { AI_ADDED_MARK, AI_ADDED_NOTE, AI_NOTE, FIELD_KEYS, FIELD_LABELS } from "./rules";

/** 문장 끝에 「。」가 없으면 붙여요 (한국어 기획서는 「.」로 끝나요 — 12/3) */
function sentence(value: string): string {
  const text = value.trim();
  if (text === "") return "";
  return /[。！？!?.」』）)]$/.test(text) ? text : `${text}。`;
}

/** 「A。B。」 → 「A（AIが足した案）。B（AIが足した案）。」 (한국어 「A. B.」도 문장마다. 「1.5」 같은 수는 나누지 않아요) */
function markAdded(value: string): string {
  return value
    .split(/(?<=[。！？!?])|(?<=\.)(?=\s)/)
    .map((part) => part.trim())
    .filter((part) => part !== "")
    .map((part) => {
      const end = /[。！？!?.]$/.exec(part)?.[0] ?? "。";
      const body = part.replace(/[。！？!?.]$/, "");
      return `${body}${AI_ADDED_MARK}${end}`;
    })
    // 「.」로 끝나는 문장(한국어)은 빈칸으로 잇고, 일본어는 그대로 붙여요
    .reduce((joined, part) => (joined === "" ? part : `${joined}${joined.endsWith(".") ? " " : ""}${part}`), "");
}

/** 한 칸의 글: 한마디에서 읽은 문장 + AI 가 보탠 문장(표시 붙임) */
export function fieldText(field: KikakushoField): string {
  const head = sentence(field.text);
  const tail = markAdded(field.added);
  // 한국어(「.」로 끝남)는 빈칸으로 이어요
  return head !== "" && tail !== "" && head.endsWith(".") ? `${head} ${tail}` : `${head}${tail}`;
}

/** AI 가 보탠 문장이 있는지. 본인이 고친 칸은 added 가 비어 있고, 남겨 둔 「（AIが足した案）」 표시가 글 안에 있어요 */
function hasAdded(kikakusho: Kikakusho): boolean {
  return FIELD_KEYS.some((key) => kikakusho.fields[key].added.trim() !== "" || kikakusho.fields[key].text.includes(AI_ADDED_MARK));
}

/** 대상(ok)일 때만 기획서를 만들어요. 아니면 null. note = 마지막 한 줄 (운영팀이 만들면 AI_NOTE, 본인이 버튼으로 만들면 SELF_AI_NOTE) */
export function renderPlainText(hitokoto: string, kikakusho: Kikakusho, note: string = AI_NOTE): string | null {
  if (kikakusho.eligibility !== "ok") return null;
  const lines = [`【ひとこと】${hitokoto.trim()}`, ""];
  for (const key of FIELD_KEYS) {
    lines.push(FIELD_LABELS[key], fieldText(kikakusho.fields[key]), "");
  }
  if (hasAdded(kikakusho)) lines.push(AI_ADDED_NOTE);
  lines.push(note);
  return lines.join("\n");
}

function cell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

export function renderMarkdown(hitokoto: string, kikakusho: Kikakusho): string | null {
  if (kikakusho.eligibility !== "ok") return null;
  const rows = [
    "| 欄 | 内容 |",
    "| --- | --- |",
    `| ひとこと | ${cell(hitokoto.trim())} |`,
    ...FIELD_KEYS.map((key) => `| ${cell(FIELD_LABELS[key])} | ${cell(fieldText(kikakusho.fields[key]))} |`),
  ];
  const notes = hasAdded(kikakusho) ? [AI_ADDED_NOTE, AI_NOTE] : [AI_NOTE];
  return [...rows, "", ...notes].join("\n");
}
