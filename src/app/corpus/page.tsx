"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import * as api from "@/data/api";
import {
  clampDailyCount,
  resolvePracticeConfig,
} from "@/domain/practiceConfig";
import {
  resolveDailyNewCountForCorpus,
  resolveDivisionModeForCorpus,
} from "@/domain/schedule";
import {
  CLASSIC_IDS,
  CLASSIC_LABEL,
  classicIdFromCorpusId,
} from "@/theme/classics";
import { useTheme } from "@/theme/ThemeProvider";
import type { Corpus, Settings } from "@/types/corpus";

export default function CorpusPage() {
  const { classicId, setClassicId } = useTheme();
  const [corpora, setCorpora] = useState<Corpus[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);

  const reload = async () => {
    const [list, s] = await Promise.all([api.listCorpora(), api.getSettings()]);
    setCorpora(list);
    setSettings(s);
  };

  useEffect(() => {
    void (async () => {
      try {
        await reload();
      } catch (error) {
        toast.error("读取语料失败");
        throw error;
      }
    })();
  }, []);

  const activate = async (corpus: Corpus) => {
    if (!settings) return;
    const practice = resolvePracticeConfig(corpus);
    const dailyNewCount = clampDailyCount(
      resolveDailyNewCountForCorpus(
        settings,
        corpus.id,
        practice.dailyCountDefault,
      ),
      practice,
    );
    const divisionMode = resolveDivisionModeForCorpus(settings, corpus.id);
    const next: Settings = {
      ...settings,
      activeCorpusId: corpus.id,
      dailyNewCount,
      dailyNewCountByCorpus: {
        ...(settings.dailyNewCountByCorpus ?? {}),
        [corpus.id]: dailyNewCount,
      },
      divisionMode,
      divisionModeByCorpus: {
        ...(settings.divisionModeByCorpus ?? {}),
        [corpus.id]: divisionMode,
      },
    };
    await api.saveSettings(next);
    setSettings(next);
    setClassicId(classicIdFromCorpusId(corpus.id));
    toast.success(`已启用：${corpus.title}`);
  };

  if (!settings) {
    return <p className="pt-8 text-center text-muted-foreground">加载中…</p>;
  }

  return (
    <div className="space-y-4 pt-2">
      <h1 className="text-2xl font-bold">语料</h1>

      <Card>
        <CardTitle>内置说明</CardTitle>
        <CardDescription className="mt-1">
          语料随应用内置，学习进度按语料分别保存在本机。伤寒按条文；素问按整篇。主题色：
          {CLASSIC_LABEL[classicId]}。
        </CardDescription>
      </Card>

      <Card>
        <CardTitle>经典色板</CardTitle>
        <CardDescription className="mt-1">
          启用对应语料后自动切换主色。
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
        const practice = resolvePracticeConfig(corpus);
        return (
          <Card key={corpus.id}>
            <CardTitle>{corpus.title}</CardTitle>
            <CardDescription className="mt-1">
              {corpus.id} · {corpus.items.length} {practice.unitLabel} ·
              每日默认 {practice.dailyCountDefault} · 主题{" "}
              {CLASSIC_LABEL[mapped]}
              {active ? " · 当前启用" : ""}
            </CardDescription>
            <Button
              className="mt-3"
              size="wide"
              variant={active ? "default" : "secondary"}
              disabled={active}
              onClick={() => void activate(corpus)}
            >
              {active ? "已启用" : "启用"}
            </Button>
          </Card>
        );
      })}
    </div>
  );
}
