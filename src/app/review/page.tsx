"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ClauseFormulas } from "@/components/ClauseFormulas";
import { ClauseText } from "@/components/ClauseText";
import * as api from "@/data/api";
import { applyLeadingOmit } from "@/domain/omitMastered";
import { nextItemFromPool, scopeLabel } from "@/domain/scope";
import {
  getActiveRecite,
  setActiveRecite,
  type ActiveRecite,
} from "@/lib/sessionDraft";
import type { Corpus, CorpusItem, ItemMastery, Settings } from "@/types/corpus";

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

function isLegacyReview(active: ActiveRecite): boolean {
  return active.kind === "review" && active.reviewSource === "legacy";
}

function ClauseBlock({ item, recall }: { item: CorpusItem; recall?: boolean }) {
  return (
    <>
      {recall ? (
        <span className="mb-1 inline-block rounded-lg border border-primary bg-soft-primary px-2 py-0.5 text-xs font-bold text-primary">
          背诵召回
        </span>
      ) : null}
      <ClauseText text={item.text} />
      {item.note ? (
        <p className="mt-1 text-sm text-muted-foreground">{item.note}</p>
      ) : null}
      <ClauseFormulas formulas={item.formulas} />
    </>
  );
}

export default function PrepareReadPage() {
  const router = useRouter();
  const [active, setActive] = useState<ActiveRecite | null>(null);
  const [corpus, setCorpus] = useState<Corpus | null>(null);
  const [mastery, setMastery] = useState<ItemMastery[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [skipOmit, setSkipOmit] = useState(false);
  const [rangeStart, setRangeStart] = useState(0);
  const [rangeEnd, setRangeEnd] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const value = getActiveRecite();
      if (!value) {
        router.replace("/");
        return;
      }
      try {
        const [c, m, s] = await Promise.all([
          api.getCorpus(value.corpusId),
          api.listMastery(value.corpusId),
          api.getSettings(),
        ]);
        if (cancelled) return;
        if (!c) {
          toast.error("语料不存在");
          router.replace("/");
          return;
        }
        setActive(value);
        setCorpus(c);
        setMastery(m);
        setSettings(s);
        setRangeStart(0);
        setRangeEnd(Math.max(0, value.items.length - 1));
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
  const legacy = Boolean(active && isLegacyReview(active));

  const selectedItems = useMemo(() => {
    if (!active) return [];
    if (!legacy) return active.items;
    const start = Math.min(rangeStart, rangeEnd);
    const end = Math.max(rangeStart, rangeEnd);
    return active.items.slice(start, end + 1);
  }, [active, legacy, rangeStart, rangeEnd]);

  const omitN = settings?.omitMasteredStreakDays ?? 3;
  const recallIds = active?.recallItemIds;
  const { omitted, remaining } = useMemo(
    () => applyLeadingOmit(selectedItems, mastery, omitN, skipOmit, recallIds),
    [selectedItems, mastery, omitN, skipOmit, recallIds],
  );

  const showOmitSwitch = useMemo(() => {
    if (selectedItems.length === 0) return false;
    return (
      applyLeadingOmit(selectedItems, mastery, omitN, false, recallIds).omitted
        .length > 0
    );
  }, [selectedItems, mastery, omitN, recallIds]);

  const clampRange = (len: number, start: number, end: number) => {
    if (len <= 0) return { start: 0, end: 0 };
    const s = Math.max(0, Math.min(start, len - 1));
    const e = Math.max(0, Math.min(end, len - 1));
    return { start: Math.min(s, e), end: Math.max(s, e) };
  };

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
    setRangeEnd(nextActive.items.length - 1);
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
    const clamped = clampRange(nextActive.items.length, rangeStart, rangeEnd);
    setRangeStart(clamped.start);
    setRangeEnd(clamped.end);
    toast.success(`已去掉 #${removed.no ?? removed.id}`);
  };

  const goRecite = () => {
    if (!active) return;
    if (remaining.length === 0) {
      toast.message("没有可背诵的条文");
      return;
    }
    const nextRecall = active.recallItemIds?.filter((id) =>
      remaining.some((item) => item.id === id),
    );
    const nextActive: ActiveRecite = {
      ...active,
      items: remaining,
      ...(nextRecall && nextRecall.length > 0
        ? { recallItemIds: nextRecall }
        : { recallItemIds: undefined }),
    };
    setActiveRecite(nextActive);
    router.push("/recite");
  };

  if (!active || !corpus || !settings) {
    return <p className="pt-8 text-center text-muted-foreground">加载中…</p>;
  }

  const lo = Math.min(rangeStart, rangeEnd);
  const hi = Math.max(rangeStart, rangeEnd);
  const omittedIds = new Set(omitted.map((item) => item.id));

  return (
    <div className="flex min-h-[calc(100dvh-2rem)] flex-col">
      <div className="mb-3">
        <p className="text-sm text-muted-foreground">{kindLabel(active)}</p>
        <h1 className="text-xl font-bold">先读一遍，再去背</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          本课 {active.items.length} 条
          {legacy
            ? ` · 选段 ${selectedItems.length} 条 · 将背 ${remaining.length} 条`
            : omitted.length > 0
              ? ` · 将背 ${remaining.length} 条`
              : ""}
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

      {showOmitSwitch ? (
        <label className="mb-3 flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl border-2 border-border bg-card px-3 py-2">
          <input
            type="checkbox"
            className="h-5 w-5 accent-[var(--primary)]"
            checked={skipOmit}
            onChange={(e) => setSkipOmit(e.target.checked)}
          />
          <span className="text-sm font-bold">无需省略，一起复习</span>
        </label>
      ) : null}

      <div className="flex-1 space-y-4 overflow-y-auto rounded-2xl border-2 border-border bg-card p-4 pb-52">
        {!legacy && omitted.length > 0 ? (
          <details className="rounded-xl border border-border bg-muted/40 p-3">
            <summary className="cursor-pointer text-sm font-bold text-muted-foreground">
              本次省略多次背会条辩（{omitted.length}）
            </summary>
            <div className="mt-3 space-y-3">
              {omitted.map((item) => (
                <article key={`omit-${item.id}`}>
                  <p className="mb-1 text-xs font-bold text-muted-foreground">
                    #{item.no ?? item.id}
                    {item.chapter ? ` · ${item.chapter}` : ""}
                  </p>
                  <ClauseBlock
                    item={item}
                    recall={Boolean(active.recallItemIds?.includes(item.id))}
                  />
                </article>
              ))}
            </div>
          </details>
        ) : null}

        {legacy
          ? active.items.map((item, index) => {
              const inRange = index >= lo && index <= hi;
              const willOmit = inRange && omittedIds.has(item.id);
              const isRecall = Boolean(active.recallItemIds?.includes(item.id));
              return (
                <article
                  key={item.id}
                  className={inRange ? undefined : "opacity-40"}
                >
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <p className="text-xs font-bold text-muted-foreground">
                      #{item.no ?? item.id}
                      {item.chapter ? ` · ${item.chapter}` : ""}
                      {!inRange ? " · 未选入" : ""}
                      {willOmit ? " · 将省略" : ""}
                    </p>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        className={`rounded-lg border px-2 py-0.5 text-xs font-bold ${
                          rangeStart === index
                            ? "border-primary bg-soft-primary text-primary"
                            : "border-border text-muted-foreground"
                        }`}
                        onClick={() => {
                          setRangeStart(index);
                          if (index > rangeEnd) setRangeEnd(index);
                        }}
                      >
                        起
                      </button>
                      <button
                        type="button"
                        className={`rounded-lg border px-2 py-0.5 text-xs font-bold ${
                          rangeEnd === index
                            ? "border-primary bg-soft-primary text-primary"
                            : "border-border text-muted-foreground"
                        }`}
                        onClick={() => {
                          setRangeEnd(index);
                          if (index < rangeStart) setRangeStart(index);
                        }}
                      >
                        止
                      </button>
                    </div>
                  </div>
                  {willOmit ? (
                    <details className="rounded-xl border border-border bg-muted/40 p-3">
                      <summary className="cursor-pointer text-sm font-bold text-muted-foreground">
                        本次省略多次背会条辩
                      </summary>
                      <div className="mt-2">
                        <ClauseBlock item={item} recall={isRecall} />
                      </div>
                    </details>
                  ) : (
                    <ClauseBlock item={item} recall={isRecall} />
                  )}
                </article>
              );
            })
          : remaining.map((item) => (
              <article key={item.id}>
                <p className="mb-1 text-xs font-bold text-muted-foreground">
                  #{item.no ?? item.id}
                  {item.chapter ? ` · ${item.chapter}` : ""}
                </p>
                <ClauseBlock
                  item={item}
                  recall={Boolean(active.recallItemIds?.includes(item.id))}
                />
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
        <Button size="wide" onClick={goRecite}>
          读完了，去背诵
        </Button>
      </div>
    </div>
  );
}
