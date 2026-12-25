# 本地调试

Ego 中本项目只运行本地开发脚本 `server:Auto-Approve Deploy Gates`。不要安装或启用 GitHub Release 或 `build/` 中的脚本，发布后也保持开发版。

开发入口的 `@version` 固定为 `1.0.31`，仅用于兼容已安装的 Tampermonkey 入口。不要随发布升级，也不要删除或降级。运行 `yarn start` 后直接加载本地源码，设置页只显示 `Local development`，不显示版本号或检查更新。正式版使用 `package.json` 中的版本号。

1. 在仓库根目录运行 `yarn start`，等 Vite 启动后记下终端输出的本地地址。调试期间保持服务运行。
2. 运行 `ego-browser skill`，按指引使用 Ego 调试。首次安装、端口或开发脚本头变化时，在 Ego 打开 [开发脚本安装页](http://127.0.0.1:5173/__vite-plugin-monkey.install.user.js)，端口以 Vite 实际输出为准。
3. 在 Ego 打开或刷新目标 GitHub 页面，确认页面从当前 Vite 服务成功加载 `/__vite-plugin-monkey.entry.js` 和 `/src/main.ts`，且设置入口正常显示。若出现 `not found monkeyWindow` 或 `GM_getValue is not defined`，检查并更新同名本地开发入口。
4. 修改源码后刷新同一页面，验证本次改动。若未连接到开发脚本，先排查服务地址、脚本启用状态和加载错误。不要用 `yarn preview:ui`、手动注入 `build/*.user.js` 或模拟 `GM_*` 代替这一步。
