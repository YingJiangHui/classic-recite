"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import * as api from "@/data/api";
import { splitSentences } from "@/domain/normalize";
import { nextHintKey } from "@/domain/hintProgress";
import {
  isDraftWorthSaving,
  toDraftType,
  type ReciteDraft,
} from "@/domain/reciteDraft";
import { scorePassage } from "@/domain/score";
import { clearWeeklyReviewPending } from "@/domain/chapterDailyReview";
import {
  applyFreshSubmission,
  updateMasteryFromResults,
} from "@/domain/schedule";
import { createTimer } from "@/domain/timing";
import { mergeSpeechSegment } from "@/domain/voiceDraft";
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
  const [draft, setDraft] = useState("");
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [selfMarked, setSelfMarked] = useState<Set<string>>(new Set());
  const [elapsed, setElapsed] = useState(0);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [recallDone, setRecallDone] = useState(false);
  const [ready, setReady] = useState(false);
  const timerRef = useRef(createTimer());
  const speechRef = useRef(createWebSpeechProvider());
  const activeRef = useRef<ActiveRecite | null>(null);
  const modeRef = useRef<ReciteMode>("write");
  const draftRef = useRef("");
  const revealedRef = useRef<Set<string>>(new Set());
  const selfMarkedRef = useRef<Set<string>>(new Set());
  const recallDoneRef = useRef(false);
  const startedAtRef = useRef(new Date().toISOString());
  const skipPersistRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);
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
      splitSentences(item.text).map((text, sentenceIndex) => ({
        key: `${item.id}:${sentenceIndex}`,
        itemId: item.id,
        sentenceIndex,
        text,
      })),
    );
  }, [active]);

  const persistDraftNow = async () => {
    if (skipPersistRef.current) return;
    const current = activeRef.current;
    if (!current) return;
    const draftType = toDraftType(current);
    const payload = {
      draft: draftRef.current,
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
  }, [ready, draft, revealed, selfMarked, recallDone, mode, active]);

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

  const resetDraft = () => {
    if (!window.confirm("确认重背？当前默写与提示将清空且不可恢复")) {
      return;
    }
    setDraft("");
    setInterim("");
    setRevealed(new Set());
    setSelfMarked(new Set());
    setRecallDone(false);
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
        setDraft((current) =>
          mergeSpeechSegment({
            currentDraft: current,
            incoming: text,
            items: activeRef.current?.items ?? [],
          }),
        );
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
    const results = scorePassage({
      items: active.items,
      draft,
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

  return (
    <div className="flex min-h-[calc(100dvh-1rem)] flex-col pb-28">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">
            {reciteKindLabel(active)}
          </p>
          <h1 className="text-xl font-bold">背诵中</h1>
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
                </p>
                <p className="passage-text">{item.text}</p>
                <div className="flex flex-wrap gap-2">
                  {splitSentences(item.text).map((text, sentenceIndex) => {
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
                  })}
                </div>
              </div>
            ))
          )}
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
        <Button variant="secondary" className="flex-1" onClick={revealNext}>
          提示
        </Button>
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
