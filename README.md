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

1. 进入「语料」→「载入 2 条示例并启用」
2. 回到「今日」开始背诵

## 数据

页面只调用 `src/data/api.ts`。首版实现为 IndexedDB。日后可换成 HTTP + Route Handler。

## 迭代文档

见 [docs/iterations](./docs/iterations)。
