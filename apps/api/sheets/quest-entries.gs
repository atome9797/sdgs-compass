/**
 * @OnlyCurrentDoc
 */
// SDGsコンパス｜「ひとことクエスト #01」 응모 목록을 이 구글 스프레드시트로 가져와요 (10분마다 · 메뉴에서 바로).
// 「受付メール」를 켜면, 새 응모마다 응모자의 Google 메일로 「受け付けました」를 보내요 (2026-12-02 추가).
// - 보내는 사람은 이 스크립트를 설치한(트리거를 만든) Google 계정이에요. 응모자에게 그 주소가 보여요
// - 켜기 전에 들어온 응모에는 보내지 않아요 (메뉴의 「開始前の応募者にも送る」로만). 運営メモ에 「テスト」 · 「送らない」가 있으면 보내지 않아요
// - 보낸 응모는 스크립트 속성(RECEIPT_STATE)에 응모 ID 로 남겨요 → 두 번 보내지 않아요. 맨 뒤 「受付メール」 열에 보여요
// 설치 · 쓰는 법: docs/ai-kikakusho.md 의 「응모 목록을 구글 스프레드시트로 보기」
// - 관리자 토큰은 코드에 적지 않아요: [프로젝트 설정] → [스크립트 속성] 의 ADMIN_API_TOKEN 에서 읽어요
// - 이름 · 메일이 들어 있어요. 운영팀 밖으로는 공유하지 않아요 (입상 연락 · 상품 안내에만. 2027-01-31 까지 지워요)
//   편집자는 스크립트 속성의 토큰도 볼 수 있어요: 운영팀과 나눌 때는 「뷰어」로, 편집자는 믿을 수 있는 사람만
// - 「運営メモ」 열(A열)에 쓴 글은 갱신해도 남아요 (응모 ID 마다). 다른 열은 매번 서버의 내용으로 덮어써요
// - 응모자가 쓴 글은 수식 · 날짜 · 숫자로 바뀌지 않게 글자 그대로 넣어요 (앞에 ' 를 붙여요. 칸에는 보이지 않아요)
// 시험: apps/api/src/questEntriesSheet.test.ts (가짜 시트로 이 파일을 그대로 돌려요)

const API_URL = 'https://sdgs-compass-api.onrender.com/v1/admin/quest/entries';
const TOKEN_PROPERTY = 'ADMIN_API_TOKEN';
const SHEET_NAME = '応募一覧';
const MEMO_HEADER = '運営メモ';
const ID_HEADER = 'ID';
/** 1행 = 최종 갱신 · 건수, 2행 = 머리글, 3행부터 응모 */
const HEADER_ROW = 2;
/** 스크립트가 채우는 열 (맨 뒤). 서버의 열이 아니에요 */
const RECEIPT_HEADER = '受付メール';
/** 受付メール를 켰는지 · 응모 ID 마다의 상태 (JSON). 스크립트 속성 */
const RECEIPT_ENABLED_PROPERTY = 'RECEIPT_ENABLED';
const RECEIPT_STATE_PROPERTY = 'RECEIPT_STATE';
/** 켜기 전에 들어온 응모의 상태 (보내지 않아요) */
const RECEIPT_BEFORE = '開始前のため送っていません';
/** 運営メモ에 이 말이 있으면 보내지 않아요 */
const RECEIPT_SKIP_WORDS = ['テスト', '送らない'];
const RECEIPT_SENDER_NAME = 'SDGsコンパス';
const RECEIPT_SUBJECT = '【SDGsコンパス】ひとことクエスト #01 のご応募を受け付けました';
const QUEST_DEADLINE = '2026年12月3日（木）23:59';
const QUEST_RESULT = '12月4日（金）以降';
/** 넓게 · 줄바꿈해서 보여 줄 열 (머리글이 이것으로 시작하면) */
const WIDE_HEADERS = ['ひとこと', '①', '②', '③', '④', '⑤', '⑥', '判定の理由', 'AIからの質問', '直す前のAIの案'];
/** 서버가 자고 있었을 때(무료 서버) 다시 해 보기 전에 기다리는 시간 */
const WAKE_WAIT_MS = 30 * 1000;

/** 스프레드시트를 열면 메뉴를 붙여요 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('SDGsコンパス')
    .addItem('いま更新する', 'refreshEntries')
    .addItem('10分ごとの自動更新をはじめる', 'setupAutoRefresh')
    .addItem('自動更新を止める', 'stopAutoRefresh')
    .addSeparator()
    .addItem('受付メールをはじめる（これからの応募）', 'startReceipts')
    .addItem('開始前の応募者にも受付メールを送る', 'sendReceiptsToEarlier')
    .addItem('受付メールを止める', 'stopReceipts')
    .addToUi();
}

/** 서버에서 응모 목록을 읽어 「応募一覧」 시트에 써요 */
function refreshEntries() {
  const lock = LockService.getScriptLock();
  // 다른 갱신이 돌고 있으면 그쪽에 맡겨요
  if (!lock.tryLock(30 * 1000)) return;
  try {
    const sheet = entriesSheet_();
    let table;
    try {
      table = fetchTable_();
    } catch (error) {
      // 표는 그대로 두고 1행에만 알려요 (다음 갱신이 성공하면 지워져요)
      sheet.getRange(1, 1).setValue('更新できませんでした（' + nowJst_() + '）：' + messageOf_(error));
      throw error;
    }
    const memos = readMemos_(sheet);
    // 새 응모에 受付メール (켜져 있을 때만). 보낸 결과까지 표에 써요
    const receipts = sendReceipts_(table, memos);
    writeTable_(sheet, table, memos, receipts);
  } finally {
    lock.releaseLock();
  }
}

/**
 * 10분마다 refreshEntries 를 돌려요 (전에 만든 것은 지우고 하나만). 바로 한 번 갱신해요.
 * 受付メール가 10분 안에 가고, 무료 서버도 잠들지 않아요 (15분 동안 요청이 없으면 잠들어요)
 */
function setupAutoRefresh() {
  stopAutoRefresh();
  ScriptApp.newTrigger('refreshEntries').timeBased().everyMinutes(10).create();
  refreshEntries();
}

function stopAutoRefresh() {
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === 'refreshEntries') ScriptApp.deleteTrigger(trigger);
  });
}

/** 예전 이름 (편집기에서 직접 돌릴 때를 위해 남겨요) */
function setupHourlyTrigger() {
  setupAutoRefresh();
}

function stopHourlyTrigger() {
  stopAutoRefresh();
}

/** 受付メール를 켜요. 지금 목록에 있는 응모는 「開始前」으로 두고, 이 뒤에 들어오는 응모에만 보내요 */
function startReceipts() {
  const table = fetchTable_();
  const state = receiptState_();
  const idIndex = table.columns.indexOf(ID_HEADER);
  table.rows.forEach(function (row) {
    const id = String(row[idIndex]);
    if (!state[id]) state[id] = RECEIPT_BEFORE;
  });
  saveReceiptState_(state);
  PropertiesService.getScriptProperties().setProperty(RECEIPT_ENABLED_PROPERTY, 'yes');
  refreshEntries();
}

function stopReceipts() {
  PropertiesService.getScriptProperties().deleteProperty(RECEIPT_ENABLED_PROPERTY);
  refreshEntries();
}

/** 아직 보내지 않은 응모(켜기 전에 들어온 것 포함 · 受付期間 안 · 運営メモ에 「テスト」 · 「送らない」가 없는 것)에 보내요. 몇 건인지 묻고 나서 */
function sendReceiptsToEarlier() {
  const state = receiptState_();
  const sheet = entriesSheet_();
  const table = fetchTable_();
  const memos = readMemos_(sheet);
  const targets = receiptTargets_(table, memos, state, true);
  const ui = SpreadsheetApp.getUi();
  if (targets.length === 0) {
    ui.alert('送る応募はありません。');
    return;
  }
  const answer = ui.alert('開始前の応募 ' + targets.length + '件に、受付メールを送りますか？（送り元：このスクリプトを動かしているGoogleアカウント）', ui.ButtonSet.OK_CANCEL);
  if (answer !== ui.Button.OK) return;
  targets.forEach(function (target) {
    delete state[target.id];
  });
  saveReceiptState_(state);
  PropertiesService.getScriptProperties().setProperty(RECEIPT_ENABLED_PROPERTY, 'yes');
  refreshEntries();
}

function receiptState_() {
  const raw = PropertiesService.getScriptProperties().getProperty(RECEIPT_STATE_PROPERTY);
  if (!raw) return {};
  try {
    const state = JSON.parse(raw);
    return state && typeof state === 'object' && !Array.isArray(state) ? state : {};
  } catch (error) {
    return {};
  }
}

function saveReceiptState_(state) {
  PropertiesService.getScriptProperties().setProperty(RECEIPT_STATE_PROPERTY, JSON.stringify(state));
}

/**
 * 보낼 응모: 受付期間 안(○) · 아직 보내지 않음(earlier 면 「開始前」도) · 運営メモ에 「テスト」 · 「送らない」가 없음 · 메일 주소가 있음.
 * 같은 사람이 여러 번 보냈으면 응모마다 보내요 (응모마다의 영수증)
 */
function receiptTargets_(table, memos, state, earlier) {
  const col = columnFinder_(table.columns);
  const targets = [];
  table.rows.forEach(function (row) {
    const id = String(row[col(ID_HEADER)]);
    const status = state[id];
    if (status && !(earlier && status === RECEIPT_BEFORE)) return;
    if (String(row[col('受付期間')]) !== '○') return;
    if (skippedByMemo_(memos[id])) return;
    const email = String(row[col('メール')] || '').trim();
    if (email.indexOf('@') < 1) return;
    targets.push({ id: id, row: row });
  });
  return targets;
}

function skippedByMemo_(memo) {
  const text = String(memo || '');
  return RECEIPT_SKIP_WORDS.some(function (word) {
    return text.indexOf(word) >= 0;
  });
}

/** 受付メール를 보내고, 응모 ID 마다 「受付メール」 열에 쓸 글을 돌려줘요. 꺼져 있으면 상태만 */
function sendReceipts_(table, memos) {
  const state = receiptState_();
  const result = {};
  const enabled = PropertiesService.getScriptProperties().getProperty(RECEIPT_ENABLED_PROPERTY) === 'yes';
  if (enabled) {
    let changed = false;
    const targets = receiptTargets_(table, memos, state, false);
    for (let i = 0; i < targets.length; i += 1) {
      const target = targets[i];
      if (MailApp.getRemainingDailyQuota() < 1) {
        // 오늘 보낼 수 있는 수를 다 썼어요 → 다음 갱신(내일)에 다시
        result[target.id] = '送れませんでした（今日の上限）。あとで送ります';
        continue;
      }
      try {
        const mail = receiptMail_(table.columns, target.row);
        MailApp.sendEmail({ to: mail.to, subject: RECEIPT_SUBJECT, body: mail.body, name: RECEIPT_SENDER_NAME });
        state[target.id] = '送信済み ' + nowJst_();
        changed = true;
      } catch (error) {
        // 상태를 남기지 않아요 → 다음 갱신에 다시 보내요
        result[target.id] = '送れませんでした：' + messageOf_(error);
      }
    }
    if (changed) saveReceiptState_(state);
  }
  const col = columnFinder_(table.columns);
  table.rows.forEach(function (row) {
    const id = String(row[col(ID_HEADER)]);
    if (result[id]) return;
    if (state[id]) result[id] = state[id];
    else if (enabled && skippedByMemo_(memos[id])) result[id] = '送らない（運営メモ）';
    else result[id] = '';
  });
  return result;
}

/** 머리글의 이름 → 열 번호 */
function columnFinder_(columns) {
  return function (name) {
    return columns.indexOf(name);
  };
}

/** 受付メール의 받는 사람 · 본문 (응모자 본인의 것만 넣어요) */
function receiptMail_(columns, row) {
  const col = columnFinder_(columns);
  const text = function (name) {
    const index = col(name);
    return index < 0 ? '' : String(row[index] === null || row[index] === undefined ? '' : row[index]).trim();
  };
  const name = text('名前');
  const verdict = text('AIの判定（参考）');
  const edited = text('本人が直した欄');
  const lines = [];
  lines.push((name || '応募者') + ' さん', '');
  lines.push('SDGsコンパスの「ひとことクエスト #01」にご応募いただき、ありがとうございます。');
  lines.push('次の内容で受け付けました。', '');
  lines.push('■ 受付日時', text('応募日時（日本時間）') + '（日本時間）', '');
  lines.push('■ あなたのひとこと', text('ひとこと'), '');
  const fields = columns.filter(function (header) {
    return /^[①②③④⑤⑥]/.test(String(header));
  });
  const filled = fields.filter(function (header) {
    return text(header) !== '';
  });
  if (filled.length > 0) {
    lines.push('■ 企画書（ひとことをもとにAIが整えた下書き' + (edited ? '。' + edited + ' は、あなたが直した文です' : '') + '）');
    fields.forEach(function (header) {
      lines.push(header, text(header) || '—');
    });
    lines.push('');
  }
  if (verdict === '方法がない') {
    lines.push('※ AIの判定（参考）では、「どうやって減らすか」が見つかりませんでした。しめきりまでに、減らす方法を1つ足して、もう一度応募できます。', '');
  } else if (verdict === 'テーマ外') {
    lines.push('※ AIの判定（参考）では、テーマ（身のまわりのプラスチックごみを、1つ減らすアイデア）とちがう内容でした。しめきりまでに、もう一度応募できます。', '');
  } else if (verdict === '要確認') {
    lines.push('※ 内容は、運営チームが確かめます。', '');
  }
  lines.push('■ これから');
  lines.push('・しめきり：' + QUEST_DEADLINE);
  lines.push('・結果：' + QUEST_RESULT + '、入賞した方にこのメールアドレスでご連絡します。', '');
  lines.push('このメールアドレスは、応募の受付のお知らせ・入賞のご連絡・賞品のご案内のためだけに使います。');
  lines.push('お心当たりがない場合は、このメールに返信してお知らせください。', '');
  lines.push('SDGsコンパス（専修大学の学生チーム）');
  return { to: text('メール'), body: lines.join('\n') };
}

function entriesSheet_() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const existing = book.getSheetByName(SHEET_NAME);
  if (existing) return existing;
  // 새 스프레드시트의 빈 첫 시트는 그대로 이름만 바꿔 써요
  const sheets = book.getSheets();
  if (sheets.length === 1 && sheets[0].getLastRow() === 0) return sheets[0].setName(SHEET_NAME);
  return book.insertSheet(SHEET_NAME, 0);
}

function fetchTable_() {
  const token = String(PropertiesService.getScriptProperties().getProperty(TOKEN_PROPERTY) || '').trim();
  if (token === '') throw new Error('スクリプト プロパティに ' + TOKEN_PROPERTY + ' がありません');
  const request = { method: 'get', headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true, followRedirects: false };
  let response = fetchOrNull_(request);
  if (response === null || response.getResponseCode() >= 500) {
    // 자고 있던 서버가 깨어나는 동안 기다렸다가 한 번 더 (이번에는 실패하면 그대로 알려요)
    Utilities.sleep(WAKE_WAIT_MS);
    response = UrlFetchApp.fetch(API_URL, request);
  }
  const code = response.getResponseCode();
  if (code === 401) throw new Error('トークンがちがいます。スクリプト プロパティの ' + TOKEN_PROPERTY + ' を、Render の環境変数と同じ値にしてください');
  if (code === 429) throw new Error('トークンのまちがいが続いたので、15分ほど止まっています。あとで「いま更新する」を押してください');
  if (code !== 200) throw new Error('サーバーの答え：' + code);
  const table = JSON.parse(response.getContentText('UTF-8'));
  if (!table || typeof table.summary !== 'string' || !Array.isArray(table.columns) || !Array.isArray(table.rows) || table.columns.indexOf(ID_HEADER) < 0) {
    throw new Error('サーバーの答えの形がちがいます');
  }
  return table;
}

function fetchOrNull_(request) {
  try {
    return UrlFetchApp.fetch(API_URL, request);
  } catch (error) {
    return null;
  }
}

function writeTable_(sheet, table, memos, receipts) {
  const idIndex = table.columns.indexOf(ID_HEADER);
  // 運営メモ + 서버의 열 + 受付メール (맨 뒤)
  const width = table.columns.length + 2;
  const header = [MEMO_HEADER].concat(table.columns, [RECEIPT_HEADER]);
  const present = {};
  const rows = table.rows.map(function (row) {
    const id = String(row[idIndex]);
    present[id] = true;
    return [asText_(memos[id] || '')].concat(row.map(asText_), [asText_((receipts && receipts[id]) || '')]);
  });
  // 목록에서 사라진 응모(지운 것 등)의 메모도 버리지 않고 아래에 남겨요
  Object.keys(memos).forEach(function (id) {
    if (present[id]) return;
    const row = blank_(width);
    row[0] = asText_(memos[id]);
    row[1] = '（一覧にない応募）';
    row[idIndex + 1] = asText_(id);
    rows.push(row);
  });
  const values = [[table.summary].concat(blank_(width - 1)), header].concat(rows);

  // 머리글이 아직 없으면 처음이에요 (1행에 실패 알림만 있을 수도 있어요)
  const firstTime = sheet.getLastRow() < HEADER_ROW;
  const lastRow = sheet.getLastRow();
  const lastColumn = sheet.getLastColumn();
  ensureSize_(sheet, values.length, width);
  // 비우지 않고 한 번에 덮어써요 (도중에 실패해도 빈 시트가 남지 않게)
  sheet.getRange(1, 1, values.length, width).setValues(values);
  // 전보다 줄 · 열이 줄었으면 남은 칸을 비워요
  if (lastRow > values.length) sheet.getRange(values.length + 1, 1, lastRow - values.length, Math.max(lastColumn, width)).clearContent();
  if (lastColumn > width) sheet.getRange(1, width + 1, values.length, lastColumn - width).clearContent();
  if (firstTime) format_(sheet, header);
}

/** 지금 시트의 「運営メモ」를 응모 ID 마다 모아요 (열은 머리글의 이름으로 찾아요) */
function readMemos_(sheet) {
  const memos = {};
  const lastRow = sheet.getLastRow();
  const lastColumn = sheet.getLastColumn();
  if (lastRow <= HEADER_ROW || lastColumn === 0) return memos;
  const values = sheet.getRange(HEADER_ROW, 1, lastRow - HEADER_ROW + 1, lastColumn).getDisplayValues();
  const memoColumn = values[0].indexOf(MEMO_HEADER);
  const idColumn = values[0].indexOf(ID_HEADER);
  if (memoColumn < 0 || idColumn < 0) return memos;
  for (let i = 1; i < values.length; i += 1) {
    const id = values[i][idColumn];
    const memo = values[i][memoColumn];
    if (id !== '' && memo !== '') memos[id] = memo;
  }
  return memos;
}

/** 글자 그대로 넣어요: 앞에 ' 를 붙이면 시트는 수식 · 날짜 · 숫자로 바꾸지 않아요 (' 는 칸에 보이지 않아요) */
function asText_(value) {
  const text = value === null || value === undefined ? '' : String(value);
  return text === '' ? '' : "'" + text;
}

function blank_(count) {
  const cells = [];
  for (let i = 0; i < count; i += 1) cells.push('');
  return cells;
}

function ensureSize_(sheet, rows, columns) {
  if (sheet.getMaxRows() < rows) sheet.insertRowsAfter(sheet.getMaxRows(), rows - sheet.getMaxRows());
  if (sheet.getMaxColumns() < columns) sheet.insertColumnsAfter(sheet.getMaxColumns(), columns - sheet.getMaxColumns());
}

/** 처음 한 번만 모양을 잡아요 (그 뒤에 바꾼 열 너비 등은 그대로 둬요) */
function format_(sheet, header) {
  const width = header.length;
  const bodyRows = Math.max(1, sheet.getMaxRows() - HEADER_ROW);
  sheet.setFrozenRows(HEADER_ROW);
  sheet.getRange(1, 1, 1, width).setFontWeight('bold');
  sheet.getRange(HEADER_ROW, 1, 1, width).setFontWeight('bold').setBackground('#e6f4ea').setWrap(true).setVerticalAlignment('middle');
  sheet.getRange(HEADER_ROW + 1, 1, bodyRows, width).setVerticalAlignment('top');
  // 運営メモ: 운영팀이 쓰는 칸이라 색을 칠해요
  sheet.getRange(HEADER_ROW + 1, 1, bodyRows, 1).setBackground('#fff8e1').setWrap(true);
  sheet.setColumnWidth(1, 200);
  header.forEach(function (name, i) {
    const wide = WIDE_HEADERS.some(function (prefix) {
      return String(name).indexOf(prefix) === 0;
    });
    if (!wide) return;
    sheet.setColumnWidth(i + 1, 280);
    sheet.getRange(HEADER_ROW + 1, i + 1, bodyRows, 1).setWrap(true);
  });
}

function nowJst_() {
  return Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy/MM/dd HH:mm');
}

function messageOf_(error) {
  return error && error.message ? error.message : String(error);
}
