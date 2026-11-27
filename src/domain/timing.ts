export type TimerSnapshot = {
  elapsedMs: number;
  running: boolean;
};

export function createTimer() {
  let elapsedMs = 0;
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
