"use client";

// 「ひとことクエスト #01」 이벤트 소개 (/kikakusho/ — 홈의 바다 배너 · 앱의 단추가 여는 곳).
// 바다 사진 머리말(유리판: 제목 · 문구 → 「ひとことを書く」) → 어떤 이벤트인지 → 참여 방법 → 경품 → 선정과 결과 · 응모할 수 있는 사람 → 주최(· 협력) → 알아 둘 것.
// 「ひとことを書く」는 한마디 작성 화면(/kikakusho/write/)으로 가요. 날짜 · 경품은 core/questEvent.ts (모집 요강과 같아요).
import Link from "next/link";
import { useState } from "react";
import { pick } from "@sdgs-compass/core/i18n";
import { KIKAKUSHO_FALLBACK_THEME } from "@sdgs-compass/core/kikakusho";
import { daysLeft, EVENT_BADGE_KEYS, EVENT_LOGOS, eventPhase, PRIZE_TIERS } from "@sdgs-compass/core/questEvent";
import { BrandLogo } from "@/components/BrandLogo";
import { InAppBrowserNotice } from "@/components/InAppBrowserNotice";
import { beachPhotoStyle, PrizeThumb } from "@/components/Ocean";
import { ButtonLink, ScreenHead, Section } from "@/components/ui";
import { eventAssetSrc } from "@/lib/questEventAssets";
import { buildHref, ROUTES } from "@/lib/routes";
import { useSession } from "@/lib/session";

function WriteButton({ closed, t }: { closed: boolean; t: ReturnType<typeof useSession>["t"] }) {
  return (
    <ButtonLink href={buildHref(ROUTES.kikakushoWrite)} variant={closed ? "secondary" : "primary"} block>
      {closed ? t("event.writeClosed") : `✍️ ${t("event.write")}`}
    </ButtonLink>
  );
}

export function EventScreen() {
  const { locale, t } = useSession();
  const [now] = useState(() => Date.now());
  const phase = eventPhase(now);
  const days = daysLeft(now);
  const closed = phase === "closed";

  return (
    <div className="screen">
      <ScreenHead title={t("event.kicker")} back={buildHref(ROUTES.home)} backLabel={t("common.back")} />

      <section className="beach-photo event-hero" style={beachPhotoStyle()} aria-labelledby="event-hero-title">
        <div className="beach-card stack stack--sm">
          <span className={closed ? "beach-badge beach-badge--closed" : "beach-badge"}>{t(EVENT_BADGE_KEYS[phase])}</span>
          <h1 id="event-hero-title" className="event-hero__title">
            {closed ? t("event.closedTitle") : t("event.title")}
          </h1>
          <p className="event-hero__catch">{closed ? t("event.closedCatch") : t("event.catch")}</p>
        </div>
        <div className="beach-foot">
          {closed ? null : (
            <Link className="beach-cta" href={buildHref(ROUTES.kikakushoWrite)}>
              ✍️ {t("event.write")} <span aria-hidden="true">›</span>
            </Link>
          )}
          {days !== null ? <span className="beach-days">{days === 0 ? t("event.lastDay") : t("event.daysLeft", { days })}</span> : null}
        </div>
      </section>

      {/* SNS 앱 안의 브라우저(LINE · Instagram …)로 열었으면: 여기서는 Google 로그인이 막혀요 → Safari · Chrome 으로 */}
      {closed ? null : <InAppBrowserNotice t={t} />}

      <Section title={`🌊 ${t("event.aboutTitle")}`}>
        <div className="card card--pad stack">
          <p className="event-text">{t("event.about")}</p>
          <div className="event-theme">
            <span className="event-theme__label">{t("event.themeLabel")}</span>
            <span lang="ja">{KIKAKUSHO_FALLBACK_THEME}</span>
          </div>
          <ul className="event-facts">
            <li>🗓️ {t("event.period")}</li>
            <li>🎁 {t("event.prizeLine")}</li>
          </ul>
        </div>
      </Section>

      <Section title={`🐚 ${t("event.howTitle")}`}>
        <ol className="event-steps">
          {(["1", "2", "3"] as const).map((n) => (
            <li key={n} className="card card--pad event-step">
              <span className="event-step__n" aria-hidden="true">
                {n}
              </span>
              <div className="stack stack--sm">
                <p className="strong">{t(`event.step${n}Title`)}</p>
                <p className="small muted">{t(`event.step${n}`)}</p>
              </div>
            </li>
          ))}
        </ol>
      </Section>

      <Section title={`🎁 ${t("event.prizeTitle")}`}>
        <div className="stack">
          {PRIZE_TIERS.map((tier) => (
            <div key={tier.id} className={`card card--pad stack stack--sm prize-tier prize-tier--${tier.id}`}>
              <div className="row row--between">
                <p className="prize-tier__title">{t(tier.titleKey)}</p>
                <p className="small strong">{t(tier.valueKey)}</p>
              </div>
              <ul className="prize-list">
                {tier.items.map((item) => (
                  <li key={item.id} className="prize-item">
                    <PrizeThumb item={item} label={t(item.labelKey)} size="lg" />
                    <span className="prize-item__label">{t(item.labelKey)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="event-text">{t("event.prizeAbout")}</p>
          <p className="small muted">{t("event.prizeNote")}</p>
        </div>
      </Section>

      <Section title={`🏆 ${t("event.judgeTitle")}`}>
        <div className="card card--pad stack stack--sm">
          <p className="event-text">{t("event.judge")}</p>
          <p className="event-text strong">{t("event.result")}</p>
        </div>
      </Section>

      <Section title={`🎓 ${t("event.whoTitle")}`}>
        <div className="card card--pad stack stack--sm">
          <p className="event-text">{t("event.who")}</p>
          <p className="small muted">{t("event.whoNote")}</p>
        </div>
      </Section>

      <Section title={`🧭 ${t("event.hostTitle")}`}>
        <div className="card card--pad stack">
          <div className="event-host">
            <BrandLogo className="event-host__logo" />
            <div className="stack stack--sm">
              <p className="strong">{t("event.hostName", { name: t("app.name") })}</p>
              <p className="small muted">{t("event.hostAbout", { app: t("app.title") })}</p>
            </div>
          </div>
          {EVENT_LOGOS.length > 0 ? (
            <div className="stack stack--sm">
              <p className="small strong">{t("event.logosTitle")}</p>
              <ul className="event-logos">
                {EVENT_LOGOS.map((logo) => {
                  const name = pick(logo.name, locale);
                  // eslint-disable-next-line @next/next/no-img-element
                  const image = <img src={eventAssetSrc(logo.file)} alt={name} loading="lazy" />;
                  return (
                    <li key={logo.file}>
                      {logo.url ? (
                        <a href={logo.url} target="_blank" rel="noopener noreferrer">
                          {image}
                        </a>
                      ) : (
                        image
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </div>
      </Section>

      <Section title={`📝 ${t("event.notesTitle")}`}>
        <div className="card card--pad stack stack--sm">
          <p className="small muted">{t("kikakusho.loginPrivacy")}</p>
          <p className="small muted">{t("kikakusho.privacy")}</p>
        </div>
      </Section>

      <div className="event-write stack stack--sm">
        <WriteButton closed={closed} t={t} />
        {closed ? <p className="small muted">{t("event.closedWriteNote")}</p> : null}
      </div>
    </div>
  );
}
