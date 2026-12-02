import type { SpeechHandlers, SpeechProvider } from "@/speech/provider";

type RecognitionCtor = new () => SpeechRecognition;

function getRecognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as Window &
    typeof globalThis & {
      webkitSpeechRecognition?: RecognitionCtor;
      SpeechRecognition?: RecognitionCtor;
    };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function errorMessage(code: string): string {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "麦克风权限被拒绝，请在浏览器设置中允许";
    case "audio-capture":
      return "找不到麦克风";
    case "network":
      return "语音识别需要网络（浏览器引擎）";
    case "no-speech":
      return "没有听到语音，请重试";
    case "aborted":
      return "";
    default:
      return `语音识别出错：${code}`;
  }
}

/**
 * Web Speech：边说边出 interim；final 交给业务去重。
 * 停止时若只有 interim 未定稿，会 flush 成 final，避免「停了没字」。
 * continuous 会话被浏览器静默结束后，在仍监听时自动重启。
 */
export function createWebSpeechProvider(): SpeechProvider {
  const Ctor = getRecognitionCtor();
  let recognition: SpeechRecognition | null = null;
  let listening = false;
  let lastInterim = "";
  let handlers: SpeechHandlers | null = null;
  let restarting = false;

  const flushInterimAsFinal = () => {
    const text = lastInterim.trim();
    lastInterim = "";
    handlers?.onInterim?.("");
    if (text) handlers?.onFinal(text);
  };

  const bind = (instance: SpeechRecognition) => {
    instance.lang = "zh-CN";
    instance.continuous = true;
    instance.interimResults = true;

    instance.onresult = (event: SpeechRecognitionEvent) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const piece = result[0]?.transcript ?? "";
        if (result.isFinal) {
          lastInterim = "";
          handlers?.onInterim?.("");
          if (piece.trim()) handlers?.onFinal(piece);
        } else {
          interim += piece;
        }
      }
      if (interim) {
        lastInterim = interim;
        handlers?.onInterim?.(interim);
      }
    };

    instance.onerror = (event: SpeechRecognitionErrorEvent) => {
      const msg = errorMessage(event.error);
      // no-speech / aborted：连续模式下常见，不打断；其余提示
      if (event.error === "no-speech" || event.error === "aborted") return;
      if (msg) handlers?.onError?.(msg);
      if (
        event.error === "not-allowed" ||
        event.error === "service-not-allowed"
      ) {
        listening = false;
      }
    };

    instance.onend = () => {
      recognition = null;
      if (!listening) {
        flushInterimAsFinal();
        return;
      }
      // 浏览器常在停顿后自行结束，保持「识别中」则重启
      if (restarting) return;
      restarting = true;
      window.setTimeout(() => {
        restarting = false;
        if (!listening || !Ctor || !handlers) return;
        try {
          const next = new Ctor();
          recognition = next;
          bind(next);
          next.start();
        } catch {
          listening = false;
          flushInterimAsFinal();
          handlers?.onError?.("语音识别已中断，请重新开始");
        }
      }, 160);
    };
  };

  return {
    supported: Boolean(Ctor),
    start(nextHandlers) {
      if (!Ctor) return;
      handlers = nextHandlers;
      listening = true;
      lastInterim = "";
      restarting = false;
      try {
        recognition?.abort();
      } catch {
        /* ignore */
      }
      recognition = new Ctor();
      bind(recognition);
      try {
        recognition.start();
      } catch {
        listening = false;
        handlers.onError?.("无法启动语音识别");
      }
    },
    stop() {
      listening = false;
      // 先落 interim，再 stop；onend 里若已清空则不会重复合并
      flushInterimAsFinal();
      try {
        recognition?.stop();
      } catch {
        /* ignore */
      }
    },
  };
}
