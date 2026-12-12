"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { ClauseText } from "@/components/ClauseText";
import { CompareLegend, ComparePassage } from "@/components/ComparePassage";
import * as api from "@/data/api";
import { applyScope, scopeLabel } from "@/domain/scope";
import { setActiveRecite } from "@/lib/sessionDraft";
import { formatDuration } from "@/lib/utils";
import type { ReciteSession } from "@/types/corpus";

function ResultBody() {
  const router = useRouter();
  const params = useSearchParams();
  const [session, setSession] = useState<ReciteSession | null>(null);
  const [restarting, setRestarting] = useState(false);

  useEffect(() => {
    const id = params.get("id");
    if (!id) {
      router.replace("/");
      return;
    }
    void api.getSession(id).then((value) => {
      if (!value) router.replace("/");
      else setSession(value);
    });
  }, [params, router]);

  const restartSameLesson = async () => {
    if (!session || restarting) return;
    setRestarting(true);
    try {
      const corpus = await api.getCorpus(session.corpusId);
      if (!corpus) {
        toast.error("语料不存在");
        return;
      }
      const itemMap = new Map(corpus.items.map((item) => [item.id, item]));
      const items = session.itemIds
        .map((id) => itemMap.get(id))
        .filter((item): item is NonNullable<typeof item> => Boolean(item));
      if (!items.length) {
        toast.error("找不到本次背诵的条文");
        return;
      }
      const pool =
        session.kind === "scope" && session.scope
          ? applyScope(corpus, session.scope)
          : undefined;
      setActiveRecite({
        corpusId: session.corpusId,
        kind: session.kind,
        mode: session.mode,
        items,
        ...(session.scope ? { scope: session.scope } : {}),
        ...(pool ? { poolItemIds: pool.map((item) => item.id) } : {}),
      });
      router.replace("/review");
    } catch (error) {
      toast.error("重新开始失败");
      throw error;
    } finally {
      setRestarting(false);
    }
  };

  if (!session) {
    return <p className="pt-8 text-center text-muted-foreground">加载中…</p>;
  }

  return (
    <div className="space-y-4 pb-28 pt-2">
      <div className="rounded-2xl border-2 border-primary bg-card p-6 text-center">
        <p className="text-sm font-bold text-primary">本课完成</p>
        <h1 className="mt-2 text-3xl font-bold">对照复习</h1>
        {session.kind === "scope" && session.scope ? (
          <p className="mt-2 text-sm font-bold text-primary">
            篇章 · {scopeLabel(session.scope)}
          </p>
        ) : null}
        <p className="mt-3 text-muted-foreground">
          用时 {formatDuration(session.durationMs)} · 新计入完全背会{" "}
          {session.newPerfectCount} 次
        </p>
        <div className="mt-3">
          <CompareLegend />
        </div>
      </div>

      {session.results.map((result) => (
        <Card key={result.itemId}>
          <CardTitle>条文 {result.itemId}</CardTitle>
          <CardDescription className="mt-1">
            {result.reached ? "已背到" : "未背到"} · 提示 {result.hintCount} 次
            · 对齐 {(result.alignmentRate * 100).toFixed(0)}%
            {result.perfect ? " · 完全背会 +1" : ""}
            {result.selfAssessed ? " · 默背自评" : ""}
          </CardDescription>

          <div className="mt-4 space-y-2">
            <p className="text-xs font-bold text-muted-foreground">背诵对照</p>
            {result.compareParts?.length ? (
              <ComparePassage parts={result.compareParts} />
            ) : (
              <p className="text-sm text-muted-foreground">
                本条暂无字符对照（默背自评）
              </p>
            )}
          </div>

          <div className="mt-4 space-y-2 rounded-xl bg-muted/60 p-3">
            <p className="text-xs font-bold text-muted-foreground">原文</p>
            {result.originalText ? (
              <ClauseText
                text={result.originalText}
                className="passage-text text-[1.1rem]"
              />
            ) : (
              <p className="passage-text text-[1.1rem]">（无原文）</p>
            )}
          </div>

          {result.hintSpans.length > 0 && (
            <div className="mt-3 space-y-1">
              <p className="text-xs font-bold text-muted-foreground">提示点</p>
              {result.hintSpans.map((span) => (
                <p
                  key={`${span.itemId}-${span.sentenceIndex}`}
                  className="text-sm"
                >
                  {span.text}
                </p>
              ))}
            </div>
          )}
        </Card>
      ))}

      <div className="fixed bottom-0 left-1/2 z-40 w-full max-w-md -translate-x-1/2 border-t border-border bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex gap-3">
          <Button
            variant="outline"
            className="h-14 flex-1 text-lg"
            disabled={restarting}
            onClick={() => void restartSameLesson()}
          >
            再背一次
          </Button>
          <Button
            className="h-14 flex-1 text-lg"
            onClick={() => router.replace("/")}
          >
            继续
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function ResultPage() {
  return (
    <Suspense
      fallback={
        <p className="pt-8 text-center text-muted-foreground">加载中…</p>
      }
    >
      <ResultBody />
    </Suspense>
  );
}
