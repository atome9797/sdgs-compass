// 기업용 화면 「企画書と根拠レポート」의 작은 도우미: 접속 코드를 이 탭에서만 기억하기 · 일본 시간으로 날짜 보여 주기.
// 코드는 sessionStorage 에만 둬요 (탭을 닫으면 사라져요). 저장소가 막혀 있으면 기억하지 않고 그대로 써요.
import { normalizeAccessCode } from "@sdgs-compass/core/companyKikakusho";

const STORAGE_KEY = "sdgs-compass:company-code:v1";

export function loadCompanyCode(storage: Pick<Storage, "getItem"> | null): string | null {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    return raw ? normalizeAccessCode(raw) : null;
  } catch {
    return null;
  }
}

export function saveCompanyCode(storage: Pick<Storage, "setItem"> | null, code: string): void {
  try {
    storage?.setItem(STORAGE_KEY, code);
  } catch {
    // 기억하지 못해도 이번에는 그대로 써요
  }
}

export function clearCompanyCode(storage: Pick<Storage, "removeItem"> | null): void {
  try {
    storage?.removeItem(STORAGE_KEY);
  } catch {
    // 무시해요
  }
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "2026-11-30T04:05:00Z" → "2026/11/30 13:05" (일본 시간. 퀘스트가 일본 시간으로 돌아가요). 읽을 수 없으면 "" */
export function formatJst(iso: string | null): string {
  if (!iso) return "";
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "";
  const jst = new Date(time + 9 * 60 * 60 * 1000);
  return `${jst.getUTCFullYear()}/${pad(jst.getUTCMonth() + 1)}/${pad(jst.getUTCDate())} ${pad(jst.getUTCHours())}:${pad(jst.getUTCMinutes())}`;
}
