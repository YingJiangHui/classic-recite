"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Flame } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import * as api from "@/data/api";
import {
  clampDailyCount,
  resolvePracticeConfig,
} from "@/domain/practiceConfig";
import {
  ensureWeeklyReviewPending,
  getDailyChapterReviewItems,
  getWeeklyReviewItems,
  isChapterDailyReviewCorpus,
  listLearnedChapterKeys,
  shouldBlockFreshOnWeeklyReview,
  shouldShowWeeklyReviewCard,
} from "@/domain/chapterDailyReview";
import {
  countMasteredItems,
  getFreshItems,
  getReviewItems,
  resolveDailyNewCountForCorpus,
  resolveDivisionModeForCorpus,
  sumPerfectCount,
} from "@/domain/schedule";
import { applyScope } from "@/domain/scope";
import { formatDuration, todayKey } from "@/lib/utils";
import {
  promptResumeOrFresh,
  type ReciteDraft,
  type ReciteDraftType,
} from "@/domain/reciteDraft";
import { withRecallPrevItem } from "@/domain/recallPrev";
import {
  clearFreshChapterPick,
  getFreshChapterPick,
  setActiveRecite,
} from "@/lib/sessionDraft";
import type {
  Corpus,
  ItemMastery,
  ScheduleState,
  Settings,
} from "@/types/corpus";

type ReviewRange = "1" | "2" | "3" | "7" | "all";

function CardTitleRow({
  title,
  draft,
  onContinue,
}: {
  title: string;
  draft?: ReciteDraft;
  onContinue?: () => void;
}) {
  return (
    <div className="flex items-start justify-between gap-2">
      <CardTitle className="min-w-0 flex-1">{title}</CardTitle>
      {draft && onContinue ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="shrink-0"
          onClick={onContinue}
        >
          继续背
        </Button>
      ) : null}
    </div>
  );
}

export default function TodayPage() {
  const router = useRouter();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [corpus, setCorpus] = useState<Corpus | null>(null);
  const [schedule, setSchedule] = useState<ScheduleState | null>(null);
  const [mastery, setMastery] = useState<ItemMastery[]>([]);
  const [sessionsDuration, setSessionsDuration] = useState(0);
  const [reviewRange, setReviewRange] = useState<ReviewRange>("2");
  const [selectedChapter, setSelectedChapter] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [draftsByType, setDraftsByType] = useState<
    Partial<Record<ReciteDraftType, ReciteDraft>>
  >({});

  useEffect(() => {
    void (async () => {
      try {
        const s = await api.getSettings();
        if (!s.activeCorpusId) {
          setSettings(s);
          setLoading(false);
          return;
        }
        const [c, sch, m, sessions, drafts] = await Promise.all([
          api.getCorpus(s.activeCorpusId),
          api.getSchedule(s.activeCorpusId),
          api.listMastery(s.activeCorpusId),
          api.listSessions(s.activeCorpusId),
          api.listReciteDrafts(s.activeCorpusId),
        ]);
        let nextSettings = s;
        if (c) {
          const practice = resolvePracticeConfig(c);
          const dailyNewCount = clampDailyCount(
            resolveDailyNewCountForCorpus(s, c.id, practice.dailyCountDefault),
            practice,
          );
          const divisionMode = resolveDivisionModeForCorpus(s, c.id);
          if (
            dailyNewCount !== s.dailyNewCount ||
            divisionMode !== s.divisionMode
          ) {
            nextSettings = {
              ...s,
              dailyNewCount,
              dailyNewCountByCorpus: {
                ...(s.dailyNewCountByCorpus ?? {}),
                [c.id]: dailyNewCount,
              },
              divisionMode,
              divisionModeByCorpus: {
                ...(s.divisionModeByCorpus ?? {}),
                [c.id]: divisionMode,
              },
            };
            await api.saveSettings(nextSettings);
          }
        }
        setSettings(nextSettings);
        setCorpus(c ?? null);
        let nextSchedule = sch;
        if (c && isChapterDailyReviewCorpus(c.id)) {
          const weeklyItems = getWeeklyReviewItems({ corpus: c, mastery: m });
          if (
            shouldShowWeeklyReviewCard({
              schedule: sch,
              settings: nextSettings,
              hasItems: weeklyItems.length > 0,
            }) &&
            !sch.weeklyReviewPendingDate
          ) {
            nextSchedule = ensureWeeklyReviewPending(sch, todayKey());
            await api.saveSchedule(nextSchedule);
          }
        }
        setSchedule(nextSchedule);
        setMastery(m);
        setSessionsDuration(sessions.reduce((sum, x) => sum + x.durationMs, 0));
        setSelectedChapter(getFreshChapterPick());
        const nextDrafts: Partial<Record<ReciteDraftType, ReciteDraft>> = {};
        for (const d of drafts) nextDrafts[d.draftType] = d;
        setDraftsByType(nextDrafts);
      } catch (error) {
        toast.error("读取本地数据失败");
        throw error;
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const divisionMode = useMemo(() => {
    if (!settings) return "sequential" as const;
    return resolveDivisionModeForCorpus(settings, corpus?.id);
  }, [settings, corpus]);

  const freshItems = useMemo(() => {
    if (!corpus || !schedule || !settings) return [];
    if (divisionMode === "chapter" && selectedChapter) {
      return getFreshItems({
        corpus,
        schedule,
        settings,
        chapterKey: selectedChapter,
      });
    }
    // 未选篇：从头按序取今日课
    return getFreshItems({ corpus, schedule, settings });
  }, [corpus, schedule, settings, divisionMode, selectedChapter]);

  const chapterPool = useMemo(() => {
    if (!corpus || !selectedChapter) return [];
    return applyScope(corpus, { type: "chapter", chapter: selectedChapter });
  }, [corpus, selectedChapter]);

  const reviewItems = useMemo(() => {
    if (!corpus) return [];
    return getReviewItems({ corpus, mastery, range: reviewRange });
  }, [corpus, mastery, reviewRange]);

  const chapterReviewEnabled = Boolean(
    corpus && isChapterDailyReviewCorpus(corpus.id),
  );

  const weeklyReviewItems = useMemo(() => {
    if (!corpus || !chapterReviewEnabled) return [];
    return getWeeklyReviewItems({ corpus, mastery });
  }, [corpus, mastery, chapterReviewEnabled]);

  const dailyChapterItems = useMemo(() => {
    if (!corpus || !schedule || !chapterReviewEnabled) return [];
    return getDailyChapterReviewItems({ schedule, corpus, mastery });
  }, [corpus, schedule, mastery, chapterReviewEnabled]);

  const showWeeklyReview = Boolean(
    chapterReviewEnabled &&
    schedule &&
    settings &&
    shouldShowWeeklyReviewCard({
      schedule,
      settings,
      hasItems: weeklyReviewItems.length > 0,
    }),
  );

  const blockFresh = Boolean(
    chapterReviewEnabled &&
    schedule &&
    settings &&
    shouldBlockFreshOnWeeklyReview({
      schedule,
      settings,
      hasWeeklyItems: weeklyReviewItems.length > 0,
    }),
  );

  const learnedChapterKeys = useMemo(() => {
    if (!corpus || !chapterReviewEnabled) return [];
    return listLearnedChapterKeys({ corpus, mastery });
  }, [corpus, mastery, chapterReviewEnabled]);

  const continueDraft = (draft: ReciteDraft) => {
    setActiveRecite(draft.active);
    router.push("/recite");
  };

  const withDraftGate = async (
    draftType: ReciteDraftType,
    proceed: () => void,
  ) => {
    if (!corpus) return;
    const existing =
      draftsByType[draftType] ??
      (await api.getReciteDraft(corpus.id, draftType));
    if (!existing) {
      proceed();
      return;
    }
    const choice = promptResumeOrFresh();
    if (choice === "resume") {
      continueDraft(existing);
      return;
    }
    if (choice === "abort") return;
    await api.deleteReciteDraft(corpus.id, draftType);
    setDraftsByType((prev) => {
      const next = { ...prev };
      delete next[draftType];
      return next;
    });
    proceed();
  };

  const startFresh = () => {
    void withDraftGate("learn", () => {
      if (blockFresh) {
        toast.message("周复习日请先完成复习，暂不背新");
        return;
      }
      if (!corpus || freshItems.length === 0) {
        toast.message("今天没有新条可背");
        return;
      }
      const useChapter = divisionMode === "chapter" && Boolean(selectedChapter);
      const recalled = withRecallPrevItem(corpus, freshItems);
      // 选篇：池=整篇；未选篇：不限池（按全书下一条再加），避免池=本课导致「再加一条」灰掉
      setActiveRecite({
        corpusId: corpus.id,
        kind: "fresh",
        mode: "write",
        items: recalled.items,
        ...(recalled.recallItemIds.length > 0
          ? { recallItemIds: recalled.recallItemIds }
          : {}),
        ...(useChapter
          ? {
              poolItemIds: chapterPool.map((item) => item.id),
              chapterKeys: selectedChapter ? [selectedChapter] : undefined,
            }
          : {}),
        divisionMode,
      });
      router.push("/review");
    });
  };

  const clearChapterPick = () => {
    clearFreshChapterPick();
    setSelectedChapter(null);
    toast.success("已恢复从头按序");
  };

  const openReview = () => {
    void withDraftGate("review", () => {
      if (!corpus) return;
      if (reviewRange !== "all" && reviewItems.length === 0) {
        toast.message("近几日暂无可复习的条文，可选全文复习");
        return;
      }
      const items = reviewRange === "all" ? corpus.items : reviewItems;
      if (items.length === 0) {
        toast.message("当前语料没有条文");
        return;
      }
      setActiveRecite({
        corpusId: corpus.id,
        kind: "review",
        mode: "write",
        items,
        reviewRange,
        reviewSource: "legacy",
      });
      router.push("/review");
    });
  };

  const openWeeklyReview = () => {
    void withDraftGate("review", () => {
      if (!corpus || weeklyReviewItems.length === 0) {
        toast.message("暂无已学条文可复习");
        return;
      }
      setActiveRecite({
        corpusId: corpus.id,
        kind: "review",
        mode: "write",
        items: weeklyReviewItems,
        poolItemIds: weeklyReviewItems.map((item) => item.id),
        reviewSource: "weeklyReview",
        chapterKeys: learnedChapterKeys,
      });
      router.push("/review");
    });
  };

  const openDailyChapterReview = () => {
    void withDraftGate("review", () => {
      if (!corpus || !schedule?.activePushChapterKey) {
        toast.message("学过几条后，将每日复习本篇已学内容");
        return;
      }
      if (dailyChapterItems.length === 0) {
        toast.message("本篇尚无已学条文");
        return;
      }
      const chapterKey = schedule.activePushChapterKey;
      setActiveRecite({
        corpusId: corpus.id,
        kind: "review",
        mode: "write",
        items: dailyChapterItems,
        poolItemIds: dailyChapterItems.map((item) => item.id),
        scope: { type: "chapter", chapter: chapterKey },
        reviewSource: "chapterDaily",
        chapterKeys: [chapterKey],
      });
      router.push("/review");
    });
  };

  const startFull = () => {
    void withDraftGate("full", () => {
      if (!corpus || corpus.items.length === 0) {
        toast.message("请先启用一本语料");
        return;
      }
      setActiveRecite({
        corpusId: corpus.id,
        kind: "full",
        mode: "write",
        items: corpus.items,
      });
      router.push("/review");
    });
  };

  const openScopePicker = () => {
    void withDraftGate("scope", () => {
      router.push("/chapter");
    });
  };

  if (loading) {
    return (
      <p className="pt-8 text-center text-muted-foreground">
        正在打开本地数据与语料…
      </p>
    );
  }

  if (!settings?.activeCorpusId || !corpus || !schedule) {
    return (
      <div className="space-y-4 pt-6">
        <p className="text-sm text-muted-foreground">背诵模块</p>
        <h1 className="text-2xl font-bold">背诵</h1>
        <Card>
          <CardTitle>语料未就绪</CardTitle>
          <CardDescription className="mt-2">
            本地库或内置语料读取失败（不会自动重试）。可刷新重试；开发时可先注销
            Service Worker 再硬刷新。
          </CardDescription>
          <Button
            className="mt-4"
            size="wide"
            onClick={() => window.location.reload()}
          >
            刷新
          </Button>
        </Card>
      </div>
    );
  }

  const practice = resolvePracticeConfig(corpus);

  return (
    <div className="space-y-4 pt-2">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-muted-foreground">
            背诵模块 · {corpus.title}
          </p>
          <h1 className="text-2xl font-bold">背诵</h1>
        </div>
        <button
          type="button"
          className="flex items-center gap-1 rounded-2xl border-2 border-border bg-card px-3 py-2 font-bold text-streak"
          onClick={() => router.push("/memory")}
        >
          <Flame className="h-5 w-5" />
          {schedule.streak}
        </button>
      </div>

      <Card className="py-3">
        <p className="text-xs text-muted-foreground">进度速览（详情在记忆）</p>
        <p className="mt-1 text-sm font-bold">
          完全背会 {sumPerfectCount(mastery, corpus.id)} 次 · 覆盖{" "}
          {countMasteredItems(mastery, corpus.id)}/{corpus.items.length} · 用时{" "}
          {formatDuration(sessionsDuration)}
        </p>
      </Card>

      {showWeeklyReview ? (
        <Card>
          <CardTitleRow
            title="周复习日"
            draft={draftsByType.review}
            onContinue={() => continueDraft(draftsByType.review!)}
          />
          <CardDescription className="mt-1">
            复习历史已学篇与当前篇已学条文；今日只复习、不背新。未完成会持续显示。
          </CardDescription>
          <p className="mt-2 text-sm font-bold">
            {learnedChapterKeys.length} 篇 · 共 {weeklyReviewItems.length}{" "}
            {practice.unitLabel}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {learnedChapterKeys.slice(0, 4).map((key) => (
              <Badge key={key}>{key}</Badge>
            ))}
            {learnedChapterKeys.length > 4 ? (
              <Badge>+{learnedChapterKeys.length - 4} 篇</Badge>
            ) : null}
          </div>
          <Button className="mt-4" size="wide" onClick={openWeeklyReview}>
            进入周复习
          </Button>
        </Card>
      ) : null}

      {chapterReviewEnabled && !showWeeklyReview ? (
        <Card>
          <CardTitleRow
            title="今日复习任务"
            draft={draftsByType.review}
            onContinue={() => continueDraft(draftsByType.review!)}
          />
          <CardDescription className="mt-1">
            每日复习当前篇已学内容
            {schedule.activePushChapterKey
              ? `（${schedule.activePushChapterKey}）`
              : ""}
            。
          </CardDescription>
          {dailyChapterItems.length > 0 ? (
            <>
              <p className="mt-2 text-sm font-bold">
                将复习 {dailyChapterItems.length} {practice.unitLabel}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {dailyChapterItems.slice(0, 8).map((item) => (
                  <Badge key={item.id}>#{item.no ?? item.id}</Badge>
                ))}
                {dailyChapterItems.length > 8 ? (
                  <Badge>+{dailyChapterItems.length - 8}</Badge>
                ) : null}
              </div>
              <Button
                className="mt-4"
                size="wide"
                onClick={openDailyChapterReview}
              >
                进入复习
              </Button>
            </>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">
              学过几条后，将每日复习本篇已学内容
            </p>
          )}
        </Card>
      ) : null}

      {divisionMode === "chapter" ? (
        <Card>
          <CardTitleRow
            title="今日课"
            draft={draftsByType.learn}
            onContinue={() => continueDraft(draftsByType.learn!)}
          />
          <CardDescription className="mt-1">
            每天 {settings.dailyNewCount} {practice.unitLabel}
            。未选篇则从头按序；选篇后在该篇内取条。
            {blockFresh ? " 周复习未完成时暂不背新。" : ""}
          </CardDescription>
          <p className="mt-2 text-sm font-bold">
            {selectedChapter ? (
              <>
                已选：{selectedChapter}
                <button
                  type="button"
                  className="ml-2 text-xs font-bold text-primary underline"
                  onClick={clearChapterPick}
                >
                  清除
                </button>
              </>
            ) : (
              <span className="text-muted-foreground">未选篇 · 从头按序</span>
            )}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {freshItems.length === 0 ? (
              <p className="text-sm text-muted-foreground">今日新条已完成</p>
            ) : (
              freshItems.map((item) => (
                <Badge key={item.id}>#{item.no ?? item.id}</Badge>
              ))
            )}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button
              size="wide"
              variant="secondary"
              onClick={() => router.push("/chapter?pick=1")}
            >
              选篇
            </Button>
            <Button
              size="wide"
              disabled={freshItems.length === 0 || blockFresh}
              onClick={startFresh}
            >
              先读后背
            </Button>
          </div>
        </Card>
      ) : (
        <Card>
          <CardTitleRow
            title="今日新条"
            draft={draftsByType.learn}
            onContinue={() => continueDraft(draftsByType.learn!)}
          />
          <CardDescription className="mt-1">
            每天 {settings.dailyNewCount} {practice.unitLabel}
            ；未背到的会留到下次篇首。
            {blockFresh ? " 周复习未完成时暂不背新。" : ""}
          </CardDescription>
          <div className="mt-3 flex flex-wrap gap-2">
            {freshItems.length === 0 ? (
              <p className="text-sm text-muted-foreground">今日新条已完成</p>
            ) : (
              freshItems.map((item) => (
                <Badge key={item.id}>#{item.no ?? item.id}</Badge>
              ))
            )}
          </div>
          <Button
            className="mt-4"
            size="wide"
            disabled={freshItems.length === 0 || blockFresh}
            onClick={startFresh}
          >
            先读再背
          </Button>
        </Card>
      )}

      <Card>
        <CardTitleRow
          title="复习"
          draft={draftsByType.review}
          onContinue={() => continueDraft(draftsByType.review!)}
        />
        <CardDescription className="mt-1">
          先看原文，再去背诵。选近几日已打卡的条，或全文复习。
        </CardDescription>
        <div className="mt-3 flex flex-wrap gap-2">
          {(["1", "2", "3", "7", "all"] as ReviewRange[]).map((range) => (
            <button
              key={range}
              type="button"
              onClick={() => setReviewRange(range)}
              className={`min-h-11 rounded-2xl border-2 px-3 text-sm font-bold ${
                reviewRange === range
                  ? "border-primary bg-soft-primary text-primary"
                  : "border-border bg-card text-muted-foreground"
              }`}
            >
              {range === "all"
                ? "全文复习"
                : range === "1"
                  ? "今日"
                  : `近${range}日`}
            </button>
          ))}
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          {reviewRange === "all"
            ? `将复习全部 ${corpus.items.length} 条`
            : reviewItems.length
              ? `将复习 ${reviewItems.length} 条`
              : "近几日暂无可复习条文"}
        </p>
        <Button
          className="mt-4"
          size="wide"
          variant="secondary"
          onClick={openReview}
        >
          进入复习
        </Button>
      </Card>

      {divisionMode === "sequential" ? (
        <Card>
          <CardTitleRow
            title="篇章练习"
            draft={draftsByType.scope}
            onContinue={() => continueDraft(draftsByType.scope!)}
          />
          <CardDescription className="mt-1">
            按篇开练 · 不占今日进度。如太阴病篇集中练。
          </CardDescription>
          <Button
            className="mt-4"
            size="wide"
            variant="secondary"
            onClick={openScopePicker}
          >
            选择篇章
          </Button>
        </Card>
      ) : null}

      <Card>
        <CardTitleRow
          title="全文背诵"
          draft={draftsByType.full}
          onContinue={() => continueDraft(draftsByType.full!)}
        />
        <CardDescription className="mt-1">
          独立入口。先通读全文，再进入默写 / 默背 / 语音。
        </CardDescription>
        <Button
          className="mt-4"
          size="wide"
          variant="outline"
          onClick={startFull}
        >
          先读全文再背
        </Button>
      </Card>
    </div>
  );
}
