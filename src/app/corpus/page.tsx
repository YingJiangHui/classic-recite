"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import * as api from "@/data/api";
import {
  CLASSIC_IDS,
  CLASSIC_LABEL,
  classicIdFromCorpusId,
} from "@/theme/classics";
import { useTheme } from "@/theme/ThemeProvider";
import type { Corpus, Settings } from "@/types/corpus";

export default function CorpusPage() {
  const { classicId } = useTheme();
  const [corpora, setCorpora] = useState<Corpus[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const [list, s] = await Promise.all([
          api.listCorpora(),
          api.getSettings(),
        ]);
        setCorpora(list);
        setSettings(s);
      } catch (error) {
        toast.error("读取语料失败");
        throw error;
      }
    })();
  }, []);

  if (!settings) {
    return <p className="pt-8 text-center text-muted-foreground">加载中…</p>;
  }

  return (
    <div className="space-y-4 pt-2">
      <h1 className="text-2xl font-bold">语料</h1>

      <Card>
        <CardTitle>内置说明</CardTitle>
        <CardDescription className="mt-1">
          语料随应用内置，学习进度保存在本机。主题色按经典：当前为
          {CLASSIC_LABEL[classicId]}。
        </CardDescription>
      </Card>

      <Card>
        <CardTitle>经典色板</CardTitle>
        <CardDescription className="mt-1">
          启用对应语料后自动切换主色。本草土赭与金匮秋金已区分。
        </CardDescription>
        <ul className="mt-3 space-y-2">
          {CLASSIC_IDS.map((id) => (
            <li key={id} className="flex items-center gap-3 text-sm">
              <span
                className="inline-block h-5 w-5 shrink-0 rounded-full border-2 border-border"
                style={{
                  background:
                    id === "neijing"
                      ? "#187653"
                      : id === "shanghan"
                        ? "#c9372c"
                        : id === "jingui"
                          ? "#c48a00"
                          : id === "nanjing"
                            ? "#6d28d9"
                            : "#A67C52",
                }}
              />
              <span className="font-bold">{CLASSIC_LABEL[id]}</span>
              <span className="text-muted-foreground">{id}</span>
              {id === classicId ? (
                <span className="text-primary">· 当前</span>
              ) : null}
            </li>
          ))}
        </ul>
      </Card>

      {corpora.map((corpus) => {
        const active = settings.activeCorpusId === corpus.id;
        const mapped = classicIdFromCorpusId(corpus.id);
        return (
          <Card key={corpus.id}>
            <CardTitle>{corpus.title}</CardTitle>
            <CardDescription className="mt-1">
              {corpus.id} · {corpus.items.length} 条 · 主题{" "}
              {CLASSIC_LABEL[mapped]}
              {active ? " · 当前启用" : ""}
            </CardDescription>
          </Card>
        );
      })}
    </div>
  );
}
