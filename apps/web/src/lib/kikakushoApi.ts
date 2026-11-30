// 한마디 → 기획서: 웹이 운영 서버의 공개 주소를 부르는 곳.
// 주소는 빌드할 때 NEXT_PUBLIC_API_URL 로 바꿀 수 있어요 (없으면 core 의 기본 주소 = Render 의 운영 서버).
import { apiBaseUrl, type FetchLike } from "@sdgs-compass/core/kikakusho";

/** NEXT_PUBLIC_ 값은 빌드할 때 코드에 박혀요 (반드시 이 모양 그대로 읽어야 해요) */
export function webApiBaseUrl(): string {
  return apiBaseUrl(process.env.NEXT_PUBLIC_API_URL);
}

/** 시간 제한 · 취소 신호를 붙인 fetch. 쿠키는 보내지 않고, 답을 캐시하지 않아요 */
export function fetchWithSignal(signal: AbortSignal): FetchLike {
  return (url, init) => fetch(url, { ...init, signal, credentials: "omit", cache: "no-store" });
}
