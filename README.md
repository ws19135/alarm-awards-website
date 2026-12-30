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
