// GET /.netlify/functions/gyousyu-master?range=A1:K&objects=1
// 業種マスタ スプレッドシートを ryu-67 サービスアカウントで読み出して JSON で返すサンプル関数。
// objects=1 を付けると1行目をヘッダとしたオブジェクト配列で返す。
const { getAccessToken, sheetsGet, rowsToObjects, jsonResponse } = require('./_sheets');

exports.handler = async function (event) {
  if (event.httpMethod !== 'GET') {
    return jsonResponse(405, { success: false, error: 'method not allowed' });
  }
  try {
    const q = event.queryStringParameters || {};
    const range = q.range || 'A1:K';
    const token = await getAccessToken('https://www.googleapis.com/auth/spreadsheets.readonly');
    const values = await sheetsGet(token, range);
    if (q.objects === '1') {
      const { headers, items } = rowsToObjects(values);
      return jsonResponse(200, { success: true, range: range, headers: headers, count: items.length, items: items });
    }
    return jsonResponse(200, { success: true, range: range, rowCount: values.length, values: values });
  } catch (e) {
    return jsonResponse(500, { success: false, error: String((e && e.message) || e) });
  }
};
