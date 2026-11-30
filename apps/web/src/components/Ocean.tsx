// 「ひとことクエスト」 이벤트의 「깨끗한 바다」 그림: 하늘(해 · 섬) → 물빛 바다(반짝임) → 흰 물거품 → 모래.
// 글자는 하늘 · 모래 · 흰 유리판 위에만 올려요 (바다는 밝아서 글자를 바로 올리지 않아요 — core/theme.ts 의 OCEAN_COLORS).
// 섬 · 물거품 · 반짝임은 모두 장식이라 화면 읽기 프로그램은 건너뛰어요. 움직임은 「동작 줄이기」를 켜면 멈춰요 (globals.css 의 .beach-*).
// 경품 그림(PrizeThumb): 사진(public/event/)이 있으면 사진, 없으면 그림 문자.
import type { PrizeItem } from "@sdgs-compass/core/questEvent";
import { eventAssetSrc } from "@/lib/questEventAssets";

/** 하늘의 해 + 수평선의 섬 (하늘 칸의 아래쪽에 붙어요) */
export function BeachSkyDecor() {
  return (
    <div className="beach-decor" aria-hidden="true">
      <span className="beach-sun" />
      <svg className="beach-islands" viewBox="0 0 400 34" preserveAspectRatio="none">
        <path className="beach-islands__far" d="M148 34 C 168 26, 190 20, 214 21 C 236 22, 252 29, 268 34 Z" />
        <path className="beach-islands__near" d="M34 34 C 46 26, 60 19, 78 18 C 94 17, 106 24, 118 34 Z" />
        <path className="beach-islands__near" d="M290 34 C 308 22, 334 12, 360 11 C 380 10, 392 13, 400 16 V34 Z" />
        <path className="beach-islands__rock" d="M300 34 C 312 30, 332 28, 354 29 C 374 30, 390 31, 400 31 V34 Z" />
      </svg>
    </div>
  );
}

const SPARKLES = [
  { left: "14%", top: "18%", delay: "0s", size: 12 },
  { left: "36%", top: "52%", delay: "0.9s", size: 9 },
  { left: "58%", top: "26%", delay: "1.7s", size: 14 },
  { left: "74%", top: "62%", delay: "0.4s", size: 10 },
  { left: "88%", top: "30%", delay: "2.2s", size: 11 },
] as const;

/** 바다의 반짝임 */
export function BeachSparkles() {
  return (
    <div className="beach-decor" aria-hidden="true">
      {SPARKLES.map((sparkle) => (
        <span key={sparkle.left} className="beach-sparkle" style={{ left: sparkle.left, top: sparkle.top, fontSize: sparkle.size, animationDelay: sparkle.delay }}>
          ✦
        </span>
      ))}
    </div>
  );
}

/** 바다와 모래 사이의 흰 물거품 (모래 칸의 위쪽에 겹쳐요) */
export function BeachFoam() {
  return (
    <svg className="beach-foam" viewBox="0 0 400 44" preserveAspectRatio="none" aria-hidden="true">
      <path className="beach-foam__shallow" d="M0 10 C 50 2, 90 18, 140 10 S 230 2, 280 12 S 360 20, 400 8 V44 H0 Z" />
      <path className="beach-foam__lace" d="M0 16 C 45 8, 95 24, 145 15 S 235 8, 285 18 S 365 25, 400 14 V22 C 360 31, 330 22, 285 26 S 195 16, 145 23 S 45 18, 0 26 Z" />
      <path className="beach-foam__edge" d="M0 24 C 50 18, 95 32, 145 24 S 235 18, 285 28 S 365 33, 400 24 V28 C 360 37, 320 30, 285 33 S 195 24, 145 30 S 50 25, 0 30 Z" />
    </svg>
  );
}

export function PrizeThumb({ item, label, size = "md" }: { item: PrizeItem; label?: string; size?: "sm" | "md" | "lg" }) {
  return (
    <span className={`prize-thumb prize-thumb--${size}`}>
      {item.image ? (
        // 정적 내보내기라 next/image 대신 그냥 <img> (basePath 는 eventAssetSrc 가 붙여요)
        // eslint-disable-next-line @next/next/no-img-element
        <img src={eventAssetSrc(item.image)} alt={label ?? ""} loading="lazy" />
      ) : (
        <span aria-hidden="true">{item.emoji}</span>
      )}
    </span>
  );
}
