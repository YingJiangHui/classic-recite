# corpus-recite

本地优先的条文背诵 Web 应用。

## 技术栈

- TypeScript
- Next.js (App Router)
- pnpm
- Tailwind CSS + shadcn 风格组件

## 开发

```bash
pnpm install
pnpm dev
```

打开本地地址后：

1. 进入「语料」启用内置伤寒 / 素问
2. 回到「背诵」开始练习

## 部署（Cloudflare）

应用为静态导出（`out/`），用 Workers **静态资源**托管，不跑 Next SSR：

```bash
pnpm deploy
```

或在 Cloudflare 构建配置中：

- Build command: `pnpm build`
- Deploy / assets directory: `out`
- 使用仓库内 `wrangler.toml`（`name = "classic-recite"`）

## 数据

页面只调用 `src/data/api.ts`。首版实现为 IndexedDB。

## 迭代文档

见 [docs/iterations](./docs/iterations)。
