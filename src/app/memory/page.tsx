"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Flame } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import * as api from "@/data/api";
import {
  clampDailyCount,
  resolvePracticeConfig,
} from "@/domain/practiceConfig";
import {
  isChapterDailyReviewCorpus,
  resolveWeeklyReviewWeekday,
  WEEKDAY_LABELS,
} from "@/domain/chapterDailyReview";
import {
  countMasteredItems,
  DIVISION_MODE_LABEL,
  DIVISION_MODES,
  getFreshItems,
  OMIT_MASTERED_STREAK_OPTIONS,
  type OmitMasteredStreakDays,
  resolveDivisionModeForCorpus,
  sumPerfectCount,
} from "@/domain/schedule";
import { formatDuration } from "@/lib/utils";
import {
  CLASSIC_IDS,
  CLASSIC_LABEL,
  COLOR_MODES,
  type ColorMode,
} from "@/theme/classics";
import { useTheme } from "@/theme/ThemeProvider";
import { CLASSIC_TOKENS } from "@/theme/tokens";
import type {
  Corpus,
  DivisionMode,
  ItemMastery,
  ScheduleState,
  Settings,
} from "@/types/corpus";

const COLOR_MODE_LABEL: Record<ColorMode, string> = {
  light: "浅色",
  dark: "暗夜",
  system: "跟随系统",
};

export default function MemoryPage() {
  const { colorMode, classicId, setColorMode, setClassicId } = useTheme();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [corpus, setCorpus] = useState<Corpus | null>(null);
  const [schedule, setSchedule] = useState<ScheduleState | null>(null);
  const [mastery, setMastery] = useState<ItemMastery[]>([]);
  const [duration, setDuration] = useState(0);
  const [customDaily, setCustomDaily] = useState("");

  const reload = async () => {
    const s = await api.getSettings();
    setSettings(s);
    if (!s.activeCorpusId) {
      setCorpus(null);
      setSchedule(null);
      setMastery([]);
      setDuration(0);
      return;
    }
    const [c, sch, m, sessions] = await Promise.all([
      api.getCorpus(s.activeCorpusId),
      api.getSchedule(s.activeCorpusId),
      api.listMastery(s.activeCorpusId),
      api.listSessions(s.activeCorpusId),
    ]);
    setCorpus(c ?? null);
    setSchedule(sch);
    setMastery(m);
    setDuration(sessions.reduce((sum, x) => sum + x.durationMs, 0));
  };

  useEffect(() => {
    void (async () => {
      try {
        await reload();
      } catch (error) {
        toast.error("读取记忆数据失败");
        throw error;
      }
    })();
  }, []);

  const saveDaily = async (rawCount: number) => {
    if (!settings || !corpus) return;
    const practice = resolvePracticeConfig(corpus);
    const dailyNewCount = clampDailyCount(rawCount, practice);
    const next: Settings = {
      ...settings,
      dailyNewCount,
      dailyNewCountByCorpus: {
        ...(settings.dailyNewCountByCorpus ?? {}),
        [corpus.id]: dailyNewCount,
      },
    };
    await api.saveSettings(next);
    setSettings(next);
    setCustomDaily("");
    toast.success(`已保存每天 ${dailyNewCount} ${practice.unitLabel}`);
  };

  const saveDivisionMode = async (mode: DivisionMode) => {
    if (!settings || !corpus) return;
    const next: Settings = {
      ...settings,
      divisionMode: mode,
      divisionModeByCorpus: {
        ...(settings.divisionModeByCorpus ?? {}),
        [corpus.id]: mode,
      },
    };
    await api.saveSettings(next);
    setSettings(next);
    toast.success(`划分方式：${DIVISION_MODE_LABEL[mode]}`);
  };

  const saveWeeklyReviewWeekday = async (weekday: number) => {
    if (!settings) return;
    const next: Settings = {
      ...settings,
      weeklyReviewWeekday: weekday,
    };
    await api.saveSettings(next);
    setSettings(next);
    toast.success(`周复习日：${WEEKDAY_LABELS[weekday]}`);
  };

  const saveOmitStreakDays = async (days: OmitMasteredStreakDays) => {
    if (!settings) return;
    const next: Settings = {
      ...settings,
      omitMasteredStreakDays: days,
    };
    await api.saveSettings(next);
    setSettings(next);
    toast.success(`连续全对 ${days} 日可省略`);
  };

  if (!settings) {
    return <p className="pt-8 text-center text-muted-foreground">加载中…</p>;
  }

  const divisionMode = resolveDivisionModeForCorpus(
    settings,
    corpus?.id ?? settings.activeCorpusId,
  );
  const fresh =
    corpus && schedule ? getFreshItems({ corpus, schedule, settings }) : [];
  const mastered = mastery
    .filter((m) => m.perfectCount > 0)
    .sort((a, b) => b.perfectCount - a.perfectCount);
  const unfinished = mastery.filter((m) => m.perfectCount === 0);
  const unitLabel = corpus ? resolvePracticeConfig(corpus).unitLabel : "条";

  return (
    <div className="space-y-4 pt-2">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-muted-foreground">记忆模块</p>
          <h1 className="text-2xl font-bold">记忆</h1>
        </div>
        {schedule && (
          <div className="flex items-center gap-1 rounded-2xl border-2 border-border bg-card px-3 py-2 font-bold text-streak">
            <Flame className="h-5 w-5" />
            {schedule.streak}
          </div>
        )}
      </div>

      {corpus ? (
        <>
          <Card>
            <CardTitle>划分方式</CardTitle>
            <CardDescription className="mt-1">
              按当前语料「{corpus.title}
              」选题。顺序全书按序；篇章可先选篇，未选则从头按序，条辩仍按条。
            </CardDescription>
            <div className="mt-3 flex flex-wrap gap-2">
              {DIVISION_MODES.map((mode) => (
                <Button
                  key={mode}
                  variant={divisionMode === mode ? "default" : "secondary"}
                  onClick={() => void saveDivisionMode(mode)}
                >
                  {DIVISION_MODE_LABEL[mode]}
                </Button>
              ))}
              <Button variant="secondary" disabled>
                标签
              </Button>
            </div>
          </Card>

          <Card>
            <CardTitle>每天记忆量（{unitLabel}）</CardTitle>
            <CardDescription className="mt-1">
              按当前语料「{corpus.title}」配置
              {divisionMode === "chapter" ? "；篇章模式下在所选篇内取量" : ""}
              。未背到的会顺延。
            </CardDescription>
            <div className="mt-3 flex flex-wrap gap-2">
              {resolvePracticeConfig(corpus).dailyCountOptions.map((n) => (
                <Button
                  key={n}
                  variant={
                    settings.dailyNewCount === n ? "default" : "secondary"
                  }
                  onClick={() => void saveDaily(n)}
                >
                  {n}
                </Button>
              ))}
            </div>
            {resolvePracticeConfig(corpus).allowCustomDailyCount !== false ? (
              <div className="mt-3 flex gap-2">
                <input
                  type="number"
                  min={1}
                  inputMode="numeric"
                  placeholder="自定义"
                  value={customDaily}
                  onChange={(e) => setCustomDaily(e.target.value)}
                  className="min-h-11 flex-1 rounded-2xl border-2 border-border bg-card px-3 text-base font-bold text-foreground outline-none focus:border-primary"
                />
                <Button
                  variant="secondary"
                  disabled={!customDaily.trim()}
                  onClick={() => {
                    const n = Number(customDaily);
                    if (!Number.isInteger(n) || n <= 0) {
                      toast.message("请输入正整数");
                      return;
                    }
                    void saveDaily(n);
                  }}
                >
                  确定
                </Button>
              </div>
            ) : null}
          </Card>

          <Card>
            <CardTitle>连续全对可省略</CardTitle>
            <CardDescription className="mt-1">
              本课从首条起，连续若干条各自达到 N
              个「默写/语音全对日」时可折叠省略（日历日可不连续；同日以最后一次为准）。最少
              3 日。
            </CardDescription>
            <div className="mt-3 flex flex-wrap gap-2">
              {OMIT_MASTERED_STREAK_OPTIONS.map((n) => (
                <Button
                  key={n}
                  variant={
                    settings.omitMasteredStreakDays === n
                      ? "default"
                      : "secondary"
                  }
                  onClick={() => void saveOmitStreakDays(n)}
                >
                  {n} 日
                </Button>
              ))}
            </div>
          </Card>

          {isChapterDailyReviewCorpus(corpus.id) ? (
            <Card>
              <CardTitle>周复习日</CardTitle>
              <CardDescription className="mt-1">
                伤寒 /
                金匮：当天只复习历史已学篇与当前篇已学条，不背新；未完成会持续提醒。默认周日。
              </CardDescription>
              <div className="mt-3 flex flex-wrap gap-2">
                {WEEKDAY_LABELS.map((label, weekday) => (
                  <Button
                    key={label}
                    variant={
                      resolveWeeklyReviewWeekday(settings) === weekday
                        ? "default"
                        : "secondary"
                    }
                    onClick={() => void saveWeeklyReviewWeekday(weekday)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </Card>
          ) : null}
        </>
      ) : null}

      <Card>
        <CardTitle>外观</CardTitle>
        <CardDescription className="mt-1">
          浅色 / 暗夜；主色按经典切换（当前 {CLASSIC_LABEL[classicId]}）。
        </CardDescription>
        <div className="mt-3 flex flex-wrap gap-2">
          {COLOR_MODES.map((mode) => (
            <Button
              key={mode}
              variant={colorMode === mode ? "default" : "secondary"}
              onClick={() => {
                void (async () => {
                  await setColorMode(mode);
                  toast.success(`已切换为${COLOR_MODE_LABEL[mode]}`);
                })();
              }}
            >
              {COLOR_MODE_LABEL[mode]}
            </Button>
          ))}
        </div>
        <p className="mt-4 text-xs font-bold text-muted-foreground">经典主色</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {CLASSIC_IDS.map((id) => (
            <Button
              key={id}
              variant={classicId === id ? "default" : "secondary"}
              onClick={() => {
                setClassicId(id);
                toast.success(`主题色：${CLASSIC_LABEL[id]}`);
              }}
            >
              <span
                className="mr-1 inline-block h-3 w-3 rounded-full border border-border"
                style={{ background: CLASSIC_TOKENS[id].light.primary }}
              />
              {CLASSIC_LABEL[id]}
            </Button>
          ))}
        </div>
      </Card>

      {!corpus || !schedule ? (
        <Card>
          <CardTitle>语料加载中或失败</CardTitle>
          <CardDescription className="mt-1">
            伤寒论、素问等语料随应用内置。若长时间未出现，请刷新页面。
          </CardDescription>
          <Button
            className="mt-4"
            size="wide"
            variant="secondary"
            onClick={() => window.location.reload()}
          >
            刷新
          </Button>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Card className="py-3">
              <p className="text-xs text-muted-foreground">完全背会次数</p>
              <p className="text-xl font-bold">
                {sumPerfectCount(mastery, corpus.id)}
              </p>
            </Card>
            <Card className="py-3">
              <p className="text-xs text-muted-foreground">累计用时</p>
              <p className="text-xl font-bold">{formatDuration(duration)}</p>
            </Card>
            <Card className="col-span-2 py-3">
              <p className="text-xs text-muted-foreground">至少背会过一次</p>
              <p className="text-xl font-bold">
                {countMasteredItems(mastery, corpus.id)} / {corpus.items.length}
              </p>
            </Card>
          </div>

          <Card>
            <CardTitle>
              {divisionMode === "chapter" ? "顺延与指针" : "今日队列"}
            </CardTitle>
            <CardDescription className="mt-1">
              顺延中 {schedule.pendingItemIds.length} {unitLabel} · 指针{" "}
              {schedule.nextItemIndex}
              {divisionMode === "chapter"
                ? "（篇章模式请到背诵页选篇取课）"
                : ""}
            </CardDescription>
            <div className="mt-3 space-y-1 text-sm">
              {divisionMode === "chapter" ? (
                schedule.pendingItemIds.length === 0 ? (
                  <p className="text-muted-foreground">暂无顺延条目</p>
                ) : (
                  schedule.pendingItemIds.slice(0, 20).map((id) => {
                    const item = corpus.items.find((it) => it.id === id);
                    return (
                      <p key={id}>
                        #{item?.no ?? id}
                        {item?.chapter ? ` · ${item.chapter}` : ""}
                        （顺延）
                      </p>
                    );
                  })
                )
              ) : fresh.length === 0 ? (
                <p className="text-muted-foreground">今日新条额度已完成</p>
              ) : (
                fresh.map((item) => (
                  <p key={item.id}>
                    #{item.no ?? item.id}
                    {item.chapter ? ` · ${item.chapter}` : ""}
                    {schedule.pendingItemIds.includes(item.id)
                      ? "（顺延）"
                      : ""}
                  </p>
                ))
              )}
            </div>
            <Button asChild className="mt-4" size="wide">
              <Link href="/">去背诵</Link>
            </Button>
          </Card>

          <Card>
            <CardTitle>毕业墙</CardTitle>
            <CardDescription className="mt-1">
              完全背会过至少一次的条文。
            </CardDescription>
            <div className="mt-3 space-y-2">
              {mastered.length === 0 ? (
                <p className="text-sm text-muted-foreground">还没有毕业条文</p>
              ) : (
                mastered.map((m) => {
                  const item = corpus.items.find((it) => it.id === m.itemId);
                  return (
                    <p key={m.itemId} className="text-sm">
                      #{item?.no ?? m.itemId} · 完全背会 {m.perfectCount} 次
                    </p>
                  );
                })
              )}
            </div>
          </Card>

          <Card>
            <CardTitle>尚未完全背会</CardTitle>
            <CardDescription className="mt-1">
              已打过卡、但还没零提示全对的条文。
            </CardDescription>
            <div className="mt-3 space-y-2">
              {unfinished.length === 0 ? (
                <p className="text-sm text-muted-foreground">暂无</p>
              ) : (
                unfinished.slice(0, 30).map((m) => {
                  const item = corpus.items.find((it) => it.id === m.itemId);
                  return (
                    <p key={m.itemId} className="text-sm text-muted-foreground">
                      #{item?.no ?? m.itemId} · 已打卡 {m.checkInDates.length}{" "}
                      天
                    </p>
                  );
                })
              )}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
