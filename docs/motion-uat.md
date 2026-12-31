# 動畫原型測試紀錄（V4.1 Motion Lab）

日期：2026-12-31。環境：雲端無顯示卡瀏覽器（Chromium＋軟體算圖）。

## 執行方式
```bash
python3 scripts/fetch_podcast_covers.py            # 取得節目封面
python3 motion-lab/build_lab.py <封面資料夾>        # 產出 motion-lab/dist/index.html
```

## 自動測試：49／49 通過
| 項目 | 範圍 | 結果 |
|---|---|---|
| 金線不壓文字、按鈕與照片；無水平捲動 | 320／390／768／1024／1280／1440，A；390／1280，B | PASS |
| 往下延伸、往上收回 | A、B | PASS |
| 星環：拖曳、點擊介紹、箭頭、Esc、鍵盤、年度切換 | A、B（桌面） | PASS |
| 2026 節目依節目去重 18 檔、2025 共 8 檔 | A、B | PASS |
| 完整名單 27 項可搜尋；關閉 JavaScript 仍在 | A、B | PASS |
| 創作者模式：A 鎖住；B 標示技術示意 | — | PASS |
| 手機左右滑動轉星環、星環上仍可上下捲動、下方面板 | 390px 模擬觸控 | PASS |
| 減少動態、沒有 WebGL 時退回 A | — | PASS |
| JavaScript 錯誤 | 全部情境 | 無 |

axe-core（wcag2a／aa＋best-practice）：A、B 桌面與 A 手機，預設與面板開啟，0 違規（不等於完整無障礙稽核）。

星環區的軌道線依設計位於封面後方，「不壓文字」檢查不含星環舞台內部。

## 未測試（不得視為 PASS）
- 真實手機與電腦的流暢度、幀率、耗電：軟體算圖無法代表。
- iOS Safari、Android 實機、Firefox。
- 螢幕閱讀器實測。
- Lighthouse（原型未併入網站）。
- 低效能裝置簡化模式（邏輯已寫：≤2 核或省流量模式，未在實機驗證）。
- 錄影的流暢度受軟體算圖影響，只適合看動作順序與構圖。
