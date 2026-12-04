"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import * as api from "@/data/api";
import { formatDuration } from "@/lib/utils";
import type {
  AppExport,
  ItemMastery,
  ReciteSession,
  SessionKind,
} from "@/types/corpus";

const KIND_LABEL: Record<SessionKind, string> = {
  fresh: "今日新条",
  review: "复习",
  full: "全文",
  scope: "篇章",
};

/** 本课完成度：各条 alignmentRate 平均 */
function sessionCompletionPercent(session: ReciteSession): number {
  const results = session.results ?? [];
  if (results.length === 0) return 0;
  const sum = results.reduce((acc, r) => acc + (r.alignmentRate || 0), 0);
  return Math.round((sum / results.length) * 100);
}

export default function ArchivePage() {
  const [sessions, setSessions] = useState<ReciteSession[]>([]);
  const [mastery, setMastery] = useState<ItemMastery[]>([]);
  const importInputRef = useRef<HTMLInputElement>(null);

  const reload = async () => {
    const settings = await api.getSettings();
    const corpusId = settings.activeCorpusId ?? undefined;
    const [s, m] = await Promise.all([
      api.listSessions(corpusId),
      api.listMastery(corpusId),
    ]);
    setSessions(s);
    setMastery(m);
  };

  useEffect(() => {
    void (async () => {
      try {
        await reload();
      } catch (error) {
        toast.error("读取档案失败");
        throw error;
      }
    })();
  }, []);

  const onExport = async () => {
    const data = await api.exportAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `corpus-recite-export-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const onImport = async (file: File) => {
    try {
      const text = await file.text();
      const json = JSON.parse(text) as AppExport;
      await api.importAll(json);
      await reload();
      toast.success("已导入");
    } catch (error) {
      toast.error("导入失败");
      throw error;
    }
  };

  return (
    <div className="space-y-4 pt-2">
      <h1 className="text-2xl font-bold">档案</h1>

      <Card>
        <CardTitle>按次</CardTitle>
        <CardDescription className="mt-1">
          最近背诵会话 · 点击查看对照结果
        </CardDescription>
        <div className="mt-3 space-y-3">
          {sessions.length === 0 && (
            <p className="text-sm text-muted-foreground">还没有记录</p>
          )}
          {sessions.map((session) => {
            const pct = sessionCompletionPercent(session);
            const total =
              session.itemIds?.length || session.results?.length || 0;
            return (
              <Link
                key={session.id}
                href={`/result?id=${encodeURIComponent(session.id)}`}
                className="block rounded-xl border border-border p-3 transition-colors hover:border-primary hover:bg-soft-primary/40"
              >
                <p className="font-bold">
                  {KIND_LABEL[session.kind] ?? session.kind} ·{" "}
                  {formatDuration(session.durationMs)} · 完成 {pct}%
                </p>
                <p className="text-sm text-muted-foreground">
                  {new Date(session.submittedAt).toLocaleString()} · {total} 条
                  · 完全背会 +{session.newPerfectCount}
                </p>
              </Link>
            );
          })}
        </div>
      </Card>

      <Card>
        <CardTitle>按条</CardTitle>
        <CardDescription className="mt-1">完全背会次数</CardDescription>
        <div className="mt-3 space-y-2">
          {mastery.length === 0 && (
            <p className="text-sm text-muted-foreground">还没有掌握记录</p>
          )}
          {mastery.map((row) => (
            <p key={row.itemId} className="text-sm">
              {row.itemId} · {row.perfectCount} 次 · 打卡{" "}
              {row.checkInDates.length} 天
            </p>
          ))}
        </div>
      </Card>

      <Card>
        <CardTitle>导出 / 导入</CardTitle>
        <CardDescription className="mt-1">
          整库备份，避免清缓存丢进度。
        </CardDescription>
        <div className="mt-3 flex flex-col gap-2">
          <Button
            size="wide"
            variant="secondary"
            onClick={() => void onExport()}
          >
            导出全部数据
          </Button>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void onImport(file);
              e.target.value = "";
            }}
          />
          <Button
            size="wide"
            variant="secondary"
            onClick={() => importInputRef.current?.click()}
          >
            导入全部数据
          </Button>
        </div>
      </Card>
    </div>
  );
}
