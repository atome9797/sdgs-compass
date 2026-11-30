// 이벤트(ひとことクエスト)의 경품 사진 · 회사 로고 주소. 파일은 public/event/ 에 두고, 이름은 core 의 questEvent.ts 에 적어요.
// GitHub Pages 의 하위 주소(basePath)를 앞에 붙여요 — 그냥 <img> 는 basePath 를 붙여 주지 않아요.
import { currentBasePath } from "@/lib/routes";

export function eventAssetSrc(file: string, basePath: string = currentBasePath()): string {
  return `${basePath}/event/${encodeURIComponent(file)}`;
}
