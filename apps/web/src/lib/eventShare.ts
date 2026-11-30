// 이벤트 소개 화면(/kikakusho/)의 링크를 LINE · X · 인스타 프로필에 붙였을 때의 미리보기(OGP).
// 미리보기는 크롤러가 정적 HTML 의 <head> 만 읽어서 만들어요 — 주소는 배포된 곳(GitHub Pages)의 절대 주소로 적어요.
// 이미지: public/event/og.jpg (1200×630). 경품 · 마감이 바뀌면 이미지와 문구를 같이 고쳐요.
import type { Metadata } from "next";
import { KIKAKUSHO_WEB_URL } from "@sdgs-compass/core/kikakusho";

export const EVENT_OG_IMAGE_FILE = "og.jpg";

/** 배포된 이벤트 소개 화면 기준의 미리보기 이미지 주소 (https://…/sdgs-compass/event/og.jpg) */
export const EVENT_OG_IMAGE_URL = new URL(`../event/${EVENT_OG_IMAGE_FILE}`, KIKAKUSHO_WEB_URL).toString();

const SHARE_TITLE = "ひとことクエスト #01｜ひとことで企画書をつくって、景品をゲット！";
const SHARE_DESCRIPTION =
  "身のまわりのプラスチックごみを1つ減らすアイデアを、ひとこと書くだけ。AIが企画書にします。入賞8名に、海に流れ着いたプラごみから生まれた buøy（ブイ）のペンスタンド・キーホルダー。12/3（木）23:59まで。";

export function eventShareMetadata(): Metadata {
  return {
    title: "ひとことクエスト #01",
    description: SHARE_DESCRIPTION,
    openGraph: {
      type: "website",
      url: KIKAKUSHO_WEB_URL,
      siteName: "SDGsコンパス",
      locale: "ja_JP",
      title: SHARE_TITLE,
      description: SHARE_DESCRIPTION,
      images: [{ url: EVENT_OG_IMAGE_URL, width: 1200, height: 630, alt: "ひとことクエスト #01 — ひとことで企画書をつくって、景品をゲット！" }],
    },
    twitter: { card: "summary_large_image", title: SHARE_TITLE, description: SHARE_DESCRIPTION, images: [EVENT_OG_IMAGE_URL] },
  };
}
