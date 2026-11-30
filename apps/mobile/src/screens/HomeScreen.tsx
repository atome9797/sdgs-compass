// SCR-01 홈(바탕 = 모험 지도 + 오른쪽 위 나침반 장식, #57): 인사 · 의뢰 창(#37, 기업 NPC 의 부탁) · 검색 칸 · 한마디 → 기획서(AI · 試験版, 웹을 브라우저로 열어요) · 협력 단체 배너(저절로 넘어가는 광고 배너) · SDGs 17목표 타일 · AI 추천 챌린지(매칭률+이유) · 마감 임박 · 내 참여 실적.
// 계산은 core 의 selectHome 이 하고, 이 화면은 그 결과를 그려요. 검색 칸·SDGs 타일·배너의 「関連するクエストを見る」를 누르면 검색 탭으로 조건을 채워서 넘어가요.
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { KIKAKUSHO_WEB_URL } from "@sdgs-compass/core/kikakusho";
import type { SdgId } from "@sdgs-compass/core/sdg";
import { selectHome } from "@sdgs-compass/core/selectors";
import { ActivityRow } from "@/components/ActivityRow";
import { MapDecor } from "@/components/MapPaper";
import { PartnerSwiper } from "@/components/PartnerSwiper";
import { PleaWindow } from "@/components/PleaWindow";
import { QuestScroll } from "@/components/QuestScroll";
import { Screen, ScreenTitle } from "@/components/Screen";
import { SdgGrid } from "@/components/SdgTile";
import { SearchBox } from "@/components/SearchBox";
import { Badge, Button, Card, Empty, Section } from "@/components/ui";
import { useApp } from "@/lib/AppProvider";
import { kikakushoWebUrl } from "@/lib/links";
import { challengeHref, ROUTES } from "@/lib/nav";
import { searchParamsOf } from "@/lib/searchParams";
import { SPACE } from "@/theme";

export function HomeScreen() {
  const { demo, locale, t } = useApp();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const vm = useMemo(() => selectHome(demo, locale), [demo, locale]);

  /** 검색 탭을 (검색어·SDGs 를 채워서) 열어요. nonce 는 같은 조건으로 다시 열어도 새 요청으로 알아보게 해요 */
  const openSearch = (request: { query?: string; sdgIds?: readonly SdgId[] }) => {
    router.navigate({ pathname: ROUTES.search, params: searchParamsOf(request, String(Date.now())) });
  };

  return (
    <Screen tabbed testID="screen-home">
      <MapDecor testID="home-map-decor" />
      <ScreenTitle title={t("home.greeting", { name: vm.nickname })} subtitle={t("app.tagline")} />
      {vm.plea ? <PleaWindow testID="home-plea" plea={vm.plea} acceptLabel={t("home.pleaAccept")} onAccept={() => router.push(challengeHref(vm.plea!.challengeId))} /> : null}
      <SearchBox
        testID="home-search"
        value={query}
        onChangeText={setQuery}
        placeholder={t("home.searchPlaceholder")}
        onSubmit={() => openSearch({ query })}
        submitLabel={t("common.search")}
      />

      {/* 한마디 → 기획서 (AI · 試験版): Google 로그인이 웹에 있어서 웹 화면을 브라우저로 열어요 */}
      <Section title={t("kikakusho.homeTitle")} hint={`${t("kikakusho.homeHint")}${t("kikakusho.homeLogin")}`} right={<Badge label={t("kikakusho.badge")} tone="primary" />}>
        <Button
          testID="home-kikakusho"
          variant="secondary"
          icon="🌐"
          label={t("kikakusho.homeOpen")}
          accessibilityHint={t("kikakusho.openInBrowser")}
          onPress={() => void Linking.openURL(kikakushoWebUrl(process.env.EXPO_PUBLIC_KIKAKUSHO_URL, KIKAKUSHO_WEB_URL)).catch(() => undefined)}
        />
      </Section>

      {vm.partners.length > 0 ? (
        <Section title={t("home.partnersTitle")} hint={t("home.partnersHint")}>
          <PartnerSwiper testID="home-partners" slides={vm.partners} t={t} onOpen={(sdgIds) => openSearch({ sdgIds })} />
        </Section>
      ) : null}

      <Section title={t("home.sdgTitle")} hint={t("home.sdgHint")}>
        <SdgGrid tiles={vm.sdgTiles} onPress={(id) => openSearch({ sdgIds: [id] })} />
      </Section>

      <Section title={t("home.recommendedTitle")} hint={t("home.recommendedHint")}>
        <View style={styles.list}>
          {vm.recommended.map((card) => (
            <QuestScroll key={card.id} testID={`recommended-${card.id}`} card={card} locale={locale} showMatch onPress={() => router.push(challengeHref(card.id))} />
          ))}
        </View>
      </Section>

      <Section title={t("home.deadlineSoon")}>
        <View style={styles.list}>
          {vm.soon.map((card) => (
            <QuestScroll key={card.id} testID={`soon-${card.id}`} card={card} locale={locale} compact onPress={() => router.push(challengeHref(card.id))} />
          ))}
        </View>
      </Section>

      <Section
        title={t("home.myActivitiesTitle")}
        right={<Button small variant="ghost" label={t("common.viewAll")} onPress={() => router.navigate(ROUTES.impact)} />}
      >
        {vm.activities.length === 0 ? (
          <Empty>{t("home.myActivitiesEmpty")}</Empty>
        ) : (
          <Card>
            {vm.activities.map((activity) => (
              <ActivityRow key={activity.id} activity={activity} />
            ))}
          </Card>
        )}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: SPACE.md },
});
