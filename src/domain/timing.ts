export type TimerSnapshot = {
  elapsedMs: number;
  running: boolean;
};

export function createTimer(options?: { initialElapsedMs?: number }) {
  let elapsedMs = Math.max(0, options?.initialElapsedMs ?? 0);
  let running = false;
  let startedAt: number | null = null;

  const tick = () => {
    if (running && startedAt != null) {
      elapsedMs += Date.now() - startedAt;
      startedAt = Date.now();
    }
  };

  return {
    start() {
      if (running) return;
      running = true;
      startedAt = Date.now();
    },
    pause() {
      tick();
      running = false;
      startedAt = null;
    },
    resume() {
      if (running) return;
      running = true;
      startedAt = Date.now();
    },
    /** 重背等场景重置已用时（暂停后再设） */
    reset(elapsed = 0) {
      running = false;
      startedAt = null;
      elapsedMs = Math.max(0, elapsed);
    },
    stop(): number {
      tick();
      running = false;
      startedAt = null;
      return elapsedMs;
    },
    snapshot(): TimerSnapshot {
      tick();
      return { elapsedMs, running };
    },
  };
}
