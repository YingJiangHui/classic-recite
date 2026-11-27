export type SpeechFinalHandler = (text: string) => void;

export type SpeechProvider = {
  supported: boolean;
  start: (onFinal: SpeechFinalHandler) => void;
  stop: () => void;
};
