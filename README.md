# zengyousyu-japan — 業種マスタ アクセス基盤

業種マスタ（日本標準産業分類・第5層記入シート）の Google スプレッドシートを、
サービスアカウント `ryu-67@gen-lang-client-0401852390.iam.gserviceaccount.com` 経由で
読み書きするための Netlify Functions 基盤。

## 構成

```
netlify/functions/_sheets.js        # SA JWT→トークン→Sheets API 共通ヘルパー
netlify/functions/gyousyu-master.js # 業種マスタ読み出しサンプル関数
netlify.toml                        # Netlify Functions 設定
.gitignore                          # 秘密鍵/.env を除外
```

## 対象スプレッドシート

| 項目 | 値 |
|---|---|
| タイトル | 業種マスタ 作業用 第5層記入シート |
| Spreadsheet ID | `1jQLl-2qeFoV2fRez52cnA35q9GlPkKjA49Sz8fD06WU` |
| URL | https://docs.google.com/spreadsheets/d/1jQLl-2qeFoV2fRez52cnA35q9GlPkKjA49Sz8fD06WU/edit |

ID を変えたい場合は環境変数 `GYOUSYU_SPREADSHEET_ID` で上書き可能。

## セットアップ

### 1. サービスアカウント鍵を Netlify 環境変数に設定

**鍵 JSON はリポジトリにコミットしないこと**（`.gitignore` 済み）。
Netlify の Site settings → Environment variables に以下を登録する:

| キー | 値 |
|---|---|
| `GOOGLE_SERVICE_ACCOUNT_JSON` | `ryu-67` サービスアカウントの JSON 全文（1行でも可） |
| `GYOUSYU_SPREADSHEET_ID` | （任意）対象スプレッドシート ID の上書き |

コードは `JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON)` で読み、
`client_email` / `private_key` から JWT を生成して Sheets API を呼ぶ。

### 2. スプレッドシートをサービスアカウントに共有

サービスアカウントはスプレッドシートの所有者ではないため、明示的な共有が必要:

1. 業種マスタのスプレッドシートを開く
2. 右上「共有」→ 次のアドレスを追加:
   `ryu-67@gen-lang-client-0401852390.iam.gserviceaccount.com`
3. 読み取りのみなら「閲覧者」、書き込みも行うなら「編集者」を付与

### 3. デプロイ

GitHub 連携していれば push で自動デプロイ。手動なら:

```bash
netlify deploy --prod --dir=.
```

## 動作確認

```bash
# 先頭から K 列までを2次元配列で取得
curl 'https://<your-site>.netlify.app/.netlify/functions/gyousyu-master?range=A1:K'

# 1行目をヘッダとしたオブジェクト配列で取得
curl 'https://<your-site>.netlify.app/.netlify/functions/gyousyu-master?range=A1:K&objects=1'
```

`{"success":true,...}` が返れば SA + スプレッドシート共有が正しく設定できている。
`{"success":false,"error":"...not set"}` → 環境変数未設定。
Sheets API の 403 → スプレッドシートの共有（手順2）漏れ。
