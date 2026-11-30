// 홈 맨 위의 「ひとことクエスト #01」 배너 — 깨끗한 바다(하늘 · 해 · 섬 → 물빛 바다 · 반짝임 → 흰 물거품 → 모래).
// 누르면 웹의 이벤트 소개 화면(/kikakusho/)을 브라우저로 열어요 (Google 로그인과 한마디 작성은 웹에 있어요).
// 접수 중 = 「イベント開催！」 + 마감까지 남은 날, 마감 뒤 = 감사 인사와 결과 연락 안내 (core/questEvent.ts 의 기간).
// 그림은 색 View 를 겹쳐서 그려요 (그라데이션 · SVG 없이). 글자는 하늘 · 모래 · 흰 유리판 위의 ink 만 (core/theme.ts 의 OCEAN_COLORS).
import { useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import type { TFunction } from "@sdgs-compass/core/messages";
import { daysLeft, EVENT_BADGE_KEYS, eventPhase, PRIZE_TIERS } from "@sdgs-compass/core/questEvent";
import { FONT_SIZE, HIT, OCEAN_COLORS, RADIUS, SPACE } from "@/theme";

const SPARKLES = [
  { left: "16%", top: 10, size: 12 },
  { left: "52%", top: 34, size: 9 },
  { left: "70%", top: 8, size: 13 },
  { left: "88%", top: 40, size: 10 },
] as const;

/** 물거품의 동그라미 (조금씩 겹쳐서 물결처럼) */
const FOAM = Array.from({ length: 14 }, (_, i) => i);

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
  const items = PRIZE_TIERS[0]?.items ?? [];

  return (
    <Pressable
      testID={testID}
      accessibilityRole="link"
      accessibilityLabel={t("event.bannerLabel")}
      accessibilityHint={t("kikakusho.openInBrowser")}
      onPress={() => void Linking.openURL(url).catch(() => undefined)}
      style={({ pressed }) => [styles.card, pressed ? styles.pressed : null]}
    >
      <View style={styles.sky}>
        <View style={styles.sunGlow} />
        <View style={styles.sun} />
        <View style={styles.topRow}>
          <View style={[styles.badge, closed ? styles.badgeClosed : null]}>
            <Text style={styles.badgeText}>{t(EVENT_BADGE_KEYS[phase])}</Text>
          </View>
          <Text style={styles.kicker}>{t("event.kicker")}</Text>
        </View>
        <Text style={styles.title}>{closed ? t("event.closedTitle") : t("event.title")}</Text>
        <Text style={styles.catchLine}>{closed ? t("event.closedCatch") : t("event.catch")}</Text>
        <View style={[styles.hill, styles.hillFar]} />
        <View style={[styles.hill, styles.hillLeft]} />
        <View style={[styles.hill, styles.hillRight]} />
      </View>

      {closed ? null : (
        <View style={styles.sea}>
          <View style={styles.seaHorizon} />
          <View style={styles.seaShallow} />
          {SPARKLES.map((sparkle) => (
            <Text key={sparkle.left} style={[styles.sparkle, { left: sparkle.left, top: sparkle.top, fontSize: sparkle.size }]} accessible={false}>
              ✦
            </Text>
          ))}
          <View style={styles.prizes} accessible={false}>
            {items.map((item) => (
              <View key={item.id} style={styles.prize}>
                <Text style={styles.prizeEmoji}>{item.emoji}</Text>
              </View>
            ))}
          </View>
          <View style={styles.glass}>
            <Text style={styles.meta}>🎁 {t("event.prizeLine")}</Text>
            <Text style={styles.meta}>🗓️ {t("event.period")}</Text>
          </View>
        </View>
      )}

      <View style={styles.shore}>
        <View style={styles.foamRow} accessible={false}>
          {FOAM.map((i) => (
            <View key={i} style={[styles.foam, i % 2 === 1 ? styles.foamLow : null]} />
          ))}
        </View>
        <View style={styles.shoreRow}>
          <View style={styles.cta}>
            <Text style={styles.ctaText}>{t("event.bannerOpen")} ›</Text>
          </View>
          {days !== null ? (
            <View style={styles.days}>
              <Text style={styles.daysText}>{days === 0 ? t("event.lastDay") : t("event.daysLeft", { days })}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: OCEAN_COLORS.sand,
    shadowColor: OCEAN_COLORS.seaDeep,
    shadowOpacity: 0.22,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  pressed: { opacity: 0.92, transform: [{ translateY: 1 }] },
  sky: { backgroundColor: OCEAN_COLORS.sky, paddingTop: SPACE.lg, paddingHorizontal: SPACE.lg, paddingBottom: 34, overflow: "hidden" },
  sunGlow: { position: "absolute", right: 6, top: -2, width: 88, height: 88, borderRadius: 44, backgroundColor: "#FFF6CF", opacity: 0.7 },
  sun: { position: "absolute", right: 24, top: 16, width: 50, height: 50, borderRadius: 25, backgroundColor: "#FFEFA8" },
  topRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACE.sm, paddingRight: 56 },
  badge: { minHeight: 26, paddingHorizontal: SPACE.md, borderRadius: RADIUS.pill, backgroundColor: OCEAN_COLORS.sun, justifyContent: "center" },
  badgeClosed: { backgroundColor: OCEAN_COLORS.foam },
  badgeText: { color: OCEAN_COLORS.ink, fontSize: FONT_SIZE.xs, fontWeight: "900" },
  kicker: { color: OCEAN_COLORS.ink, fontSize: FONT_SIZE.xs, fontWeight: "800" },
  title: { marginTop: SPACE.sm, color: OCEAN_COLORS.ink, fontSize: 28, lineHeight: 34, fontWeight: "900" },
  catchLine: { marginTop: SPACE.xs, color: OCEAN_COLORS.ink, fontSize: FONT_SIZE.lg, lineHeight: 25, fontWeight: "800" },
  hill: { position: "absolute", bottom: 0, borderTopLeftRadius: 999, borderTopRightRadius: 999 },
  hillFar: { left: "38%", width: "30%", height: 14, backgroundColor: "#A9CFDF" },
  hillLeft: { left: "8%", width: "22%", height: 16, backgroundColor: "#5E9C6E" },
  hillRight: { right: -20, width: "34%", height: 22, backgroundColor: "#5E9C6E" },
  sea: { backgroundColor: OCEAN_COLORS.sea, paddingTop: SPACE.md, paddingHorizontal: SPACE.lg, paddingBottom: 30, gap: SPACE.md, overflow: "hidden" },
  seaHorizon: { position: "absolute", left: 0, right: 0, top: 0, height: 22, backgroundColor: OCEAN_COLORS.seaDeep, opacity: 0.85 },
  seaShallow: { position: "absolute", left: 0, right: 0, bottom: 0, height: 44, backgroundColor: OCEAN_COLORS.seaLight, opacity: 0.85 },
  sparkle: { position: "absolute", color: "#FFFFFF", textShadowColor: "rgba(255, 255, 255, 0.9)", textShadowRadius: 6 },
  prizes: { flexDirection: "row", gap: SPACE.sm },
  prize: { width: 46, height: 46, borderRadius: 23, backgroundColor: OCEAN_COLORS.sky, borderWidth: 2, borderColor: OCEAN_COLORS.foam, alignItems: "center", justifyContent: "center" },
  prizeEmoji: { fontSize: 22 },
  glass: { alignSelf: "flex-start", backgroundColor: "rgba(255, 255, 255, 0.9)", borderRadius: 14, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, gap: 2 },
  meta: { color: OCEAN_COLORS.ink, fontSize: FONT_SIZE.sm, lineHeight: 20, fontWeight: "700" },
  shore: { backgroundColor: OCEAN_COLORS.sand, paddingTop: 26, paddingHorizontal: SPACE.lg, paddingBottom: SPACE.lg },
  foamRow: { position: "absolute", left: -10, right: -10, top: -14, flexDirection: "row" },
  foam: { width: 34, height: 26, borderRadius: 13, marginRight: -6, backgroundColor: OCEAN_COLORS.foam },
  foamLow: { marginTop: 5, opacity: 0.9 },
  shoreRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: SPACE.sm },
  cta: { minHeight: HIT + 4, paddingHorizontal: SPACE.xl, borderRadius: RADIUS.pill, backgroundColor: OCEAN_COLORS.ink, justifyContent: "center" },
  ctaText: { color: OCEAN_COLORS.onInk, fontSize: FONT_SIZE.md, fontWeight: "900" },
  days: { minHeight: 26, paddingHorizontal: SPACE.md, borderRadius: RADIUS.pill, backgroundColor: "rgba(255, 255, 255, 0.85)", justifyContent: "center" },
  daysText: { color: OCEAN_COLORS.ink, fontSize: FONT_SIZE.xs, fontWeight: "800" },
});
