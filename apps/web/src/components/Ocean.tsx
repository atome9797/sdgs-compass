// 「ひとことクエスト」 이벤트의 그림: 바탕은 바다 사진(public/event/beach.webp), 글자는 그 위의 흰 유리판에만 올려요.
// 경품 그림(PrizeThumb): 사진(public/event/)이 있으면 사진, 없으면 그림 문자.
import type { CSSProperties } from "react";
import { EVENT_PHOTO, type PrizeItem } from "@sdgs-compass/core/questEvent";
import { eventAssetSrc } from "@/lib/questEventAssets";

/** 바다 사진을 바탕으로 까는 style (basePath 를 붙여요) */
export function beachPhotoStyle(): CSSProperties {
  return { backgroundImage: `url("${eventAssetSrc(EVENT_PHOTO)}")` };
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
