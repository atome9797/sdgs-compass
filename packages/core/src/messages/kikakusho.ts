// 한마디 → 기획서 (AI · 試験版) 화면의 문구. 화면은 웹(/kikakusho/write/)에 있고(Google 로그인), 웹 · 앱의 홈 배너 → 이벤트 소개(/kikakusho/)에서 와요.
// 6칸의 이름은 서버의 기획서 글(apps/api/src/kikakusho/rules.ts 의 FIELD_LABELS)과 같은 말이에요.
import type { LocalizedText } from "../i18n";

export const kikakusho = {
  "kikakusho.title": { ja: "ひとこと → 企画書", ko: "한마디 → 기획서" },
  "kikakusho.badge": { ja: "AI・試験版", ko: "AI · 시험판" },
  "kikakusho.lead": {
    ja: "アイデアをひとことで書いてボタンを押すと、AIが6つの欄の企画書に整えます。内容を確かめてから応募できます。",
    ko: "아이디어를 한마디로 쓰고 버튼을 누르면, AI 가 6칸짜리 기획서로 정리해 줘요. 내용을 확인한 뒤에 응모할 수 있어요.",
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
  // 2026-12-02: 응모 접수 메일(시트의 Apps Script 가 보내요)을 쓰는 곳에 더했어요
  "kikakusho.loginPrivacy": {
    ja: "ログインすると、Googleアカウントの名前とメールアドレスを、応募の受付のお知らせ、入賞のご連絡、賞品のご案内のためだけに使います。ボタンを押したひとことと企画書は、クエストの応募として記録します（受付期間内のものが対象。2027年1月末までに消します）。企画書は、名前やメールアドレスを出さずに、企業の方に見ていただくことがあります。",
    ko: "로그인하면 Google 계정의 이름과 메일 주소를 응모 접수 안내, 입상 연락, 상품 안내에만 써요. 버튼을 누른 한마디와 기획서는 퀘스트 응모로 기록해요 (접수 기간 안의 것만 대상. 2027년 1월 말까지 지워요). 기획서는 이름이나 메일 주소를 빼고 기업 분들께 보여 드릴 수 있어요.",
  },
  "kikakusho.loginLoading": { ja: "ログインの準備をしています…", ko: "로그인을 준비하고 있어요…" },
  // 서버가 쉬고 있었으면(무료 서버) 처음 한 번은 깨어나는 데 시간이 걸려요
  "kikakusho.connecting": { ja: "サーバーにつないでいます…", ko: "서버에 연결하고 있어요…" },
  "kikakusho.connectingNote": { ja: "はじめて開いたときは、少し時間がかかることがあります。", ko: "처음 열 때는 조금 시간이 걸릴 수 있어요." },
  "kikakusho.loginUnavailable": { ja: "いまはGoogleでログインできません。少ししてから、もう一度開いてください。", ko: "지금은 Google 로 로그인할 수 없어요. 잠시 뒤에 다시 열어 주세요." },
  "kikakusho.inApp.title": { ja: "このままでは、Googleでログインできません", ko: "이대로는 Google 로 로그인할 수 없어요" },
  "kikakusho.inApp.body": {
    ja: "Instagram・X・Facebookなどのアプリの中で開いたページでは、Googleの決まりでログインが止められます。SafariやChromeで開きなおすと参加できます。",
    ko: "Instagram · X · Facebook 같은 앱 안에서 연 페이지에서는 Google 의 규칙 때문에 로그인이 막혀요. Safari 나 Chrome 으로 다시 열면 참여할 수 있어요.",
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
  // 응모 전에 기획서를 확인하는 화면 (「この内容で応募する」를 눌러야 응모가 돼요)
  "kikakusho.review.title": { ja: "企画書ができました", ko: "기획서가 만들어졌어요" },
  "kikakusho.review.lead": {
    ja: "まだ応募は終わっていません。内容を確かめて、よければ下の「この内容で応募する」を押してください。",
    ko: "아직 응모가 끝나지 않았어요. 내용을 확인하고, 괜찮으면 아래의 「이 내용으로 응모하기」를 눌러 주세요.",
  },
  // 칸을 고칠 수 있는 서버일 때의 안내 (2026-12-02 — 마음에 들지 않으면 AI 를 다시 부르지 않고 직접 고쳐요)
  "kikakusho.review.leadEdit": {
    ja: "まだ応募は終わっていません。内容を確かめて、直したいところは「直す」で書きかえてから、下の「この内容で応募する」を押してください。",
    ko: "아직 응모가 끝나지 않았어요. 내용을 확인하고, 고치고 싶은 곳은 「고치기」로 바꾼 뒤 아래의 「이 내용으로 응모하기」를 눌러 주세요.",
  },
  "kikakusho.review.edit": { ja: "直す", ko: "고치기" },
  "kikakusho.review.editAria": { ja: "「{field}」を直す", ko: "「{field}」 고치기" },
  "kikakusho.review.revert": { ja: "AIの案に戻す", ko: "AI 의 안으로 되돌리기" },
  "kikakusho.review.revertAria": { ja: "「{field}」をAIの案に戻す", ko: "「{field}」을(를) AI 의 안으로 되돌리기" },
  "kikakusho.review.changed": { ja: "直した", ko: "고침" },
  "kikakusho.review.editHint": {
    ja: "自由に書きかえられます（1つの欄{max}字まで）。AIが足した文をそのまま使うときは、「（AIが足した案）」の印を消さずに残してください。",
    ko: "자유롭게 바꿀 수 있어요 (한 칸에 {max}자까지). AI 가 보탠 문장을 그대로 쓸 때는 문장 끝의 「AI 가 보탠 안」 표시를 지우지 말고 남겨 주세요.",
  },
  "kikakusho.review.editEmpty": { ja: "空の欄があります。書きこむか、「AIの案に戻す」を押してください。", ko: "빈 칸이 있어요. 내용을 쓰거나 「AI 의 안으로 되돌리기」를 눌러 주세요." },
  "kikakusho.review.editTooLong": { ja: "{max}字をこえている欄があります。短くしてください。", ko: "{max}자를 넘는 칸이 있어요. 줄여 주세요." },
  "kikakusho.review.confirm": { ja: "この内容で応募する", ko: "이 내용으로 응모하기" },
  "kikakusho.review.confirming": { ja: "応募しています…", ko: "응모하고 있어요…" },
  "kikakusho.review.rewrite": { ja: "ひとことを書き直す", ko: "한마디 다시 쓰기" },
  "kikakusho.review.note": {
    ja: "書き直すと、AIがもう一度企画書を作ります。この画面のまま60分たつと、作り直しになります。",
    ko: "다시 쓰면 AI 가 기획서를 다시 만들어요. 이 화면에서 60분이 지나면 다시 만들어야 해요.",
  },
  "kikakusho.loading": { ja: "AIが企画書を書いています…（30秒ほどかかります）", ko: "AI 가 기획서를 쓰고 있어요… (30초쯤 걸려요)" },
  // 기다리는 동안의 「Now Loading」 화면 (게임의 로딩 화면처럼: 칸칸이 차는 막대 · 하나씩 켜지는 단계 · TIPS)
  "kikakusho.writing.kicker": { ja: "NOW LOADING", ko: "NOW LOADING" },
  "kikakusho.writing.title": { ja: "AIが企画書を書いています", ko: "AI 가 기획서를 쓰고 있어요" },
  "kikakusho.writing.done": { ja: "完了！", ko: "완료!" },
  "kikakusho.writing.progress": { ja: "{step}/{total}：{label}", ko: "{step}/{total}: {label}" },
  "kikakusho.writing.step.read": { ja: "ひとことを読んでいます", ko: "한마디를 읽고 있어요" },
  "kikakusho.writing.step.who": { ja: "だれが、何に困っているかを考えています", ko: "누가 무엇에 곤란한지 생각하고 있어요" },
  "kikakusho.writing.step.action": { ja: "どうするか・まず試す一歩をまとめています", ko: "어떻게 할지 · 먼저 해 볼 한 걸음을 정리하고 있어요" },
  "kikakusho.writing.step.metric": { ja: "うまくいったと言える数字を考えています", ko: "잘됐다고 말할 수 있는 숫자를 생각하고 있어요" },
  "kikakusho.writing.step.finish": { ja: "6つの欄にまとめて、仕上げています", ko: "6칸으로 정리해서 마무리하고 있어요" },
  "kikakusho.writing.tipLabel": { ja: "TIPS", ko: "TIPS" },
  "kikakusho.writing.tip.fields": {
    ja: "企画書は「だれが」「何に困っている」「ひとことで」「どうする」「まず試す一歩」「数字」の6つの欄でできています。",
    ko: "기획서는 「누가」「무엇이 곤란한지」「한마디로」「어떻게」「먼저 해 볼 한 걸음」「숫자」의 6칸으로 되어 있어요.",
  },
  "kikakusho.writing.tip.metric": { ja: "「うまくいったと言える数字」があると、アイデアのよさが伝わりやすくなります。", ko: "「잘됐다고 말할 수 있는 숫자」가 있으면 아이디어의 좋은 점이 잘 전해져요." },
  "kikakusho.writing.tip.retry": { ja: "ひとことを書き直して、もう一度企画書にすることもできます。", ko: "한마디를 고쳐 써서 다시 기획서로 만들 수도 있어요." },
  "kikakusho.writing.estimate": { ja: "ふつう15〜30秒ほどで終わります。このままお待ちください。", ko: "보통 15~30초쯤이면 끝나요. 이대로 기다려 주세요." },
  "kikakusho.writing.slow": { ja: "いつもより時間がかかっています。もう少しお待ちください。", ko: "평소보다 시간이 걸리고 있어요. 조금만 더 기다려 주세요." },
  "kikakusho.resultTitle": { ja: "企画書（下書き）", ko: "기획서 (초안)" },
  "kikakusho.resultNote": { ja: "AIが整えた下書きです。内容は自分で確かめてから使ってください。", ko: "AI 가 정리한 초안이에요. 내용은 직접 확인한 뒤에 써 주세요." },
  "kikakusho.resultLangNote": { ja: "企画書は日本語で作られます。", ko: "기획서는 일본어로 만들어져요." },
  // 2026-12-03: 한국어 화면에서는 기획서를 한국어로 만들어요 (서버가 ko 로 답했을 때)
  "kikakusho.resultLangNoteKo": {
    ja: "企画書は韓国語で作られます。審査のときは、日本語に訳して読みます。",
    ko: "기획서는 한국어로 만들어져요. 심사할 때는 일본어로 번역해서 봐요.",
  },

  "kikakusho.field.who": { ja: "① だれが困っている？", ko: "① 누가 곤란한가요?" },
  "kikakusho.field.problem": { ja: "② 何に困っている？（いまはどうしている？）", ko: "② 무엇이 곤란한가요? (지금은 어떻게 하고 있나요?)" },
  "kikakusho.field.summary": { ja: "③ ひとことで言うと？", ko: "③ 한마디로 말하면?" },
  "kikakusho.field.action": { ja: "④ どうする？", ko: "④ 어떻게 하나요?" },
  "kikakusho.field.firstStep": { ja: "⑤ まず試す一歩", ko: "⑤ 먼저 해 볼 한 걸음" },
  "kikakusho.field.metric": { ja: "⑥ うまくいったと言える数字", ko: "⑥ 잘됐다고 말할 수 있는 숫자" },

  "kikakusho.added": { ja: "AIが足した案", ko: "AI 가 보탠 안" },
  // 확인 화면에서 본인이 고쳐서 응모한 칸
  "kikakusho.edited": { ja: "自分で直した", ko: "직접 고침" },
  "kikakusho.addedNote": { ja: "「AIが足した案」が付いた文は、AIが足した案です。ちがうと思ったら、自由に直してください。", ko: "「AI 가 보탠 안」이 붙은 문장은 AI 가 보탠 안이에요. 다르다고 생각하면 자유롭게 고쳐 주세요." },
  "kikakusho.needsCheck": { ja: "〔要確認〕の所は、自分で確かめて書き直すか、消してください。", ko: "〔要確認〕 부분은 직접 확인해서 고쳐 쓰거나 지워 주세요." },
  "kikakusho.masked": { ja: "連絡先のように見える部分は、AIに送る前に伏せました。", ko: "연락처처럼 보이는 부분은 AI 에 보내기 전에 가렸어요." },
  "kikakusho.questionsTitle": { ja: "ここを書き足すと、もっとよくなります", ko: "여기를 더 쓰면 더 좋아져요" },
  "kikakusho.reasonLabel": { ja: "AIのコメント", ko: "AI 의 코멘트" },
  "kikakusho.copy": { ja: "企画書をコピー", ko: "기획서 복사" },
  "kikakusho.copied": { ja: "企画書をコピーしました", ko: "기획서를 복사했어요" },
  "kikakusho.copyFail": { ja: "コピーできませんでした。企画書の文字を選んでコピーしてください。", ko: "복사하지 못했어요. 기획서 글자를 선택해서 복사해 주세요." },
  "kikakusho.retry": { ja: "書き直して、もう一度", ko: "고쳐 써서 다시 하기" },

  // 응모를 마친 화면 (대상 · 기록됨 · 응모 기간 안일 때): 「応募完了！」 → 「完了」 단추로 홈. 확인 메시지는 「メッセージ」에도 남아요
  "kikakusho.submitted.title": { ja: "応募完了！", ko: "응모 완료!" },
  "kikakusho.submitted.lead": { ja: "ひとことクエスト #01 に、企画書を応募しました。", ko: "한마디 퀘스트 #01 에 기획서를 응모했어요." },
  "kikakusho.submitted.at": { ja: "受付：{date}", ko: "접수: {date}" },
  "kikakusho.submitted.inbox": { ja: "応募したことは「メッセージ」でいつでも確かめられます。", ko: "응모한 것은 「메시지」에서 언제든 확인할 수 있어요." },
  "kikakusho.submitted.inboxLink": { ja: "メッセージを見る", ko: "메시지 보기" },
  "kikakusho.submitted.deviceNote": { ja: "※ メッセージは、この端末のこのブラウザに保存されます。", ko: "※ 메시지는 이 기기의 이 브라우저에 저장돼요." },
  "kikakusho.submitted.done": { ja: "完了", ko: "완료" },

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
  "kikakusho.error.expired": {
    ja: "時間がたったため、この企画書では応募できませんでした。お手数ですが、もう一度「企画書にする」を押してください。",
    ko: "시간이 지나서 이 기획서로는 응모하지 못했어요. 번거롭지만 다시 「기획서로 만들기」를 눌러 주세요.",
  },
  "kikakusho.error.edit": {
    ja: "直した内容を受け付けられませんでした。空の欄や、{max}字をこえる欄がないか確かめてください。",
    ko: "고친 내용을 받지 못했어요. 빈 칸이나 {max}자를 넘는 칸이 없는지 확인해 주세요.",
  },
  "kikakusho.error.save": {
    ja: "応募を記録できませんでした。少し待ってから、もう一度「この内容で応募する」を押してください。",
    ko: "응모를 기록하지 못했어요. 잠시 뒤에 다시 「이 내용으로 응모하기」를 눌러 주세요.",
  },

  // 홈에서 들어가는 카드
  "kikakusho.openInBrowser": { ja: "ブラウザで開く", ko: "브라우저로 열기" },
} as const satisfies Record<string, LocalizedText>;
