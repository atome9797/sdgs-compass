// 바깥 주소 열기 도우미 (순수 함수). 앱 안에서 열 주소는 http(s) 만 허용해서, 이상한 방식(tel:, intent: 등)의 주소가 열리지 않게 해요.

/** http:// 또는 https:// 로 시작하는 주소인지 */
export function isHttpUrl(text: string): boolean {
  return /^https?:\/\/\S+$/i.test(text.trim());
}

/**
 * 「ひとことを企画書に」(AI · 試験版)의 웹 화면 주소. 앱 안에서 하지 않고 브라우저로 열어요 (Google 로그인이 웹에 있어요).
 * 빌드할 때 EXPO_PUBLIC_KIKAKUSHO_URL 로 바꿀 수 있어요 (http(s) 가 아니면 기본 주소).
 */
export function kikakushoWebUrl(raw: string | undefined, fallback: string): string {
  return raw !== undefined && isHttpUrl(raw) ? raw.trim() : fallback;
}
