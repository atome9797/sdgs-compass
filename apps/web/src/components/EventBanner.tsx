"use client";

// 홈 맨 위의 「ひとことクエスト #01」 배너 — 깨끗한 바다 그림(하늘 · 섬 → 물빛 바다 → 물거품 → 모래). 배너 전체가 이벤트 소개(/kikakusho/)로 가는 링크예요.
// 접수 중 = 「イベント開催！」 + 마감까지 남은 날, 마감 뒤 = 감사 인사와 결과 연락 안내 (core/questEvent.ts 의 기간).
// 경품 그림은 사진(public/event/)이 생기면 사진으로 바뀌어요.
import Link from "next/link";
import { useState } from "react";
import { daysLeft, EVENT_BADGE_KEYS, eventPhase, PRIZE_TIERS } from "@sdgs-compass/core/questEvent";
import { BeachFoam, BeachSkyDecor, BeachSparkles, PrizeThumb } from "@/components/Ocean";
import { buildHref, ROUTES } from "@/lib/routes";
import { useSession } from "@/lib/session";

export function EventBanner() {
  const { t } = useSession();
  // 이 화면은 부팅 뒤 브라우저에서만 그려져서, 처음 그릴 때의 시각으로 정해요
  const [now] = useState(() => Date.now());
  const phase = eventPhase(now);
  const days = daysLeft(now);
  const closed = phase === "closed";
  const items = PRIZE_TIERS[0]?.items ?? [];

  return (
    <Link href={buildHref(ROUTES.kikakusho)} className="beach event-banner" aria-label={t("event.bannerLabel")}>
      <div className="beach__sky">
        <BeachSkyDecor />
        <div className="event-banner__top">
          <span className={closed ? "beach-badge beach-badge--closed" : "beach-badge"}>{t(EVENT_BADGE_KEYS[phase])}</span>
          <span className="event-banner__kicker">{t("event.kicker")}</span>
        </div>
        <p className="event-banner__title">{closed ? t("event.closedTitle") : t("event.title")}</p>
        <p className="event-banner__catch">{closed ? t("event.closedCatch") : t("event.catch")}</p>
      </div>
      {closed ? null : (
        <div className="beach__sea">
          <BeachSparkles />
          <div className="event-banner__sea-row">
            <ul className="event-banner__prizes" aria-hidden="true">
              {items.map((item) => (
                <li key={item.id}>
                  <PrizeThumb item={item} size="sm" />
                </li>
              ))}
            </ul>
            <p className="beach-glass event-banner__meta">
              🎁 {t("event.prizeLine")}
              <br />
              🗓️ {t("event.period")}
            </p>
          </div>
        </div>
      )}
      <div className="beach__shore">
        <BeachFoam />
        <div className="event-banner__shore-row">
          <span className="beach-cta">
            {t("event.bannerOpen")} <span aria-hidden="true">›</span>
          </span>
          {days !== null ? <span className="beach-days">{days === 0 ? t("event.lastDay") : t("event.daysLeft", { days })}</span> : null}
        </div>
      </div>
    </Link>
  );
}
