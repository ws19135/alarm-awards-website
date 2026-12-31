# 參考網站研究（V4.0）

查閱日期：2026-12-31。方法：Playwright 以 1280×800 開啟首屏截圖，並讀取導覽與標題結構。
只研究結構與互動概念，沒有使用任何網站的圖片、文案、識別或程式碼。
截圖含第三方著作內容，本儲存庫為公開，因此**未提交截圖**。

| 網站 | 看到的結構與做法 | 採用 | 不採用／限制 |
|---|---|---|---|
| [The Podcast Academy](https://www.thepodcastacademy.com/) | 首屏真實人物影像＋會員截止提示；導覽分 About／Membership／Programs；獎項只是其中一支 | 獎項之外有使命、活動、夥伴、新聞的「生態圈」架構 | 不設會員、入會、投票；不稱協會或學院 |
| [TPA Mission](https://www.thepodcastacademy.com/aboutmission) | 大型現場照片後接使命宣言 | 首頁第二段直接回答「為什麼存在」 | — |
| [TPA Events](https://www.thepodcastacademy.com/events)、[Calendar](https://www.thepodcastacademy.com/calendar) | 一場活動一列：主視覺、類型、時間、報名連結；另有月曆 | `/events/` 依年度列表與狀態欄位 | 月曆格不做：目前場次太少，會是空格子 |
| [TPA Member Benefits](https://www.thepodcastacademy.com/member-benefits)、[Mentorship](https://www.thepodcastacademy.com/mentorship)、[Talent Connect](https://www.thepodcastacademy.com/talent-connect) | 權益卡片、師徒計畫、人才媒合 | 只保留功能開關（`data/feature-flags.json`） | 沒有對應服務，不上頁面 |
| [TPA Partnership](https://www.thepodcastacademy.com/partnershipopportunities) | 先講合作價值四點，再列方案 | 合作頁順序：成果 → 合作形式 → 歷屆夥伴 → 聯繫 | 不列價格與贊助條件 |
| [TPA Press](https://www.thepodcastacademy.com/press) | 媒體聯絡＋依日期的報導清單 | 新聞中心維持依發稿分組的媒體索引 | 媒體素材包需主辦單位提供 |
| [On Air：TPA 品牌案例](https://www.onairpresents.com/projects/the-podcast-academy) | 黑白影像＋一致的圖形語彙貫穿所有接觸點 | 一套黑金語彙貫穿網頁與分享卡 | 不用其圖形與字體 |
| [The Ambies](https://www.ambies.com/) | 典禮影片首屏、評審團、歷屆得獎 | 典禮現場影像＋歷屆名單 | 不套用會員或觀眾投票制 |
| [The Game Awards](https://thegameawards.com/) | 全版影像、直播入口、分類名單 | 首屏全版主視覺、少文字 | 沒有直播素材 |
| [British Podcast Awards](https://www.britishpodcastawards.com/) | 得獎祝賀首屏、評審分組、歷屆圖庫 | 得獎節目封面直接當主要視覺 | — |
| [Webby Winners](https://winners.webbyawards.com/) | 左側分類＋大型圖庫 | 名人堂的年度／獎項／主題篩選 | 側欄分類：項目不夠多 |
| [Radio Garden](https://radio.garden/) | 一個手勢就開始探索，可收藏 | 聲音探索一次給一個、可收藏 | 不做地球儀 |
| [Blob Opera](https://artsandculture.google.com/experiment/blob-opera/AAHWrq360NcGbw) | 角色本身就是操作介面 | 敲金鈸叫醒小鬧 | 沒有核准音效，全程靜音 |
| [Spotify Wrapped](https://www.spotify.com/wrapped/) | 個人化結果＋直式分享圖 | 測驗結果 1080×1920 分享卡 | 不蒐集任何收聽資料 |
| [BMSG FES'25](https://bmsgfes.tokyo/2025/)、[Lusion](https://lusion.co/) | V4.0 時只看到載入畫面；V4.1 重做，見下節 | — | — |

`tpa-mentorship`、`tpa-press`、`ambies` 第一次回應 429，間隔後重試一次成功。

## V4.1 追加研究：Lusion 與 BMSG FES'25（2026-12-31）

方法：雲端無顯示卡的瀏覽器（軟體算圖），以滾輪、點擊、拖曳操作並截圖。**看不出真實幀率與手感**。

| 觀察項目（Lusion） | 實際看到 | 對我們的做法 |
|---|---|---|
| 起始畫面 | 大型 3D 物件畫框，點擊換配色 | 不採用 |
| 往下捲 | 太空人由近推遠、進入隧道場景，大字隨捲動移位 | 金線進度綁捲動位置 |
| 往上捲 | 場景依相反順序回放 | 同一套進度函式，天然可逆 |
| 線條 | 作品區標題後方有一條立體管線隨捲動生長 | 做成金屬線；**不讓線壓過文字**（與其不同） |
| 滑鼠／點擊／捲動 | 點擊換色、捲動推進敘事 | 滑鼠只改高光，不影響導覽 |
| 手機 | 首屏改直式裁切 | 線靠左、角色縮小 |

| 觀察項目（BMSG FES'25） | 實際看到 | 對我們的做法 |
|---|---|---|
| 進站 | 3D 立體字標＋ENTER；進站後左右滑切章節、按 DIVE 深入 | 不做進站門檻，直接可讀 |
| 人物排列 | 內側弧面的三排人像牆，排與排之間是文字跑馬帶 | 依指令做單圈星環；**弧面牆是可考慮的替代版型** |
| 景深 | 弧面透視，兩側傾斜 | 星環前大後小、後方變暗 |
| 拖曳 | 整面牆水平旋轉 | 拖曳、滑動、箭頭、鍵盤 |
| 點擊人物 | 整面牆換成同一人、左側出現 BACK | 選取項目轉到正前方＋側邊介紹面板（資訊較好讀） |
| 介紹內容展開 | 點擊後等約 10 秒仍未見文字介紹 | — |
| 手機 | 進站畫面字標放大滿版；進站後的手機操作**未觀察** | 下方介紹面板、左右滑動 |

限制：軟體算圖的無顯示卡環境，部分文字圖片未載入。建議 Owner 用自己的手機與電腦實際操作一次，指出想要的手感。

## 設計決定
1. 敘事順序：開場 → 使命 → 時光機 → 名人堂 → 探索 → 典禮 → 創作者與沙龍 → 評選 → 媒體 → 夥伴 → 下一屆 → 問答。
2. 深淺段落交替；照片與節目封面保留原色，金色只用在線條、按鈕與標題。
3. 小鬧是入口與引路人，不遮擋內容、不是必經步驟。
