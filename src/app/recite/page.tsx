"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import * as api from "@/data/api";
import { splitSentences } from "@/domain/normalize";
import { hintTextForKey, nextHintKey } from "@/domain/hintProgress";
import {
  isDraftWorthSaving,
  toDraftType,
  type ReciteDraft,
} from "@/domain/reciteDraft";
import { looksMoreLikeOther, scorePassage } from "@/domain/score";
import { clearWeeklyReviewPending } from "@/domain/chapterDailyReview";
import {
  applyFreshSubmission,
  updateMasteryFromResults,
} from "@/domain/schedule";
import { createTimer } from "@/domain/timing";
import { mergeSpeechSegment } from "@/domain/voiceDraft";
import {
  emptyClauseDrafts,
  loadWriteLayout,
  mergeClauseDrafts,
  saveWriteLayout,
  trySplitPassageDraft,
  type WriteLayout,
} from "@/domain/writeLayout";
import { stripMarkers } from "@/domain/textVariant";
import { formatDuration } from "@/lib/utils";
import { scopeLabel } from "@/domain/scope";
import {
  clearActiveRecite,
  getActiveRecite,
  setLastResultId,
  type ActiveRecite,
} from "@/lib/sessionDraft";
import { createWebSpeechProvider } from "@/speech/webSpeechProvider";
import type { ReciteMode, ReciteSession } from "@/types/corpus";

function reciteKindLabel(active: ActiveRecite): string {
  if (active.kind === "fresh") {
    if (active.divisionMode === "chapter" && active.chapterKeys?.[0]) {
      return `今日课 · ${active.chapterKeys[0]}`;
    }
    return "今日新条";
  }
  if (active.kind === "review") {
    if (active.reviewSource === "weeklyReview") {
      return `周复习 · 已学 ${active.items.length} 条`;
    }
    if (active.reviewSource === "chapterDaily" && active.chapterKeys?.[0]) {
      return `今日复习 · ${active.chapterKeys[0]} · 已学 ${active.items.length} 条`;
    }
    return "复习背诵";
  }
  if (active.kind === "full") return "全文背诵";
  if (active.kind === "scope" && active.scope) {
    return `篇章 · ${scopeLabel(active.scope)}`;
  }
  return "练习范围";
}

export default function RecitePage() {
  const router = useRouter();
  const [active, setActive] = useState<ActiveRecite | null>(null);
  const [mode, setMode] = useState<ReciteMode>("write");
  const [writeLayout, setWriteLayout] = useState<WriteLayout>("passage");
  const [draft, setDraft] = useState("");
  const [drafts, setDrafts] = useState<string[]>([]);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [selfMarked, setSelfMarked] = useState<Set<string>>(new Set());
  const [elapsed, setElapsed] = useState(0);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [voiceFocus, setVoiceFocus] = useState(0);
  const [recallDone, setRecallDone] = useState(false);
  const [ready, setReady] = useState(false);
  const timerRef = useRef(createTimer());
  const speechRef = useRef(createWebSpeechProvider());
  const activeRef = useRef<ActiveRecite | null>(null);
  const modeRef = useRef<ReciteMode>("write");
  const writeLayoutRef = useRef<WriteLayout>("passage");
  const draftRef = useRef("");
  const draftsRef = useRef<string[]>([]);
  const revealedRef = useRef<Set<string>>(new Set());
  const selfMarkedRef = useRef<Set<string>>(new Set());
  const recallDoneRef = useRef(false);
  const startedAtRef = useRef(new Date().toISOString());
  const skipPersistRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const orderToastRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    activeRef.current = active;
  }, [active]);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  useEffect(() => {
    writeLayoutRef.current = writeLayout;
  }, [writeLayout]);
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);
  useEffect(() => {
    draftsRef.current = drafts;
  }, [drafts]);
  useEffect(() => {
    revealedRef.current = revealed;
  }, [revealed]);
  useEffect(() => {
    selfMarkedRef.current = selfMarked;
  }, [selfMarked]);
  useEffect(() => {
    recallDoneRef.current = recallDone;
  }, [recallDone]);

  const chips = useMemo(() => {
    if (!active) return [];
    return active.items.flatMap((item) =>
      splitSentences(stripMarkers(item.text)).map((text, sentenceIndex) => ({
        key: `${item.id}:${sentenceIndex}`,
        itemId: item.id,
        sentenceIndex,
        text,
      })),
    );
  }, [active]);

  const visibleClauseCount = useMemo(() => {
    if (!active) return 0;
    let n = 1;
    for (let i = 0; i < active.items.length - 1; i += 1) {
      if ((drafts[i] ?? "").trim() === "") break;
      n = i + 2;
    }
    return Math.min(n, active.items.length);
  }, [active, drafts]);

  const persistDraftNow = async () => {
    if (skipPersistRef.current) return;
    const current = activeRef.current;
    if (!current) return;
    const draftType = toDraftType(current);
    const payload = {
      draft: draftRef.current,
      drafts: draftsRef.current,
      revealed: revealedRef.current,
      selfMarked: selfMarkedRef.current,
      recallDone: recallDoneRef.current,
    };
    if (!isDraftWorthSaving(payload)) {
      await api.deleteReciteDraft(current.corpusId, draftType);
      return;
    }
    const elapsedMs = timerRef.current.snapshot().elapsedMs;
    const record: ReciteDraft = {
      id: `${current.corpusId}:${draftType}`,
      draftType,
      corpusId: current.corpusId,
      updatedAt: new Date().toISOString(),
      startedAt: startedAtRef.current,
      active: { ...current, mode: modeRef.current },
      mode: modeRef.current,
      draft: draftRef.current,
      drafts: draftsRef.current,
      writeLayout: writeLayoutRef.current,
      revealed: [...revealedRef.current],
      selfMarked: [...selfMarkedRef.current],
      recallDone: recallDoneRef.current,
      elapsedMs,
    };
    await api.saveReciteDraft(record);
  };

  const schedulePersist = () => {
    if (!ready || skipPersistRef.current) return;
    if (saveTimerRef.current != null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void persistDraftNow().catch(() => {
        /* 草稿落盘失败不打断背诵 */
      });
    }, 400);
  };

  useEffect(() => {
    let cancelled = false;
    const speech = speechRef.current;

    void (async () => {
      const value = getActiveRecite();
      if (!value) {
        if (!cancelled) router.replace("/");
        return;
      }
      const draftType = toDraftType(value);
      const saved = await api.getReciteDraft(value.corpusId, draftType);
      if (cancelled) return;

      setActive(value);
      const layout = saved?.writeLayout ?? loadWriteLayout();
      setWriteLayout(layout);
      setDrafts(
        saved?.drafts && saved.drafts.length === value.items.length
          ? saved.drafts
          : emptyClauseDrafts(value.items.length),
      );
      if (saved && isDraftWorthSaving(saved)) {
        setMode(saved.mode);
        setDraft(saved.draft);
        setRevealed(new Set(saved.revealed));
        setSelfMarked(new Set(saved.selfMarked));
        setRecallDone(saved.recallDone);
        startedAtRef.current = saved.startedAt;
        timerRef.current = createTimer({ initialElapsedMs: saved.elapsedMs });
        setElapsed(saved.elapsedMs);
        toast.message("已恢复未完成的默写");
      } else {
        setMode(value.mode);
        startedAtRef.current = new Date().toISOString();
        timerRef.current = createTimer();
      }
      timerRef.current.start();
      setReady(true);
    })();

    const id = window.setInterval(() => {
      setElapsed(timerRef.current.snapshot().elapsedMs);
    }, 500);

    const onVis = () => {
      if (document.hidden) {
        timerRef.current.pause();
        void persistDraftNow().catch(() => undefined);
      } else {
        timerRef.current.resume();
      }
    };
    const onPageHide = () => {
      void persistDraftNow().catch(() => undefined);
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", onPageHide);

    return () => {
      cancelled = true;
      window.clearInterval(id);
      if (saveTimerRef.current != null) {
        window.clearTimeout(saveTimerRef.current);
      }
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", onPageHide);
      speech.stop();
      timerRef.current.pause();
      void persistDraftNow().catch(() => undefined);
    };
  }, [router]);

  useEffect(() => {
    if (!ready) return;
    schedulePersist();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- debounce on progress fields
  }, [
    ready,
    draft,
    drafts,
    revealed,
    selfMarked,
    recallDone,
    mode,
    writeLayout,
    active,
  ]);

  const switchWriteLayout = (next: WriteLayout) => {
    if (!active || next === writeLayout) return;
    if (next === "clauses") {
      const split = trySplitPassageDraft(draft, active.items);
      if (split) {
        setDrafts(split);
      } else if (
        drafts.length !== active.items.length ||
        drafts.every((d) => !d.trim())
      ) {
        setDrafts(emptyClauseDrafts(active.items.length));
      }
    } else {
      const merged = mergeClauseDrafts(drafts);
      if (!draft.trim() && merged) {
        setDraft(merged);
      }
    }
    setWriteLayout(next);
    saveWriteLayout(next);
    setListening(false);
    setInterim("");
    speechRef.current.stop();
  };

  const revealNext = () => {
    if (!active) return;
    const draftForHint = mode === "voice" ? `${draft}${interim}` : draft;
    const key = nextHintKey({
      items: active.items,
      draft: draftForHint,
      revealed,
    });
    if (!key) {
      toast.message("已经全部提示");
      return;
    }
    setRevealed((prev) => new Set(prev).add(key));
  };

  const revealNextForItem = (itemId: string, itemIndex: number) => {
    if (!active) return;
    const itemDraft =
      mode === "voice" && voiceFocus === itemIndex
        ? `${drafts[itemIndex] ?? ""}${interim}`
        : (drafts[itemIndex] ?? "");
    const key = nextHintKey({
      items: active.items,
      draft: itemDraft,
      revealed,
      itemId,
    });
    if (!key) {
      toast.message("本条提示已用完");
      return;
    }
    setRevealed((prev) => new Set(prev).add(key));
  };

  const checkOrder = (itemIndex: number, value: string) => {
    if (!active || !value.trim()) return;
    const self = active.items[itemIndex];
    for (let j = 0; j < active.items.length; j += 1) {
      if (j === itemIndex) continue;
      const other = active.items[j];
      if (
        looksMoreLikeOther({
          draft: value,
          selfText: self.text,
          otherText: other.text,
        })
      ) {
        const toastKey = `${itemIndex}->${j}`;
        if (orderToastRef.current.has(toastKey)) return;
        orderToastRef.current.add(toastKey);
        toast.message(
          `第 ${itemIndex + 1} 框更像 #${other.no ?? other.id}，请核对顺序`,
        );
        return;
      }
    }
  };

  const resetDraft = () => {
    if (!window.confirm("确认重背？当前默写与提示将清空且不可恢复")) {
      return;
    }
    setDraft("");
    setDrafts(active ? emptyClauseDrafts(active.items.length) : []);
    setInterim("");
    setRevealed(new Set());
    setSelfMarked(new Set());
    setRecallDone(false);
    orderToastRef.current = new Set();
    timerRef.current.reset(0);
    setElapsed(0);
    timerRef.current.start();
    startedAtRef.current = new Date().toISOString();
    if (active) {
      void api
        .deleteReciteDraft(active.corpusId, toDraftType(active))
        .catch(() => undefined);
    }
  };

  const toggleListen = () => {
    const provider = speechRef.current;
    if (!provider.supported) {
      toast.error("当前浏览器不支持语音识别");
      return;
    }
    if (listening) {
      provider.stop();
      setListening(false);
      setInterim("");
      return;
    }
    setInterim("");
    provider.start({
      onInterim: (text) => setInterim(text),
      onFinal: (text) => {
        setInterim("");
        if (writeLayoutRef.current === "clauses") {
          const idx = voiceFocus;
          setDrafts((current) => {
            const next = [...current];
            const base = next[idx] ?? "";
            next[idx] = mergeSpeechSegment({
              currentDraft: base,
              incoming: text,
              items: activeRef.current?.items.slice(idx, idx + 1) ?? [],
            });
            return next;
          });
        } else {
          setDraft((current) =>
            mergeSpeechSegment({
              currentDraft: current,
              incoming: text,
              items: activeRef.current?.items ?? [],
            }),
          );
        }
      },
      onError: (message) => {
        if (!message) return;
        toast.error(message);
        setListening(false);
        setInterim("");
      },
    });
    setListening(true);
  };

  const submit = async () => {
    if (!active) return;
    skipPersistRef.current = true;
    if (saveTimerRef.current != null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const durationMs = timerRef.current.stop();
    const useClauses = writeLayout === "clauses" && mode !== "recall";
    const results = scorePassage({
      items: active.items,
      draft: useClauses ? mergeClauseDrafts(drafts) : draft,
      drafts: useClauses ? drafts : undefined,
      revealed,
      selfMarked,
      mode,
    });

    const session: ReciteSession = {
      id: `${Date.now()}`,
      corpusId: active.corpusId,
      kind: active.kind,
      mode,
      itemIds: active.items.map((i) => i.id),
      startedAt: new Date(Date.now() - durationMs).toISOString(),
      submittedAt: new Date().toISOString(),
      durationMs,
      results,
      newPerfectCount: results.filter((r) => r.perfect).length,
      ...(active.kind === "scope" && active.scope
        ? { scope: active.scope }
        : {}),
    };

    try {
      if (active.kind === "fresh") {
        const [schedule, settings, mastery] = await Promise.all([
          api.getSchedule(active.corpusId),
          api.getSettings(),
          api.listMastery(active.corpusId),
        ]);
        const corpus = await api.getCorpus(active.corpusId);
        if (!corpus) throw new Error("语料不存在");
        const chapterKey =
          active.divisionMode === "chapter"
            ? active.chapterKeys?.[0]
            : undefined;
        const nextSchedule = applyFreshSubmission({
          schedule,
          corpus,
          settings,
          results,
          sessionItems: active.items,
          recallItemIds: active.recallItemIds,
          chapterKey,
        });
        const nextMastery = updateMasteryFromResults({
          corpusId: active.corpusId,
          mastery,
          results,
        });
        await Promise.all([
          api.saveSchedule(nextSchedule),
          api.saveMastery(nextMastery),
          api.saveSession(session),
          api.deleteReciteDraft(active.corpusId, toDraftType(active)),
        ]);
      } else {
        const mastery = await api.listMastery(active.corpusId);
        const nextMastery = updateMasteryFromResults({
          corpusId: active.corpusId,
          mastery,
          results,
        });
        if (active.reviewSource === "weeklyReview") {
          const schedule = await api.getSchedule(active.corpusId);
          const nextSchedule = clearWeeklyReviewPending(schedule);
          await Promise.all([
            api.saveSchedule(nextSchedule),
            api.saveMastery(nextMastery),
            api.saveSession(session),
            api.deleteReciteDraft(active.corpusId, toDraftType(active)),
          ]);
        } else {
          await Promise.all([
            api.saveMastery(nextMastery),
            api.saveSession(session),
            api.deleteReciteDraft(active.corpusId, toDraftType(active)),
          ]);
        }
      }

      setLastResultId(session.id);
      clearActiveRecite();
      speechRef.current.stop();
      router.replace(`/result?id=${session.id}`);
    } catch (error) {
      skipPersistRef.current = false;
      toast.error("保存失败");
      throw error;
    }
  };

  if (!active) {
    return <p className="pt-8 text-center text-muted-foreground">加载中…</p>;
  }

  const showLayoutToggle = mode === "write" || mode === "voice";
  const useClauseLayout = showLayoutToggle && writeLayout === "clauses";

  return (
    <div className="flex min-h-[calc(100dvh-1rem)] flex-col pb-28">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">
            {reciteKindLabel(active)}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {showLayoutToggle ? (
              <div className="flex rounded-xl border-2 border-border text-xs font-bold">
                <button
                  type="button"
                  className={`rounded-l-[10px] px-2.5 py-1 ${
                    writeLayout === "passage"
                      ? "bg-soft-primary text-primary"
                      : "text-muted-foreground"
                  }`}
                  onClick={() => switchWriteLayout("passage")}
                >
                  整篇
                </button>
                <button
                  type="button"
                  className={`rounded-r-[10px] px-2.5 py-1 ${
                    writeLayout === "clauses"
                      ? "bg-soft-primary text-primary"
                      : "text-muted-foreground"
                  }`}
                  onClick={() => switchWriteLayout("clauses")}
                >
                  逐条
                </button>
              </div>
            ) : null}
            <h1 className="text-xl font-bold">背诵中</h1>
          </div>
        </div>
        <div className="rounded-2xl border-2 border-border bg-card px-3 py-2 text-sm font-bold">
          {formatDuration(elapsed)}
        </div>
      </div>

      <div className="mb-3 grid grid-cols-3 gap-2">
        {(
          [
            ["write", "默写"],
            ["recall", "默背"],
            ["voice", "语音"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={`min-h-11 rounded-2xl border-2 text-sm font-bold ${
              mode === value
                ? "border-primary bg-soft-primary text-primary"
                : "border-border bg-card text-muted-foreground"
            }`}
            onClick={() => {
              setMode(value);
              setListening(false);
              setInterim("");
              speechRef.current.stop();
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {!useClauseLayout && mode !== "recall" ? (
        <div className="mb-3 overflow-x-auto">
          <div className="flex min-w-max gap-2 pb-1">
            {chips.map((chip) => {
              const shown = revealed.has(chip.key);
              return (
                <button
                  key={chip.key}
                  type="button"
                  className={`max-w-56 truncate rounded-2xl border-2 px-3 py-2 text-sm font-bold ${
                    shown
                      ? "border-primary bg-soft-primary text-primary"
                      : "border-border bg-card text-muted-foreground"
                  }`}
                  onClick={() =>
                    setRevealed((prev) => new Set(prev).add(chip.key))
                  }
                >
                  {shown ? chip.text : "···"}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {mode === "recall" ? (
        <div className="flex-1 space-y-3 rounded-2xl border-2 border-border bg-card p-4">
          {!recallDone ? (
            <>
              <p className="passage-text text-muted-foreground">
                原文已遮盖。心里背完后点「这篇背完」。
              </p>
              <Button variant="secondary" onClick={() => setRecallDone(true)}>
                这篇背完
              </Button>
            </>
          ) : (
            active.items.map((item) => (
              <div key={item.id} className="space-y-2">
                <p className="text-xs font-bold text-muted-foreground">
                  #{item.no ?? item.id}
                  {active.recallItemIds?.includes(item.id) ? " · 背诵召回" : ""}
                </p>
                <p className="passage-text">{stripMarkers(item.text)}</p>
                <div className="flex flex-wrap gap-2">
                  {splitSentences(stripMarkers(item.text)).map(
                    (text, sentenceIndex) => {
                      const key = `${item.id}:${sentenceIndex}`;
                      const marked = selfMarked.has(key);
                      return (
                        <button
                          key={key}
                          type="button"
                          className={`rounded-2xl border-2 px-3 py-2 text-sm font-bold ${
                            marked
                              ? "border-danger text-danger"
                              : "border-border text-muted-foreground"
                          }`}
                          onClick={() =>
                            setSelfMarked((prev) => {
                              const next = new Set(prev);
                              if (next.has(key)) next.delete(key);
                              else next.add(key);
                              return next;
                            })
                          }
                        >
                          {marked ? "卡壳" : "标记卡壳"} · {text.slice(0, 8)}
                        </button>
                      );
                    },
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      ) : useClauseLayout ? (
        <div className="flex-1 space-y-4">
          {active.items.slice(0, visibleClauseCount).map((item, index) => {
            const isRecall = Boolean(active.recallItemIds?.includes(item.id));
            const value =
              mode === "voice" && listening && voiceFocus === index
                ? `${drafts[index] ?? ""}${interim}`
                : (drafts[index] ?? "");
            const hintKeys = [...revealed]
              .filter((k) => k.startsWith(`${item.id}:`))
              .sort(
                (a, b) =>
                  Number(a.split(":")[1] ?? 0) - Number(b.split(":")[1] ?? 0),
              );
            return (
              <div
                key={item.id}
                className="space-y-2 rounded-2xl border-2 border-border bg-card p-3"
              >
                <p className="text-xs font-bold text-muted-foreground">
                  #{item.no ?? item.id}
                  {isRecall ? " · 背诵召回" : ""}
                </p>
                <Textarea
                  value={value}
                  onFocus={() => setVoiceFocus(index)}
                  onChange={(e) => {
                    if (listening) return;
                    const nextVal = e.target.value;
                    setDrafts((prev) => {
                      const next = [...prev];
                      while (next.length < active.items.length) next.push("");
                      next[index] = nextVal;
                      return next;
                    });
                  }}
                  onBlur={() => checkOrder(index, drafts[index] ?? "")}
                  readOnly={mode === "voice" && listening}
                  placeholder={
                    mode === "voice"
                      ? listening && voiceFocus === index
                        ? "正在听写…"
                        : "点此框后开始语音，或手改"
                      : "默写本条"
                  }
                  className="min-h-28 passage-text"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => revealNextForItem(item.id, index)}
                  >
                    提示
                  </Button>
                </div>
                {hintKeys.length > 0 ? (
                  <ul className="space-y-1 text-sm text-muted-foreground">
                    {hintKeys.map((key) => (
                      <li
                        key={key}
                        className="rounded-lg bg-muted/50 px-2 py-1"
                      >
                        {hintTextForKey(active.items, key)}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            );
          })}
          {mode === "voice" ? (
            <div className="flex items-center gap-3">
              <Button
                variant={listening ? "default" : "secondary"}
                onClick={toggleListen}
              >
                {listening ? "停止识别" : "开始语音"}
              </Button>
              {listening ? (
                <p className="text-sm font-bold text-primary">
                  识别中 · 写入第 {voiceFocus + 1} 框
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="flex-1 space-y-3">
          <Textarea
            value={mode === "voice" && listening ? `${draft}${interim}` : draft}
            onChange={(e) => {
              if (listening) return;
              setDraft(e.target.value);
            }}
            readOnly={mode === "voice" && listening}
            placeholder={
              mode === "voice"
                ? listening
                  ? "正在听写，请说话…"
                  : "语音识别结果会写到这里，也可手改"
                : "按顺序默写这一篇"
            }
            className="min-h-48 passage-text"
          />
          {mode === "voice" && (
            <div className="flex items-center gap-3">
              <Button
                variant={listening ? "default" : "secondary"}
                onClick={toggleListen}
              >
                {listening ? "停止识别" : "开始语音"}
              </Button>
              {listening ? (
                <p className="text-sm font-bold text-primary">
                  识别中
                  {interim ? " · 实时出字" : " · 请说话"}
                </p>
              ) : null}
            </div>
          )}
        </div>
      )}

      <div className="fixed bottom-0 left-1/2 z-40 flex w-full max-w-md -translate-x-1/2 gap-2 border-t border-border bg-card p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {!useClauseLayout && mode !== "recall" ? (
          <Button variant="secondary" className="flex-1" onClick={revealNext}>
            提示
          </Button>
        ) : null}
        <Button variant="outline" className="flex-1" onClick={resetDraft}>
          重背
        </Button>
        <Button className="flex-[1.4]" onClick={() => void submit()}>
          提交
        </Button>
      </div>
    </div>
  );
}
