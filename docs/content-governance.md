# 內容治理與維護

| 要改什麼 | 檔案 |
|---|---|
| 新增一屆 | `data/editions/<年>.json`，時光機、導覽、頁尾自動出現 |
| 新節目 | `data/shows.json`，**同時**在 `data/discovery.json` 加主題與推薦原因（少了建置會失敗） |
| 新得獎者 | 同步在 `data/creators.json` 加對應（少了建置會失敗） |
| 沙龍／活動 | `data/events.json`；`status`：completed／upcoming／open／closed；影片填 `video_url`（版面尚未顯示，有素材時補） |
| 測驗 | `data/quiz.json` |
| 功能開關 | `data/feature-flags.json`（目前有作用：discover、quiz、creators、events、partners） |
| 新照片 | 放 `assets/img/`，跑 `python3 scripts/optimize_assets.py` 後一起提交 |

## 上架前確認
- 人名、獎項、數字、日期要有公開或主辦方來源。
- 照片確認授權；內部結案報告、財務、個資、合約、金鑰**不得**進本儲存庫（公開）。
- 創作者介紹、照片、外部連結需本人同意；`publication_status`、`rights_status` 先記錄再公開。
- 推薦原因只寫節目自述裡有的事。
