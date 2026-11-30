"use client";

// 홈 맨 위의 「ひとことクエスト #01」 배너 — 바다 사진 위의 흰 유리판. 배너 전체가 이벤트 소개(/kikakusho/)로 가는 링크예요.
// 접수 중 = 「イベント開催！」 + 경품 · 기간 + 마감까지 남은 날, 마감 뒤 = 감사 인사와 결과 연락 안내 (core/questEvent.ts 의 기간).
import Link from "next/link";
import { useState } from "react";
import { daysLeft, EVENT_BADGE_KEYS, eventPhase } from "@sdgs-compass/core/questEvent";
import { beachPhotoStyle } from "@/components/Ocean";
import { buildHref, ROUTES } from "@/lib/routes";
import { useSession } from "@/lib/session";

export function EventBanner() {
  const { t } = useSession();
  // 이 화면은 부팅 뒤 브라우저에서만 그려져서, 처음 그릴 때의 시각으로 정해요
  const [now] = useState(() => Date.now());
  const phase = eventPhase(now);
  const days = daysLeft(now);
  const closed = phase === "closed";

  return (
    <Link href={buildHref(ROUTES.kikakusho)} className="beach-photo event-banner" style={beachPhotoStyle()} aria-label={t("event.bannerLabel")}>
      <div className="beach-card">
        <div className="event-banner__top">
          <span className={closed ? "beach-badge beach-badge--closed" : "beach-badge"}>{t(EVENT_BADGE_KEYS[phase])}</span>
          <span className="event-banner__kicker">{t("event.kicker")}</span>
        </div>
        <p className="event-banner__title">{closed ? t("event.closedTitle") : t("event.title")}</p>
        <p className="event-banner__catch">{closed ? t("event.closedCatch") : t("event.catch")}</p>
        {closed ? null : (
          <p className="event-banner__meta">
            🎁 {t("event.prizeLine")}
            <br />
            🗓️ {t("event.period")}
          </p>
        )}
      </div>
      <div className="beach-foot">
        <span className="beach-cta">
          {t("event.bannerOpen")} <span aria-hidden="true">›</span>
        </span>
        {days !== null ? <span className="beach-days">{days === 0 ? t("event.lastDay") : t("event.daysLeft", { days })}</span> : null}
      </div>
    </Link>
  );
}
