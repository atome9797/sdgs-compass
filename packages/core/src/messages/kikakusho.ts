// 한마디 → 기획서 (AI · 試験版) 화면의 문구. 화면은 웹(/kikakusho/write/)에 있고(Google 로그인), 웹 · 앱의 홈 배너 → 이벤트 소개(/kikakusho/)에서 와요.
// 6칸의 이름은 서버의 기획서 글(apps/api/src/kikakusho/rules.ts 의 FIELD_LABELS)과 같은 말이에요.
import type { LocalizedText } from "../i18n";

export const kikakusho = {
  "kikakusho.title": { ja: "ひとこと → 企画書", ko: "한마디 → 기획서" },
  "kikakusho.badge": { ja: "AI・試験版", ko: "AI · 시험판" },
  "kikakusho.lead": {
    ja: "アイデアをひとことで書いてボタンを押すと、AIが6つの欄の企画書に整えます。",
    ko: "아이디어를 한마디로 쓰고 버튼을 누르면, AI 가 6칸짜리 기획서로 정리해 줘요.",
  },
  "kikakusho.themeLabel": { ja: "テーマ", ko: "테마" },
  "kikakusho.inputLabel": { ja: "あなたのひとこと", ko: "나의 한마디" },
  "kikakusho.inputHint": { ja: "「だれの」「なにを」「どうやって」減らすかが入ると、企画書になりやすくなります。", ko: "「누구의」「무엇을」「어떻게」 줄일지가 들어가면 기획서가 되기 쉬워요." },
  "kikakusho.placeholder": { ja: "例：コンビニでレジ袋をことわった人に、スタンプを1つあげる", ko: "예: 편의점에서 비닐봉지를 거절한 사람에게 도장을 하나 줘요" },
  "kikakusho.privacy": {
    ja: "ボタンを押すと、入力した文がAI（米国Anthropic社のClaude）に送られます。名前・連絡先・学校名などは書かないでください。",
    ko: "버튼을 누르면 입력한 글이 AI(미국 Anthropic 사의 Claude)로 보내져요. 이름 · 연락처 · 학교 이름 같은 것은 쓰지 마세요.",
  },
  "kikakusho.submit": { ja: "企画書にする", ko: "기획서로 만들기" },
  "kikakusho.loginLead": { ja: "Googleでログインすると、企画書にできます。ほかに入力するものはありません。", ko: "Google 로 로그인하면 기획서로 만들 수 있어요. 따로 입력할 것은 없어요." },
  "kikakusho.loginPrivacy": {
    ja: "ログインすると、Googleアカウントの名前とメールアドレスを、入賞のご連絡と賞品のご案内のためだけに使います。ボタンを押したひとことと企画書は、クエストの応募として記録します（受付期間内のものが対象。2027年1月末までに消します）。企画書は、名前やメールアドレスを出さずに、企業の方に見ていただくことがあります。",
    ko: "로그인하면 Google 계정의 이름과 메일 주소를 입상 연락과 상품 안내에만 써요. 버튼을 누른 한마디와 기획서는 퀘스트 응모로 기록해요 (접수 기간 안의 것만 대상. 2027년 1월 말까지 지워요). 기획서는 이름이나 메일 주소를 빼고 기업 분들께 보여 드릴 수 있어요.",
  },
  "kikakusho.loginLoading": { ja: "ログインの準備をしています…", ko: "로그인을 준비하고 있어요…" },
  "kikakusho.loginUnavailable": { ja: "いまはGoogleでログインできません。少ししてから、もう一度開いてください。", ko: "지금은 Google 로 로그인할 수 없어요. 잠시 뒤에 다시 열어 주세요." },
  "kikakusho.inApp.title": { ja: "このままでは、Googleでログインできません", ko: "이대로는 Google 로 로그인할 수 없어요" },
  "kikakusho.inApp.body": {
    ja: "Instagram・Facebookなどのアプリの中で開いたページでは、Googleの決まりでログインが止められます。SafariやChromeで開きなおすと参加できます。",
    ko: "Instagram · Facebook 같은 앱 안에서 연 페이지에서는 Google 의 규칙 때문에 로그인이 막혀요. Safari 나 Chrome 으로 다시 열면 참여할 수 있어요.",
  },
  "kikakusho.inApp.howto": { ja: "画面の「…」や「⋮」のメニューから「ブラウザで開く」を選んでください。", ko: "화면의 「…」 나 「⋮」 메뉴에서 「브라우저로 열기」를 골라 주세요." },
  "kikakusho.inApp.open": { ja: "ブラウザで開く", ko: "브라우저로 열기" },
  "kikakusho.inApp.copy": { ja: "リンクをコピー", ko: "링크 복사" },
  "kikakusho.inApp.copied": { ja: "コピーしました。SafariやChromeに貼りつけて開いてください。", ko: "복사했어요. Safari 나 Chrome 에 붙여 넣어 열어 주세요." },
  "kikakusho.inApp.copyFailed": { ja: "コピーできませんでした。このアドレスをSafariやChromeで開いてください：{url}", ko: "복사하지 못했어요. 이 주소를 Safari 나 Chrome 에서 열어 주세요: {url}" },
  "kikakusho.loggedInAs": { ja: "{name} さんとしてログイン中", ko: "{name} 님으로 로그인 중" },
  "kikakusho.logout": { ja: "ログアウト", ko: "로그아웃" },
  "kikakusho.recorded": { ja: "クエストの応募として記録しました。入賞したら、Googleのメールアドレスにご連絡します。", ko: "퀘스트 응모로 기록했어요. 입상하면 Google 메일 주소로 연락드려요." },
  "kikakusho.notRecorded": { ja: "応募として記録できませんでした。お手数ですが、もう一度ボタンを押してください。", ko: "응모로 기록하지 못했어요. 번거롭지만 버튼을 한 번 더 눌러 주세요." },
  "kikakusho.loading": { ja: "AIが企画書を書いています…（30秒ほどかかります）", ko: "AI 가 기획서를 쓰고 있어요… (30초쯤 걸려요)" },
  "kikakusho.resultTitle": { ja: "企画書（下書き）", ko: "기획서 (초안)" },
  "kikakusho.resultNote": { ja: "AIが整えた下書きです。内容は自分で確かめてから使ってください。", ko: "AI 가 정리한 초안이에요. 내용은 직접 확인한 뒤에 써 주세요." },
  "kikakusho.resultLangNote": { ja: "企画書は日本語で作られます。", ko: "기획서는 일본어로 만들어져요." },

  "kikakusho.field.who": { ja: "① だれが困っている？", ko: "① 누가 곤란한가요?" },
  "kikakusho.field.problem": { ja: "② 何に困っている？（いまはどうしている？）", ko: "② 무엇이 곤란한가요? (지금은 어떻게 하고 있나요?)" },
  "kikakusho.field.summary": { ja: "③ ひとことで言うと？", ko: "③ 한마디로 말하면?" },
  "kikakusho.field.action": { ja: "④ どうする？", ko: "④ 어떻게 하나요?" },
  "kikakusho.field.firstStep": { ja: "⑤ まず試す一歩", ko: "⑤ 먼저 해 볼 한 걸음" },
  "kikakusho.field.metric": { ja: "⑥ うまくいったと言える数字", ko: "⑥ 잘됐다고 말할 수 있는 숫자" },

  "kikakusho.added": { ja: "AIが足した案", ko: "AI 가 보탠 안" },
  "kikakusho.addedNote": { ja: "「AIが足した案」が付いた文は、AIが足した案です。ちがうと思ったら、自由に直してください。", ko: "「AI 가 보탠 안」이 붙은 문장은 AI 가 보탠 안이에요. 다르다고 생각하면 자유롭게 고쳐 주세요." },
  "kikakusho.needsCheck": { ja: "〔要確認〕の所は、自分で確かめて書き直すか、消してください。", ko: "〔要確認〕 부분은 직접 확인해서 고쳐 쓰거나 지워 주세요." },
  "kikakusho.masked": { ja: "連絡先のように見える部分は、AIに送る前に伏せました。", ko: "연락처처럼 보이는 부분은 AI 에 보내기 전에 가렸어요." },
  "kikakusho.questionsTitle": { ja: "ここを書き足すと、もっとよくなります", ko: "여기를 더 쓰면 더 좋아져요" },
  "kikakusho.reasonLabel": { ja: "AIのコメント", ko: "AI 의 코멘트" },
  "kikakusho.copy": { ja: "企画書をコピー", ko: "기획서 복사" },
  "kikakusho.copied": { ja: "企画書をコピーしました", ko: "기획서를 복사했어요" },
  "kikakusho.copyFail": { ja: "コピーできませんでした。企画書の文字を選んでコピーしてください。", ko: "복사하지 못했어요. 기획서 글자를 선택해서 복사해 주세요." },
  "kikakusho.retry": { ja: "書き直して、もう一度", ko: "고쳐 써서 다시 하기" },

  "kikakusho.result.no_method": {
    ja: "「どうやって減らすか」が書かれていないので、企画書にできませんでした。やり方を1つ足して、もう一度ためしてください。",
    ko: "「어떻게 줄일지」가 없어서 기획서로 만들지 못했어요. 방법을 하나 더해서 다시 해 보세요.",
  },
  "kikakusho.result.off_theme": { ja: "テーマとちがう内容のようです。テーマに合わせて書き直してみてください。", ko: "테마와 다른 내용 같아요. 테마에 맞춰 다시 써 보세요." },
  "kikakusho.result.needs_review": { ja: "AIだけでは企画書にできませんでした。書き方を変えて、もう一度ためしてください。", ko: "AI 만으로는 기획서로 만들지 못했어요. 표현을 바꿔서 다시 해 보세요." },

  "kikakusho.error.empty": { ja: "ひとことを書いてください", ko: "한마디를 써 주세요" },
  "kikakusho.error.tooLong": { ja: "ひとことは{max}字以内で書いてください", ko: "한마디는 {max}자 이내로 써 주세요" },
  "kikakusho.error.login": { ja: "ログインの有効期限が切れました。もう一度Googleでログインしてください。", ko: "로그인이 만료됐어요. 다시 Google 로 로그인해 주세요." },
  "kikakusho.error.user": { ja: "続けて使ったので、少し休んでいます。{minutes}分ほどしてから、もう一度ためしてください。", ko: "연달아 써서 잠깐 쉬고 있어요. {minutes}분쯤 뒤에 다시 해 보세요." },
  "kikakusho.error.hourly": { ja: "いま、たくさん使われています。{minutes}分ほどしてから、もう一度ためしてください。", ko: "지금 많이 쓰이고 있어요. {minutes}분쯤 뒤에 다시 해 보세요." },
  "kikakusho.error.daily": { ja: "今日の試験版の回数が上限になりました。明日またためしてください。", ko: "오늘 시험판의 횟수가 다 찼어요. 내일 다시 해 보세요." },
  "kikakusho.error.off": { ja: "いまは試験版をお休みしています。", ko: "지금은 시험판을 쉬고 있어요." },
  "kikakusho.error.ai": { ja: "AIがうまく答えられませんでした。少ししてから、もう一度ためしてください。", ko: "AI 가 제대로 답하지 못했어요. 잠시 뒤에 다시 해 보세요." },
  "kikakusho.error.network": { ja: "サーバーにつながりませんでした。通信を確かめて、もう一度ためしてください。", ko: "서버에 연결하지 못했어요. 통신을 확인하고 다시 해 보세요." },

  // 홈에서 들어가는 카드
  "kikakusho.openInBrowser": { ja: "ブラウザで開く", ko: "브라우저로 열기" },
} as const satisfies Record<string, LocalizedText>;
