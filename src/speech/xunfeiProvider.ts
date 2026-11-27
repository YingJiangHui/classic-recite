import type { SpeechProvider } from "@/speech/provider";

/** Placeholder for a future Xunfei-backed provider with the same interface. */
export function createXunfeiProvider(): SpeechProvider {
  return {
    supported: false,
    start() {
      throw new Error("讯飞语音尚未配置。首版请使用浏览器 Web Speech。");
    },
    stop() {},
  };
}
