"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import * as api from "@/data/api";
import {
  applyScope,
  groupByChapter,
  pickFromPool,
  resolveLimitCount,
  SCOPE_LIMIT_OPTIONS,
  type ScopeLimitOption,
} from "@/domain/scope";
import { setActiveRecite } from "@/lib/sessionDraft";
import type { Corpus, PracticeScope } from "@/types/corpus";

export default function ChapterPracticePage() {
  const router = useRouter();
  const [corpus, setCorpus] = useState<Corpus | null>(null);
  const [selectedChapter, setSelectedChapter] = useState<string | null>(null);
  const [limit, setLimit] = useState<ScopeLimitOption>("all");
  const [shuffled, setShuffled] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      try {
        const settings = await api.getSettings();
        if (!settings.activeCorpusId) {
          setLoading(false);
          return;
        }
        const c = await api.getCorpus(settings.activeCorpusId);
        setCorpus(c ?? null);
        const groups = c ? groupByChapter(c.items) : [];
        if (groups.length > 0) setSelectedChapter(groups[0].chapter);
      } catch (error) {
        toast.error("读取语料失败");
        throw error;
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const groups = useMemo(
    () => (corpus ? groupByChapter(corpus.items) : []),
    [corpus],
  );

  const scope = useMemo<PracticeScope | null>(
    () =>
      selectedChapter ? { type: "chapter", chapter: selectedChapter } : null,
    [selectedChapter],
  );

  const pool = useMemo(() => {
    if (!corpus || !scope) return [];
    return applyScope(corpus, scope);
  }, [corpus, scope]);

  const lessonCount = resolveLimitCount(pool.length, limit);

  const startLesson = () => {
    if (!corpus || !scope || pool.length === 0) {
      toast.message("请先选择一篇");
      return;
    }
    const items = pickFromPool({
      pool,
      limit,
      shuffle: shuffled,
    });
    if (items.length === 0) {
      toast.message("该篇没有条文");
      return;
    }
    setActiveRecite({
      corpusId: corpus.id,
      kind: "scope",
      mode: "write",
      items,
      scope,
      poolItemIds: pool.map((item) => item.id),
      shuffled,
    });
    router.push("/review");
  };

  if (loading) {
    return <p className="pt-8 text-center text-muted-foreground">加载中…</p>;
  }

  if (!corpus) {
    return (
      <div className="space-y-4 pt-6">
        <h1 className="text-2xl font-bold">篇章练习</h1>
        <Card>
          <CardTitle>语料不可用</CardTitle>
          <CardDescription className="mt-2">请返回背诵页刷新。</CardDescription>
          <Button className="mt-4" size="wide" onClick={() => router.push("/")}>
            返回
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-28 pt-2">
      <div>
        <p className="text-sm text-muted-foreground">
          练习范围 · {corpus.title}
        </p>
        <h1 className="text-2xl font-bold">篇章练习</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          按篇开练 · 不占今日进度
          {corpus.id === "suwen" ? "（素问每条即整篇原文）" : ""}
        </p>
      </div>

      <Card>
        <CardTitle>选择篇章</CardTitle>
        <CardDescription className="mt-1">
          过滤出一组原文，走先读再背。共 {groups.length} 篇。
        </CardDescription>
        <div className="mt-3 max-h-[40vh] space-y-2 overflow-y-auto">
          {groups.map((group) => {
            const active = selectedChapter === group.chapter;
            return (
              <button
                key={group.chapter}
                type="button"
                onClick={() => setSelectedChapter(group.chapter)}
                className={`flex w-full items-center justify-between rounded-2xl border-2 px-3 py-3 text-left text-sm font-bold ${
                  active
                    ? "border-primary bg-soft-primary text-primary"
                    : "border-border bg-card text-foreground"
                }`}
              >
                <span className="pr-2">{group.chapter}</span>
                <span className="shrink-0 text-muted-foreground">
                  {group.items.length} 条
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      <Card>
        <CardTitle>本课条数</CardTitle>
        <CardDescription className="mt-1">
          从本篇 {pool.length} 条中截取；不足则取全篇。
        </CardDescription>
        <div className="mt-3 flex flex-wrap gap-2">
          {SCOPE_LIMIT_OPTIONS.map((option) => (
            <Button
              key={String(option)}
              variant={limit === option ? "default" : "secondary"}
              onClick={() => setLimit(option)}
            >
              {option === "all" ? "全篇" : option}
            </Button>
          ))}
        </div>
      </Card>

      <Card>
        <CardTitle>顺序</CardTitle>
        <CardDescription className="mt-1">
          默认篇内原序；乱序适合已熟悉后防「背位置」。
        </CardDescription>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            variant={!shuffled ? "default" : "secondary"}
            onClick={() => setShuffled(false)}
          >
            篇内原序
          </Button>
          <Button
            variant={shuffled ? "default" : "secondary"}
            onClick={() => setShuffled(true)}
          >
            范围内乱序
          </Button>
        </div>
      </Card>

      <div className="fixed bottom-0 left-1/2 z-40 w-full max-w-md -translate-x-1/2 border-t border-border bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <Button
          size="wide"
          disabled={!scope || pool.length === 0}
          onClick={startLesson}
        >
          先读再背（{lessonCount} 条）
        </Button>
      </div>
    </div>
  );
}
