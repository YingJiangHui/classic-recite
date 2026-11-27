import type { SpeechProvider } from "@/speech/provider";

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

export function createWebSpeechProvider(): SpeechProvider {
  const Ctor = getRecognitionCtor();
  let recognition: SpeechRecognition | null = null;

  return {
    supported: Boolean(Ctor),
    start(onFinal) {
      if (!Ctor) return;
      recognition?.abort();
      recognition = new Ctor();
      recognition.lang = "zh-CN";
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.onresult = (event: SpeechRecognitionEvent) => {
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          if (result.isFinal) {
            onFinal(result[0]?.transcript ?? "");
          }
        }
      };
      recognition.onerror = () => {
        // leave draft as-is; user can retry
      };
      recognition.start();
    },
    stop() {
      recognition?.stop();
      recognition = null;
    },
  };
}
