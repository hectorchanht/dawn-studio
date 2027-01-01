# Dawn Studio

**[繁體中文](README.md) | [English](README.en.md)**

[dawnstudio.app](https://dawnstudio.app) 的作品集網站 — Dawn Studio，獨立軟件工作室。

單一、自足的靜態網站：`index.html` 加上圖示、PWA 及 SEO 檔案。沒有 build 步驟。

## 結構

- `index.html` — 整個網站（EN / 繁中）
- `privacy.html`、`404.html`
- `sw.js`、`site.webmanifest`、`robots.txt`、`sitemap.xml` — PWA + SEO
- `logo.png`、favicon、`icon-maskable-*`、`android-chrome-*` — 品牌圖示
- `project-logos/` — shelf 上各 app 的 logo

## 產品 registry（the shelf）

`products.json` 是 Dawn 所有產品的唯一 canon（於 `/products.json` 提供）。網站上每份產品清單 — 首頁 fleet、`apps`、`open`、`games`、`jadefall`、`llms.txt` — 都是由 `shelf.py` 從它生成的 `@shelf` 區塊；切勿手改這些區塊。

- `python3 shelf.py set <slug> status=live` — 更改產品；registry 與所有頁面一次過更新，隨後執行 gate
- `python3 shelf.py add domain=x.dawnstudio.app name=X shelf=open status=building ...` — 新增產品
- `python3 shelf.py check` + `python3 test_shelf.py` — 離線 gate，在 CI 執行（`dawn-gate` / `shelf registry` job）
- `python3 shelf.py probe` — 以產品自己的線上頁面核實每個狀態；在 CI 每 6 小時執行一次（`shelf-probe`），shelf 一旦與事實不符即轉紅
- 若產品自己的頁面已寫明 release 上線，而 registry 仍為 `building`，probe 即轉紅：設 `status=live`；若他人仍未能使用，則填 `statusWhy="<原因>"`

狀態：`live` 已推出並可使用 · `trial` 可試玩的預覽 · `building` 公開主頁已上線，首個版本未推出 · `gelled` 已納入 canon 的構思，不放上 shelf。

## Blog - OpenBlog v0

`/blog` 的 blog 由 `openblog.py` 運行，即 `@dawn-studio/blog`（[OpenBlog](https://openblog.dawnstudio.app)）的第一版：

- `blog/posts.json` 擁有每篇已發佈文章的索引條目（EN / 粵語 / 普通話（繁）/ 普通話（簡）的標題 + 摘要、日期）及其 sitemap 條目。`blog.html`、`sitemap.xml` 與 `llms.txt` 只在 `@openblog` 標記之間載有這些內容 — 切勿手改這些區塊。
- 編輯：`python3 openblog.py new <slug>` — 在 `blog/drafts/` 建立草稿（已被 git 忽略，因此絕不會 deploy）。
- 審閱：`python3 openblog.py review <slug>` — 文章 gate；記錄已審閱檔案的 MD5。
- 發佈：`python3 openblog.py publish <slug> --approved-by <name>` — 只接受已審閱而未再改動的草稿；然後 commit + push。
- Gate：`python3 openblog.py check`（離線，在 CI 執行）、`python3 -m unittest test_openblog`（seam test，在 CI 執行）、`python3 openblog.py verify`（線上，deploy 後執行）。

## MCP server

`workers/mcp/` 是位於 `https://mcp.dawnstudio.app/` 的公開唯讀 MCP server（streamable-http，無需 auth）：`list_products`、`get_pricing`、`get_changelog`。每次呼叫都會從線上網站讀取 `products.json`、`pricing.json` 及 `changelog.md`，因此改動這些檔案毋須 deploy Worker。`.well-known/mcp.json` 描述此 server；`ard.json` / `ai-catalog.json` 將其列出。

- `node --test workers/mcp/worker.test.mjs` — seam test，在 CI 執行；manifest 必須與 server 的 tool 一致
- Push 到 `main` 即 deploy（`.github/workflows/mcp.yml`）：seam test、真實 workerd smoke、deploy、線上 gate
- `node workers/mcp/check-live.mjs` — 線上 gate；亦每 6 小時執行一次

## Deploy

每次 push 到 `main`，Cloudflare Pages 都會從本 repo build 並 deploy 此網站。

Pages 會上傳整個 repo，因此發佈採用 default-deny：`_routes.json` 內的 `exclude` 即已發佈路徑的清單，其餘一切（Worker、workflow、script、測試）由 `functions/_middleware.js` 回應 404。新的網站檔案若不在所列資料夾之內，須在該處加一行。

- `node test_publish_allowlist.mjs` — gate，在 CI 執行：沒有發佈 repo-only 檔案、沒有未列出的檔案、原始碼中沒有支出資料行
- `node check-private-live.mjs` — 線上 gate，每次 push 到 `main` 後執行

管理用 Worker（`workers/dawn-admin/`）在其資料夾有改動時由自己的 workflow deploy：seam test、deploy、線上檢查；線上檢查見紅即 rollback 至之前的版本。其資料只存在於 D1。

`.github/workflows/site-probe.yml` 每小時檢查線上網站：

- `node check-private-live.mjs` — 每頁有回應，只屬 repo 的檔案為 404
- `node workers/dawn-admin/check-live.mjs` — 管理後台在線，且不對外人開放；`--schema` 並證明其 analytics query 在 OpenMusic 的資料庫上仍可編譯

## 授權條款

本軟件以 PolyForm Noncommercial License 1.0.0 授權 — 見 [LICENSE](LICENSE)。

將本軟件作商業或業務用途，須事先取得 Dawn Studio 的書面確認。
