// AI 에 보내기 전에, 한마디 안의 연락처처럼 보이는 것을 가려요.
// 모집 요강의 약속: 「AI に入力するのはアイデアの文章だけで、アカウント名などの個人情報は入力しません」.
// 사람 이름은 기계로 가려낼 수 없어요. 그래서 운영팀은 한마디의 문장만 붙여 넣고(계정 이름·닉네임·대화는 넣지 않고),
// 이 함수는 메일 주소 · URL · @계정 · 전화번호를 한 번 더 막는 안전장치예요.

export type ScrubbedKind = "email" | "url" | "account" | "phone";

export interface ScrubResult {
  readonly text: string;
  /** 가린 것의 종류 (값은 남기지 않아요) */
  readonly removed: readonly ScrubbedKind[];
}

const REPLACEMENT: Readonly<Record<ScrubbedKind, string>> = {
  email: "〔メール〕",
  url: "〔URL〕",
  account: "〔アカウント〕",
  phone: "〔電話番号〕",
};

const DIGIT = "[0-9０-９]";
const SEP = "[-‐－\\s]?";

// 순서가 중요해요: 메일 → URL → @계정 → 전화번호
const PATTERNS: ReadonlyArray<readonly [ScrubbedKind, RegExp]> = [
  ["email", /[A-Za-z0-9._%+-]+[@＠][A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g],
  ["url", /(?:https?:\/\/|www\.)[^\s　「」『』（）()、。]+/gi],
  ["account", /(?<![A-Za-z0-9._%+-])[@＠][A-Za-z0-9_.]{1,30}/g],
  // 일본 전화번호: 0 또는 +81 로 시작하고 숫자가 10~11개 (사이에 - 나 빈칸이 있어도). 「1週間」「300円」「2026年」은 건드리지 않아요
  ["phone", new RegExp(`(?:\\+81${SEP}|[0０])${DIGIT}{1,4}${SEP}${DIGIT}{1,4}${SEP}${DIGIT}{3,4}(?!${DIGIT})`, "g")],
];

function digitCount(value: string): number {
  return (value.match(/[0-9０-９]/g) ?? []).length;
}

export function scrubPersonalInfo(input: string): ScrubResult {
  let text = input;
  const removed: ScrubbedKind[] = [];
  for (const [kind, pattern] of PATTERNS) {
    text = text.replace(pattern, (match) => {
      if (kind === "phone") {
        const digits = digitCount(match);
        const international = match.startsWith("+81");
        // +81 은 나라 번호 2자리를 빼고 9~10자리, 국내 번호는 10~11자리
        const ok = international ? digits >= 11 && digits <= 12 : digits >= 10 && digits <= 11;
        if (!ok) return match;
      }
      if (!removed.includes(kind)) removed.push(kind);
      return REPLACEMENT[kind];
    });
  }
  return { text, removed };
}
