# 鬧鐘獎 NOW AWARDS 網站

## 更新方式
推到 `main` 後，GitHub Actions 會執行 `build.py` 產生全站並發布。`index.html` 不再手動編輯，也不放進版本庫。

本機預覽：`python3 build.py`，結果在 `_site/`。

| 要改什麼 | 改哪裡 |
|---|---|
| 新增一屆 | `data/editions/<年份>.json`（照 2026 的格式） |
| 屆次故事與合影 | 該屆資料檔的 `intro`、`photo`（圖放 `assets/img/`，照 2025 的格式） |
| 新的得獎節目 | `data/shows.json`（`slug` 就是網址，公開後不要改；`cover` 可指定得獎當時的封面） |
| 合作夥伴與 logo | 該屆 `data/editions/<年>.json` 的 `sponsors`、`co_organizers`，圖放 `assets/img/partners/` |
| 入圍展廳（節目、主持人、入圍獎項） | `data/nominees/<年>.json`，封面放 `assets/img/nominees/<年>/<slug>.webp`；該屆資料檔用 `nominees` 指過去。得獎標記讀該屆 `awards` |
| 新聞、文章 | `data/editorial.json` |
| 某一屆的評選機制 | `content/<年份>/method.html` |
| 網域、搜尋收錄、常見問題 | `data/site.json` |
| 版面 | `build.py`、`v4.py`、`assets/site.css`、`assets/v4.css`、`assets/site.js`、`assets/v4.js` |
| 聲音探索、測驗、創作者、沙龍 | `data/discovery.json`、`quiz.json`、`creators.json`、`events.json`（詳見 `docs/content-governance.md`） |

正式公開前：取得品牌素材授權與新聞原稿、完成審稿，再把 `data/site.json` 的 `noindex` 改成 `false`。換網域時改同一個檔的 `base_url`。勿提交內部結案報告、個資或財務資料。

## V3.1 — 第二屆新聞與評選機制
- 兩波發稿（2026/11/25、2026/12/04），17 + 18 = 35 筆主辦方提供的外部媒體連結。保留原標題與網址；全文尚未提供，站內僅摘要。
- 評選機制依主辦方提供的說明圖，以黑金響應式 HTML 重構，保留 12 集、抽 3 集、17 獎項三軌評估、3×3×3 分鐘片段及專業終審。
- 新聞索引可依年度、分類及媒體名稱查詢；媒體連結按發稿分組。

## V3.2 — 榮耀名人堂封面牆
- 19 筆獎項對應 18 個節目；封面來源使用逐一核對的 Apple Podcasts 節目 ID，對照資料在 `data/shows.json`。
- GitHub Pages 建置時執行 `scripts/fetch_podcast_covers.py` 取得公開節目封面，並輸出 `assets/podcast-covers/manifest.json` 至部署產物。封面不重新生成；取得失敗時顯示明確提示。若全部失敗，停止發布以保留舊站。
- 手機雙欄、平板三欄、桌面四欄；封面及收聽連結指向對應節目。圖片權利歸原權利人，正式對外發布須確認使用授權。

## V4.0 — 品牌體驗版
架構、互動規格、素材缺口與驗收結果見 `docs/`。改完先跑 `python3 build.py && python3 tests/check_site.py`。

## V4.1 — 一件主角，帶著走完故事
- 首頁開場是 3D 故事（`assets/story.js`＋自帶的 `assets/vendor/three.js`）：小鬧敲鈸 → 第二屆入圍封面浮現 → 封面淡出、主標登場。沒有顯示卡、省流量或減少動態的裝置會退回平面開場。
- 首頁 9 段（評選機制維持完整的獨立段落）；金線只在段落轉場出現，小鬧只在 Banner、聲音探索、頁尾邀請出現。
- 年度頁順序：得獎名單 → 入圍展廳 → 典禮與沙龍 → 評選 → 新聞 → 夥伴，頁內導覽會亮起目前段落。
- 典禮亮點：在年度資料加 `moments_photos`（`image`、`alt`、`width`、`height`、`caption`）才會出現。
- 標題字型只含本站用到的字。內容用了新字時跑 `python3 build.py && python3 scripts/fonts.py`（需要 `pip install fonttools brotli`），`tests/check_site.py` 會提醒缺字。
- 素材腳本：`scripts/story_assets.py`（開場封面與表情）、`motion-lab/story/render-nao.js`（小鬧姿勢圖）、`motion-lab/story/three-entry.js`（three.js 精簡打包入口）。
- 測試：`python3 tests/check_site.py`；開本機伺服器後 `node tests/e2e.js`、`node tests/gravity.js`、`node tests/story.js`。
