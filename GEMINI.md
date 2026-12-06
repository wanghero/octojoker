# 章鱼牌 OCTOJOKER 项目约定

- 项目类型：深海像素风扑克肉鸽（Balatro-like）纯前端 Web 游戏，基于 TypeScript + Vite + Canvas 2D + Web Audio API。
- 版本与更新记录：
  - 当前版本号同步维护在 `package.json` 与 `src/changelog.ts`。
  - 每次修改代码升级版本号时，在 `src/changelog.ts` 最前面新增一条用户可读的更新记录。
  - 更新记录页面可通过界面版本徽章或 `#/changelog` 路由访问。
- 发布方式：静态构建产物推送至 `gh-pages` 分支，由 GitHub Pages 托管发布至 `https://wanghero.github.io/octojoker/`。
- 端口约束：纯静态前端项目，不占用固定后端服务端口（见 `~/.claude/ports.md`）。
