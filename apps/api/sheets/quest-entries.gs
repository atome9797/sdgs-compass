/**
 * @OnlyCurrentDoc
 */
// SDGsコンパス｜「ひとことクエスト #01」 응모 목록을 이 구글 스프레드시트로 가져와요 (1시간마다 · 메뉴에서 바로).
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
/** 넓게 · 줄바꿈해서 보여 줄 열 (머리글이 이것으로 시작하면) */
const WIDE_HEADERS = ['ひとこと', '①', '②', '③', '④', '⑤', '⑥', '判定の理由', 'AIからの質問', '直す前のAIの案'];
/** 서버가 자고 있었을 때(무료 서버) 다시 해 보기 전에 기다리는 시간 */
const WAKE_WAIT_MS = 30 * 1000;

/** 스프레드시트를 열면 메뉴를 붙여요 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('SDGsコンパス')
    .addItem('いま更新する', 'refreshEntries')
    .addItem('1時間ごとの自動更新をはじめる', 'setupHourlyTrigger')
    .addItem('自動更新を止める', 'stopHourlyTrigger')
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
    writeTable_(sheet, table);
  } finally {
    lock.releaseLock();
  }
}

/** 1시간마다 refreshEntries 를 돌려요 (전에 만든 것은 지우고 하나만). 바로 한 번 갱신해요 */
function setupHourlyTrigger() {
  stopHourlyTrigger();
  ScriptApp.newTrigger('refreshEntries').timeBased().everyHours(1).create();
  refreshEntries();
}

function stopHourlyTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === 'refreshEntries') ScriptApp.deleteTrigger(trigger);
  });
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

function writeTable_(sheet, table) {
  const memos = readMemos_(sheet);
  const idIndex = table.columns.indexOf(ID_HEADER);
  const width = table.columns.length + 1;
  const header = [MEMO_HEADER].concat(table.columns);
  const present = {};
  const rows = table.rows.map(function (row) {
    const id = String(row[idIndex]);
    present[id] = true;
    return [asText_(memos[id] || '')].concat(row.map(asText_));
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
