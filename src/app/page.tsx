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
  countMasteredItems,
  getFreshItems,
  getReviewItems,
  resolveDailyNewCountForCorpus,
  sumPerfectCount,
} from "@/domain/schedule";
import { formatDuration } from "@/lib/utils";
import { setActiveRecite } from "@/lib/sessionDraft";
import type {
  Corpus,
  ItemMastery,
  ScheduleState,
  Settings,
} from "@/types/corpus";

type ReviewRange = "1" | "2" | "3" | "7" | "all";

export default function TodayPage() {
  const router = useRouter();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [corpus, setCorpus] = useState<Corpus | null>(null);
  const [schedule, setSchedule] = useState<ScheduleState | null>(null);
  const [mastery, setMastery] = useState<ItemMastery[]>([]);
  const [sessionsDuration, setSessionsDuration] = useState(0);
  const [reviewRange, setReviewRange] = useState<ReviewRange>("2");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      try {
        const s = await api.getSettings();
        if (!s.activeCorpusId) {
          setSettings(s);
          setLoading(false);
          return;
        }
        const [c, sch, m, sessions] = await Promise.all([
          api.getCorpus(s.activeCorpusId),
          api.getSchedule(s.activeCorpusId),
          api.listMastery(s.activeCorpusId),
          api.listSessions(s.activeCorpusId),
        ]);
        let nextSettings = s;
        if (c) {
          const practice = resolvePracticeConfig(c);
          const dailyNewCount = clampDailyCount(
            resolveDailyNewCountForCorpus(s, c.id, practice.dailyCountDefault),
            practice,
          );
          if (dailyNewCount !== s.dailyNewCount) {
            nextSettings = {
              ...s,
              dailyNewCount,
              dailyNewCountByCorpus: {
                ...(s.dailyNewCountByCorpus ?? {}),
                [c.id]: dailyNewCount,
              },
            };
            await api.saveSettings(nextSettings);
          }
        }
        setSettings(nextSettings);
        setCorpus(c ?? null);
        setSchedule(sch);
        setMastery(m);
        setSessionsDuration(sessions.reduce((sum, x) => sum + x.durationMs, 0));
      } catch (error) {
        toast.error("读取本地数据失败");
        throw error;
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const freshItems = useMemo(() => {
    if (!corpus || !schedule || !settings) return [];
    return getFreshItems({ corpus, schedule, settings });
  }, [corpus, schedule, settings]);

  const reviewItems = useMemo(() => {
    if (!corpus) return [];
    return getReviewItems({ corpus, mastery, range: reviewRange });
  }, [corpus, mastery, reviewRange]);

  const startFresh = () => {
    if (!corpus || freshItems.length === 0) {
      toast.message("今天没有新条可背");
      return;
    }
    setActiveRecite({
      corpusId: corpus.id,
      kind: "fresh",
      mode: "write",
      items: freshItems,
    });
    router.push("/review");
  };

  const openReview = () => {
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
    });
    router.push("/review");
  };

  const startFull = () => {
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
  };

  if (loading) {
    return <p className="pt-8 text-center text-muted-foreground">加载中…</p>;
  }

  if (!settings?.activeCorpusId || !corpus || !schedule) {
    return (
      <div className="space-y-4 pt-6">
        <p className="text-sm text-muted-foreground">背诵模块</p>
        <h1 className="text-2xl font-bold">背诵</h1>
        <Card>
          <CardTitle>语料加载中或失败</CardTitle>
          <CardDescription className="mt-2">
            伤寒论、素问等语料随应用内置。若长时间未出现，请刷新页面。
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

      <Card>
        <CardTitle>今日新条</CardTitle>
        <CardDescription className="mt-1">
          每天 {settings.dailyNewCount}{" "}
          {resolvePracticeConfig(corpus).unitLabel}
          ；未背到的会留到下次篇首。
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
          disabled={freshItems.length === 0}
          onClick={startFresh}
        >
          先读再背
        </Button>
      </Card>

      <Card>
        <CardTitle>复习</CardTitle>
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
              {range === "all" ? "全文复习" : `近${range}日`}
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

      <Card>
        <CardTitle>篇章练习</CardTitle>
        <CardDescription className="mt-1">
          按篇开练 · 不占今日进度。如太阴病篇集中练。
        </CardDescription>
        <Button
          className="mt-4"
          size="wide"
          variant="secondary"
          onClick={() => router.push("/chapter")}
        >
          选择篇章
        </Button>
      </Card>

      <Card>
        <CardTitle>全文背诵</CardTitle>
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
