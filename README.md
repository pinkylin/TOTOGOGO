# 東京旅程（LINE 三人共編）

## 部署步驟
1. 把此資料夾內容上傳到你的 GitHub 儲存庫（根目錄需有 package.json、vercel.json、api、lib、public）。
2. 到 vercel.com 匯入該儲存庫。
3. 在 Vercel → Settings → Environment Variables 新增：
   - DATABASE_URL：Prisma Postgres 的 direct 連線字串（不要貼在對話或程式碼中）
   - LINE_CHANNEL_ID：2013466032
4. Deploy 後取得網址，例如 https://xxx.vercel.app
5. LINE Developers → LIFF → 把 Endpoint URL 改成該網址，並確認 channel 為 Published、scope 勾選 profile。
6. 你第一個開啟 https://liff.line.me/2013466032-ldIrHjm0 會成為管理員，其他人開啟後在頁面底部「成員管理」按核准。
