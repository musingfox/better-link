---
id: fix-service-table-single-source
status: accepted
scope:
  - "src/**"
verify: check:bun test ./test/fix-service-table-single-source.test.ts
related: []
source: better-link-design-spec
adr: null
---
其他平台要轉到哪個修正服務，只由一張對照表決定。

2026-09-27 確認可用的對照是：X 和 Twitter 轉 `fixupx.com`，TikTok 轉 `tnktok.com`，Bluesky 轉 `bskx.app`，Reddit 轉 `vxreddit.com`，Pixiv 轉 `phixiv.net`。Threads 原本轉 `fixthreads.seria.moe`，2026-11-30 實測它對一則純文字貼文回 150×150 的發文者頭像，Threads 原站對 Discord、Twitter、Slack、Telegram 爬蟲則回含內文的 1200×800 卡片，所以移出表外，爬蟲直接 302 到原網址。2026-12-14 起 Threads 貼文改由 Worker 自己產生預覽頁，原因見 `signed-cdn-urls-never-outlive-signature`。對照表是 `src/fix-services.ts`。平台辨識和 302 目的地都查這張表，其他程式碼不寫死任何修正服務的網域。

表裡的網域隨時可以改，這條只要求它存在一處。Instagram 和 Facebook 不在表中，由 Worker 自己抓資料；Threads 也不在表中，貼文由 Worker 自己抓原站的卡片。

違反時不會被察覺：修正服務常關站或換網域。網域若散在兩處，改表之後另一處仍指向失效的服務，兩條路徑都還能執行，只是其中一條的預覽默默消失。

