// 業種マスタ スプレッドシートへのアクセス共通ヘルパー。
// サービスアカウント JWT → アクセストークン → Google Sheets API v4。
// 鍵は環境変数 GOOGLE_SERVICE_ACCOUNT_JSON から読む(リポジトリには絶対に置かない)。
const crypto = require('crypto');

// 業種マスタ 作業用 第5層記入シート (既定値。env GYOUSYU_SPREADSHEET_ID で上書き可)
const SPREADSHEET_ID = process.env.GYOUSYU_SPREADSHEET_ID || '1jQLl-2qeFoV2fRez52cnA35q9GlPkKjA49Sz8fD06WU';

function b64url(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// ===== サービスアカウント JSON を env から1回だけパース =====
let _cachedSA = null;
let _saParseError = null;
function getSA() {
  if (_cachedSA) return _cachedSA;
  if (_saParseError) throw _saParseError;
  try {
    const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '';
    if (!raw) throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON not set');
    _cachedSA = JSON.parse(raw);
    return _cachedSA;
  } catch (e) {
    _saParseError = new Error('SA JSON parse failed');
    throw _saParseError;
  }
}

// ===== アクセストークン (JWT bearer grant、プロセス内キャッシュ) =====
let _cachedToken = null;
let _cachedExp = 0;
let _cachedScope = null;
async function getAccessToken(scope) {
  const wantScope = scope || 'https://www.googleapis.com/auth/spreadsheets';
  const now = Math.floor(Date.now() / 1000);
  if (_cachedToken && _cachedScope === wantScope && now < _cachedExp - 60) return _cachedToken;
  const sa = getSA();
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: wantScope,
    aud: 'https://oauth2.googleapis.com/token',
    iat: now, exp: now + 3600,
  }));
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(header + '.' + claim);
  const sig = b64url(signer.sign(sa.private_key));
  const jwt = header + '.' + claim + '.' + sig;
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=' + jwt,
  });
  const j = await res.json();
  if (!j.access_token) throw new Error('token error: ' + JSON.stringify(j));
  _cachedToken = j.access_token;
  _cachedExp = now + 3500;
  _cachedScope = wantScope;
  return _cachedToken;
}

// ===== Sheets API: 値取得 =====
async function sheetsGet(token, range) {
  const r = await fetch(
    'https://sheets.googleapis.com/v4/spreadsheets/' + SPREADSHEET_ID + '/values/' + encodeURIComponent(range),
    { headers: { Authorization: 'Bearer ' + token } }
  );
  const j = await r.json();
  if (j.error) throw new Error('sheets get: ' + JSON.stringify(j.error));
  return j.values || [];
}

// ===== Sheets API: 行追記 =====
async function sheetsAppend(token, range, rows) {
  const r = await fetch(
    'https://sheets.googleapis.com/v4/spreadsheets/' + SPREADSHEET_ID + '/values/' + encodeURIComponent(range) +
      ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS',
    {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ values: rows }),
    }
  );
  const j = await r.json();
  if (j.error) throw new Error('sheets append: ' + JSON.stringify(j.error));
  return j;
}

// ===== 2次元配列 → ヘッダ名キーのオブジェクト配列 =====
function rowsToObjects(values) {
  if (!values || values.length < 1) return { headers: [], items: [] };
  const headers = values[0];
  const items = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i] || [];
    const o = { _rowIndex: i + 1 };
    for (let j = 0; j < headers.length; j++) o[headers[j]] = row[j] != null ? row[j] : '';
    items.push(o);
  }
  return { headers: headers, items: items };
}

function jsonResponse(status, obj) {
  return {
    statusCode: status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify(obj),
  };
}

module.exports = { SPREADSHEET_ID, getAccessToken, sheetsGet, sheetsAppend, rowsToObjects, jsonResponse };
