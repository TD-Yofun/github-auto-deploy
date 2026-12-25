# 本地调试

1. 在仓库根目录运行 `yarn start`，等 Vite 启动后记下终端输出的本地地址。调试期间保持服务运行。
2. 运行 `ego-browser skill`，按指引使用 Ego 调试。在 Ego 的 Tampermonkey 中启用开发脚本 `server:Auto-Approve Deploy Gates`。首次安装或端口变化时，在 Ego 打开 [开发脚本安装页](http://127.0.0.1:5173/__vite-plugin-monkey.install.user.js)，端口以 Vite 实际输出为准。
3. 在 Ego 打开或刷新目标 GitHub 页面，确认页面从当前 Vite 服务成功加载 `/__vite-plugin-monkey.entry.js` 和 `/src/main.ts`。避免同时运行发布版，以免重复注入脚本和样式。
4. 修改源码后刷新同一页面，验证本次改动。若未连接到开发脚本，先排查服务地址、脚本启用状态和加载错误。不要用 `yarn preview:ui`、手动注入 `build/*.user.js` 或模拟 `GM_*` 代替这一步。
