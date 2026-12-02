// 「ひとことクエスト #01」 이벤트의 문구: 홈의 바다 배너(웹 · 앱)와 웹의 이벤트 소개 화면(/kikakusho/).
// 날짜 · 대상 · 경품은 모집 요강과 같은 말이에요 (core/questEvent.ts 의 주석).
import type { LocalizedText } from "../i18n";

export const event = {
  "event.kicker": { ja: "ひとことクエスト #01", ko: "한마디 퀘스트 #01" },
  "event.badge.upcoming": { ja: "もうすぐ開始", ko: "곧 시작" },
  "event.badge.open": { ja: "イベント開催中", ko: "이벤트 진행 중" },
  "event.badge.closed": { ja: "受付終了", ko: "접수 마감" },
  "event.title": { ja: "イベント開催！", ko: "이벤트 개시!" },
  "event.catch": { ja: "ひとことで企画書をつくって、景品をゲットしよう！", ko: "한마디로 기획서를 쓰고, 경품을 받자!" },
  "event.closedTitle": { ja: "たくさんのご応募、ありがとうございました！", ko: "많은 응모, 감사합니다!" },
  "event.closedCatch": { ja: "入賞した方には、12月4日（金）以降にご連絡します。", ko: "입상하신 분께는 12월 4일(금) 이후에 연락드려요." },
  "event.period": { ja: "受付 11/29（日）〜12/3（木）23:59", ko: "접수 11/29(일)~12/3(목) 23:59" },
  "event.daysLeft": { ja: "しめきりまで あと{days}日", ko: "마감까지 {days}일" },
  "event.lastDay": { ja: "きょうが しめきり（23:59まで）", ko: "오늘 마감 (23:59까지)" },
  "event.prizeLine": { ja: "入賞8名に、海のプラごみから生まれたアイテムをプレゼント", ko: "입상 8명에게 바다의 플라스틱 쓰레기로 만든 아이템 선물" },
  "event.bannerOpen": { ja: "イベントを見る", ko: "이벤트 보기" },
  "event.bannerLabel": { ja: "ひとことクエスト #01 のイベントページを開く", ko: "한마디 퀘스트 #01 의 이벤트 페이지 열기" },

  "event.write": { ja: "ひとことを書く", ko: "한마디 쓰기" },
  "event.writeClosed": { ja: "企画書づくりを試す", ko: "기획서 만들기 써 보기" },
  "event.closedWriteNote": {
    ja: "応募の受付は12月3日（木）23:59で終わりました。いまつくった企画書は、応募の対象になりません。",
    ko: "응모 접수는 12월 3일(목) 23:59 로 끝났어요. 지금 만든 기획서는 응모 대상이 아니에요.",
  },
  "event.backToEvent": { ja: "イベントのページへ", ko: "이벤트 페이지로" },

  "event.aboutTitle": { ja: "どんなイベント？", ko: "어떤 이벤트인가요?" },
  "event.about": {
    ja: "身のまわりのプラスチックごみを1つ減らすアイデアを、ひとこと（1〜2文）で書いてください。AIがその場で、6つの欄の企画書に整えます。できた企画書が、そのまま応募になります。",
    ko: "주변의 플라스틱 쓰레기를 하나 줄이는 아이디어를 한마디(1~2문장)로 써 주세요. AI 가 그 자리에서 6칸짜리 기획서로 정리해요. 만든 기획서가 그대로 응모가 돼요.",
  },
  "event.themeLabel": { ja: "テーマ", ko: "테마" },

  "event.howTitle": { ja: "参加のしかた", ko: "참여 방법" },
  "event.step1Title": { ja: "Googleでログイン", ko: "Google 로 로그인" },
  "event.step1": { ja: "名前とメールアドレスだけを使います。ほかに入力するものはありません。", ko: "이름과 메일 주소만 써요. 따로 입력할 것은 없어요." },
  "event.step2Title": { ja: "ひとことを書く", ko: "한마디 쓰기" },
  "event.step2": {
    ja: "「どうやって減らすか」を1つ書きます。「使わない」「がまんする」だけのひとことは、対象外です。",
    ko: "「어떻게 줄일지」를 하나 써요. 「안 쓴다」「참는다」만 있는 한마디는 대상이 아니에요.",
  },
  "event.step3Title": { ja: "AIが企画書に → 確かめて応募", ko: "AI 가 기획서로 → 확인하고 응모" },
  "event.step3": {
    ja: "30秒ほどで企画書ができます。内容を確かめて「この内容で応募する」を押せば、応募完了です。",
    ko: "30초쯤이면 기획서가 만들어져요. 내용을 확인하고 「이 내용으로 응모하기」를 누르면 응모 완료예요.",
  },

  "event.prizeTitle": { ja: "景品", ko: "경품" },
  "event.prize.excellent": { ja: "優秀賞 3名", ko: "우수상 3명" },
  "event.prize.excellentValue": { ja: "buøy（ブイ）のペンスタンド。3名に1つずつ（黒・白・青）", ko: "buøy(부이)의 펜 스탠드. 3명에게 하나씩 (검정 · 흰색 · 파랑)" },
  "event.prize.penBlack": { ja: "ペンスタンド（黒）", ko: "펜 스탠드 (검정)" },
  "event.prize.penWhite": { ja: "ペンスタンド（白）", ko: "펜 스탠드 (흰색)" },
  "event.prize.penBlue": { ja: "ペンスタンド（青）", ko: "펜 스탠드 (파랑)" },
  "event.prize.encouragement": { ja: "奨励賞 5名", ko: "장려상 5명" },
  "event.prize.encouragementValue": { ja: "buøy（ブイ）のキーホルダー。5名に1つずつ", ko: "buøy(부이)의 키홀더. 5명에게 하나씩" },
  "event.prize.keyholder": { ja: "Ocean Star キーホルダー（青）", ko: "Ocean Star 키홀더 (파랑)" },
  "event.prizeAbout": {
    ja: "buøy（ブイ）は、日本の海岸に流れ着いたプラスチックごみからつくられるブランドです。色をつけずにつくるので、模様はひとつずつ違います（写真：buøy）。",
    ko: "buøy(부이)는 일본 해안에 밀려온 플라스틱 쓰레기로 만드는 브랜드예요. 색을 입히지 않고 만들어서, 무늬가 하나하나 달라요 (사진: buøy).",
  },
  "event.prizeNote": { ja: "賞品は、在庫などの事情により、同じくらいの品に変えることがあります。", ko: "경품은 재고 등의 사정으로 비슷한 물건으로 바뀔 수 있어요." },

  "event.judgeTitle": { ja: "選考と結果", ko: "선정과 결과" },
  "event.judge": {
    ja: "「面白さ」「効果」「試しやすさ」で、点数の高い順に選びます。文章のうまさや長さは見ません。技術の知識もいりません。",
    ko: "「재미」「효과」「시도하기 쉬움」으로, 점수가 높은 순서로 골라요. 글솜씨나 길이는 보지 않아요. 기술 지식도 필요 없어요.",
  },
  "event.result": { ja: "12月4日（金）以降、入賞した方にGoogleのメールアドレスでご連絡します。", ko: "12월 4일(금) 이후, 입상하신 분께 Google 메일 주소로 연락드려요." },
  "event.whoTitle": { ja: "応募できる人", ko: "응모할 수 있는 사람" },
  // 12/2 에 고등학생도 응모할 수 있게 했어요 (그 전에는 「18歳以上の大学生・大学院生」)
  "event.who": { ja: "日本国内に住む高校生・大学生・大学院生", ko: "일본에 사는 고등학생 · 대학생 · 대학원생" },
  "event.whoNote": { ja: "18歳未満の方は、保護者の方の同意を得てから応募してください。", ko: "18세 미만인 분은 보호자의 동의를 받은 뒤 응모해 주세요." },

  "event.hostTitle": { ja: "主催", ko: "주최" },
  "event.hostName": { ja: "{name}（専修大学の学生チーム）", ko: "{name} (센슈대학 학생 팀)" },
  "event.hostAbout": {
    ja: "企業の課題（クエスト）に、学生がアイデアで挑戦するアプリ「{app}」をつくっています。",
    ko: "기업의 과제(퀘스트)에 학생이 아이디어로 도전하는 앱 「{app}」을 만들고 있어요.",
  },
  "event.logosTitle": { ja: "協力", ko: "협력" },
  "event.notesTitle": { ja: "ご注意", ko: "알아 둘 것" },
} as const satisfies Record<string, LocalizedText>;
