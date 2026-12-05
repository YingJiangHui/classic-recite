"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ClauseFormulas } from "@/components/ClauseFormulas";
import * as api from "@/data/api";
import { nextItemFromPool, scopeLabel } from "@/domain/scope";
import {
  getActiveRecite,
  setActiveRecite,
  type ActiveRecite,
} from "@/lib/sessionDraft";
import type { Corpus, CorpusItem } from "@/types/corpus";

function kindLabel(active: ActiveRecite): string {
  if (active.kind === "fresh") {
    if (active.divisionMode === "chapter" && active.chapterKeys?.[0]) {
      return `今日课 · ${active.chapterKeys[0]} · 先读原文`;
    }
    return "今日新条 · 先读原文";
  }
  if (active.kind === "review") {
    if (active.reviewSource === "weeklyReview") {
      return "周复习日 · 先读原文";
    }
    if (active.reviewSource === "chapterDaily" && active.chapterKeys?.[0]) {
      return `今日复习 · ${active.chapterKeys[0]} · 先读原文`;
    }
    return "复习 · 先读原文";
  }
  if (active.kind === "full") return "全文 · 先读原文";
  if (active.kind === "scope" && active.scope) {
    return `篇章 · ${scopeLabel(active.scope)} · 先读原文`;
  }
  return "练习范围 · 先读原文";
}

function resolvePool(active: ActiveRecite, corpus: Corpus): CorpusItem[] {
  if (active.poolItemIds?.length) {
    const byId = new Map(corpus.items.map((item) => [item.id, item]));
    return active.poolItemIds
      .map((id) => byId.get(id))
      .filter((item): item is CorpusItem => Boolean(item));
  }
  return corpus.items;
}

export default function PrepareReadPage() {
  const router = useRouter();
  const [active, setActive] = useState<ActiveRecite | null>(null);
  const [corpus, setCorpus] = useState<Corpus | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const value = getActiveRecite();
      if (!value) {
        router.replace("/");
        return;
      }
      try {
        const c = await api.getCorpus(value.corpusId);
        if (cancelled) return;
        if (!c) {
          toast.error("语料不存在");
          router.replace("/");
          return;
        }
        setActive(value);
        setCorpus(c);
      } catch (error) {
        toast.error("读取语料失败");
        throw error;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const pool = useMemo(() => {
    if (!active || !corpus) return [];
    return resolvePool(active, corpus);
  }, [active, corpus]);

  const canAddMore = useMemo(() => {
    if (!active || pool.length === 0) return false;
    return nextItemFromPool({ pool, current: active.items }) !== null;
  }, [active, pool]);

  const canRemoveOne = Boolean(active && active.items.length > 1);

  const addOne = () => {
    if (!active) return;
    const next = nextItemFromPool({ pool, current: active.items });
    if (!next) {
      toast.message("没有更多条文了");
      return;
    }
    const nextActive: ActiveRecite = {
      ...active,
      items: [...active.items, next],
    };
    setActiveRecite(nextActive);
    setActive(nextActive);
    toast.success(`已加入 #${next.no ?? next.id}`);
  };

  const removeOne = () => {
    if (!active || active.items.length <= 1) {
      toast.message("至少保留一条");
      return;
    }
    const removed = active.items[active.items.length - 1];
    const nextActive: ActiveRecite = {
      ...active,
      items: active.items.slice(0, -1),
    };
    setActiveRecite(nextActive);
    setActive(nextActive);
    toast.success(`已去掉 #${removed.no ?? removed.id}`);
  };

  if (!active || !corpus) {
    return <p className="pt-8 text-center text-muted-foreground">加载中…</p>;
  }

  return (
    <div className="flex min-h-[calc(100dvh-2rem)] flex-col">
      <div className="mb-3">
        <p className="text-sm text-muted-foreground">{kindLabel(active)}</p>
        <h1 className="text-xl font-bold">先读一遍，再去背</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          本课 {active.items.length} 条
          {active.kind === "fresh" &&
          active.divisionMode === "chapter" &&
          active.chapterKeys?.[0]
            ? ` · ${active.chapterKeys[0]}`
            : ""}
          {active.kind === "scope" ||
          (active.kind === "fresh" && active.poolItemIds?.length)
            ? ` · 池内 ${pool.length} 条`
            : active.kind === "fresh"
              ? ` · 可按序再加`
              : ""}
        </p>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto rounded-2xl border-2 border-border bg-card p-4 pb-52">
        {active.items.map((item) => (
          <article key={item.id}>
            <p className="mb-1 text-xs font-bold text-muted-foreground">
              #{item.no ?? item.id}
              {item.chapter ? ` · ${item.chapter}` : ""}
            </p>
            <p className="passage-text">{item.text}</p>
            {item.note ? (
              <p className="mt-1 text-sm text-muted-foreground">{item.note}</p>
            ) : null}
            <ClauseFormulas formulas={item.formulas} />
          </article>
        ))}
      </div>
      <div className="fixed bottom-0 left-1/2 z-40 flex w-full max-w-md -translate-x-1/2 flex-col gap-2 border-t border-border bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="grid grid-cols-2 gap-2">
          <Button
            size="wide"
            variant="secondary"
            disabled={!canRemoveOne}
            onClick={removeOne}
          >
            减一条
          </Button>
          <Button
            size="wide"
            variant="secondary"
            disabled={!canAddMore}
            onClick={addOne}
          >
            再加一条
          </Button>
        </div>
        <Button size="wide" onClick={() => router.push("/recite")}>
          读完了，去背诵
        </Button>
      </div>
    </div>
  );
}
