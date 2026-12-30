# 鬧鐘獎 NOW AWARDS V3.0｜團隊預覽

保留 V2 黑金金鈸主視覺、小鬧、歷屆、名人堂與互動，新增新聞中心及品牌文章。

- `index.html`：完整互動首頁，圖像內嵌。
- `press/`：2 篇公開資訊整理，非正式新聞稿原文。
- `articles/`：3 篇編輯示範草稿，待審稿。
- `data/editorial.json`：2 篇新聞整理、4 筆媒體連結、3 篇文章。
- `assets/reader.css`：共用閱讀頁樣式，沿用首頁樣式。
- `build_editorial.py`：更新 JSON 後同步首頁與獨立閱讀頁。

## GitHub Pages
使用 Settings → Pages → Deploy from a branch → main / (root) → Save。預覽期間設有 noindex 及 robots.txt；不等同存取限制。正式公開前應取得品牌素材授權、正式新聞原稿、審稿與發布確認。勿提交內部結案報告、個資或財務資料。

新增屆數可更新首頁 PUBLIC_DATA.editions，內容可更新 JSON 後執行 `python build_editorial.py`。

## V3.1 — 第二屆新聞與評選機制
- 兩波發稿（2026/11/25、2026/12/04），17 + 18 = 35 筆主辦方提供的外部媒體連結。保留原標題與網址；全文尚未提供，站內僅摘要。
- 評選機制依主辦方提供的說明圖，以黑金響應式 HTML 重構，保留 12 集、抽 3 集、17 獎項三軌評估、3×3×3 分鐘片段及專業終審。
- 新聞索引可依年度、分類及媒體名稱查詢；媒體連結按發稿分組。

## V3.2 — 榮耀名人堂封面牆
- 19 筆獎項對應 18 個節目；封面來源使用逐一核對的 Apple Podcasts 節目 ID，對照資料在 `data/podcast-covers.json`。
- GitHub Pages 建置時執行 `scripts/fetch_podcast_covers.py` 取得公開節目封面，並輸出 `assets/podcast-covers/manifest.json` 至部署產物。封面不重新生成；取得失敗時顯示明確提示。若全部失敗，停止發布以保留舊站。
- 手機雙欄、平板三欄、桌面四欄；封面及收聽連結指向對應節目。圖片權利歸原權利人，正式對外發布須確認使用授權。
