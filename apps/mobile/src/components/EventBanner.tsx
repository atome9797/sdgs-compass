// 홈 맨 위의 「ひとことクエスト #01」 배너 — 바다 사진(assets/images/event/beach.jpg, 웹과 같은 사진) 위의 흰 유리판.
// 누르면 웹의 이벤트 소개 화면(/kikakusho/)을 브라우저로 열어요 (Google 로그인과 한마디 작성은 웹에 있어요).
// 접수 중 = 「イベント開催！」 + 경품 · 기간 + 마감까지 남은 날, 마감 뒤 = 감사 인사와 결과 연락 안내 (core/questEvent.ts 의 기간).
// 글자는 흰 유리판 위의 ink, ink 단추 위의 onInk 만 (core/theme.ts 의 OCEAN_COLORS).
import { useState } from "react";
import { ImageBackground, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import type { TFunction } from "@sdgs-compass/core/messages";
import { daysLeft, EVENT_BADGE_KEYS, eventPhase } from "@sdgs-compass/core/questEvent";
import { FONT_SIZE, HIT, OCEAN_COLORS, RADIUS, SPACE } from "@/theme";

// Metro 는 require 의 경로가 글자 그대로여야 묶어 넣을 수 있어요
const BEACH = require("../../assets/images/event/beach.jpg");

export interface EventBannerProps {
  t: TFunction;
  /** 브라우저로 열 이벤트 소개 화면 */
  url: string;
  /** 시험에서 시각을 바꿔 끼워요 */
  now?: number;
  testID?: string;
}

export function EventBanner({ t, url, now, testID }: EventBannerProps) {
  // 처음 그릴 때의 시각으로 정해요 (다시 그려도 바뀌지 않게)
  const [shownAt] = useState(() => now ?? Date.now());
  const phase = eventPhase(shownAt);
  const days = daysLeft(shownAt);
  const closed = phase === "closed";

  return (
    <Pressable
      testID={testID}
      accessibilityRole="link"
      accessibilityLabel={t("event.bannerLabel")}
      accessibilityHint={t("kikakusho.openInBrowser")}
      onPress={() => void Linking.openURL(url).catch(() => undefined)}
      style={({ pressed }) => [styles.card, pressed ? styles.pressed : null]}
    >
      <ImageBackground source={BEACH} resizeMode="cover" style={styles.photo} imageStyle={styles.photoImage} accessible={false}>
        <View style={styles.glass}>
          <View style={styles.topRow}>
            <View style={[styles.badge, closed ? styles.badgeClosed : null]}>
              <Text style={styles.badgeText}>{t(EVENT_BADGE_KEYS[phase])}</Text>
            </View>
            <Text style={styles.kicker}>{t("event.kicker")}</Text>
          </View>
          <Text style={styles.title}>{closed ? t("event.closedTitle") : t("event.title")}</Text>
          <Text style={styles.catchLine}>{closed ? t("event.closedCatch") : t("event.catch")}</Text>
          {closed ? null : (
            <View style={styles.metaBox}>
              <Text style={styles.meta}>🎁 {t("event.prizeLine")}</Text>
              <Text style={styles.meta}>🗓️ {t("event.period")}</Text>
            </View>
          )}
        </View>
        <View style={styles.foot}>
          <View style={styles.cta}>
            <Text style={styles.ctaText}>{t("event.bannerOpen")} ›</Text>
          </View>
          {days !== null ? (
            <View style={styles.days}>
              <Text style={styles.daysText}>{days === 0 ? t("event.lastDay") : t("event.daysLeft", { days })}</Text>
            </View>
          ) : null}
        </View>
      </ImageBackground>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    backgroundColor: OCEAN_COLORS.sea,
    shadowColor: OCEAN_COLORS.seaDeep,
    shadowOpacity: 0.22,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  pressed: { opacity: 0.92, transform: [{ translateY: 1 }] },
  photo: { minHeight: 330, padding: SPACE.md, justifyContent: "space-between", gap: SPACE.lg },
  photoImage: { borderRadius: 20 },
  glass: { backgroundColor: "rgba(255, 255, 255, 0.88)", borderRadius: RADIUS.lg, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg },
  topRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACE.sm },
  badge: { minHeight: 26, paddingHorizontal: SPACE.md, borderRadius: RADIUS.pill, backgroundColor: OCEAN_COLORS.sun, justifyContent: "center" },
  badgeClosed: { backgroundColor: OCEAN_COLORS.sky },
  badgeText: { color: OCEAN_COLORS.ink, fontSize: FONT_SIZE.xs, fontWeight: "900" },
  kicker: { color: OCEAN_COLORS.ink, fontSize: FONT_SIZE.xs, fontWeight: "800" },
  title: { marginTop: SPACE.sm, color: OCEAN_COLORS.ink, fontSize: 28, lineHeight: 34, fontWeight: "900" },
  catchLine: { marginTop: SPACE.xs, color: OCEAN_COLORS.ink, fontSize: FONT_SIZE.lg, lineHeight: 25, fontWeight: "800" },
  metaBox: { marginTop: SPACE.sm, gap: 2 },
  meta: { color: OCEAN_COLORS.ink, fontSize: FONT_SIZE.sm, lineHeight: 20, fontWeight: "700" },
  foot: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: SPACE.sm },
  cta: { minHeight: HIT + 4, paddingHorizontal: SPACE.xl, borderRadius: RADIUS.pill, backgroundColor: OCEAN_COLORS.ink, justifyContent: "center" },
  ctaText: { color: OCEAN_COLORS.onInk, fontSize: FONT_SIZE.md, fontWeight: "900" },
  days: { minHeight: 28, paddingHorizontal: SPACE.md, borderRadius: RADIUS.pill, backgroundColor: "rgba(255, 255, 255, 0.9)", justifyContent: "center" },
  daysText: { color: OCEAN_COLORS.ink, fontSize: FONT_SIZE.xs, fontWeight: "800" },
});
