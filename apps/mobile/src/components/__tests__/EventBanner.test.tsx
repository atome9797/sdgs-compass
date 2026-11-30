// 홈의 「ひとことクエスト #01」 배너: 접수 중 · 마지막 날 · 마감 뒤의 글, 누르면 웹의 이벤트 소개를 브라우저로 열어요.
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Linking } from "react-native";
import { makeT } from "@sdgs-compass/core/messages";
import { EventBanner } from "../EventBanner";

const t = makeT("ja");
const URL = "https://atome9797.github.io/sdgs-compass/kikakusho/";
const at = (iso: string) => Date.parse(iso);

beforeEach(() => {
  jest.clearAllMocks();
});

afterEach(() => {
  jest.restoreAllMocks();
});

test("접수 중: 「イベント開催！」 · 경품 · 기간 · 남은 날, 누르면 이벤트 소개를 브라우저로 열어요", async () => {
  const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  await render(<EventBanner testID="banner" t={t} url={URL} now={at("2026-11-30T21:00:00+09:00")} />);
  expect(screen.getByText("イベント開催中")).toBeTruthy();
  expect(screen.getByText("イベント開催！")).toBeTruthy();
  expect(screen.getByText("ひとことで企画書をつくって、景品をゲットしよう！")).toBeTruthy();
  expect(screen.getByText(/入賞8名に、海のプラごみから生まれたアイテムをプレゼント/)).toBeTruthy();
  expect(screen.getByText("しめきりまで あと3日")).toBeTruthy();

  const banner = screen.getByTestId("banner");
  expect(banner.props.accessibilityRole).toBe("link");
  expect(banner.props.accessibilityLabel).toBe(t("event.bannerLabel"));
  await fireEvent.press(banner);
  expect(open).toHaveBeenCalledWith(URL);
});

test("마지막 날은 「きょうが しめきり」", async () => {
  await render(<EventBanner t={t} url={URL} now={at("2026-12-03T09:00:00+09:00")} />);
  expect(screen.getByText("きょうが しめきり（23:59まで）")).toBeTruthy();
});

test("마감 뒤: 감사 인사와 결과 연락 안내, 경품 · 남은 날은 보이지 않아요", async () => {
  await render(<EventBanner t={t} url={URL} now={at("2026-12-05T10:00:00+09:00")} />);
  expect(screen.getByText("受付終了")).toBeTruthy();
  expect(screen.getByText("たくさんのご応募、ありがとうございました！")).toBeTruthy();
  expect(screen.queryByText(/入賞8名に/)).toBeNull();
  expect(screen.queryByText(/しめきりまで/)).toBeNull();
});
