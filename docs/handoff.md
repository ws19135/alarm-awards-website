# 交接：部署、回復、待確認

## 檔案
- `build.py`（版型與內頁）、`v4.py`（首頁與新模組）
- `assets/site.css`＋`assets/v4.css`；`assets/site.js`＋`assets/v4.js`
- `data/discovery|quiz|creators|events|feature-flags.json`
- `tests/check_site.py`、`tests/e2e.js`、`scripts/optimize_assets.py`

## 驗證
```bash
python3 build.py && python3 tests/check_site.py
```
```bash
(cd _site && python3 -m http.server 8765) &
node tests/e2e.js
```

## 部署
分支 `feature/v4-brand-experience` → Pull Request → **Owner 核准後**合併 `main`，GitHub Actions 自動部署。
不使用 Vercel，不改部署平台。分支推送本身不會覆蓋正式站。

## 回復
合併後要回到舊版：在該 PR 按 Revert，合併還原 PR。不需要也不要 force push。

## Changelog（V4.0）
- 首頁重做為 12 段敘事；導覽與頁尾改版。
- 新增聲音探索、聆聽人格、創作者、知識沙龍、品牌合作。
- 名人堂加獎項／主題篩選與收藏；節目頁加推薦與相關節目。
- 年度頁加回顧路線、照片放大。
- 圖片加 WebP；加麵包屑與結構化資料；移除標題上方小標。

## Owner 待確認
1. 首頁使命文字與「給聽眾／創作者／品牌」三句。
2. 推薦主題與原因、測驗 7 題與 6 型文字。
3. 合作頁六種「企劃提案」可否公開。
4. 評審長照片、夥伴 logo、節目封面的使用授權。
5. 第一屆日期、第二屆典禮照片與影片。
