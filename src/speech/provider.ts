export type SpeechHandlers = {
  /** 实时临时结果（未定稿），用于边说边显示 */
  onInterim?: (text: string) => void;
  /** 定稿片段，交给去重合并 */
  onFinal: (text: string) => void;
  /** 识别错误（权限/网络等），可选提示 */
  onError?: (message: string) => void;
};

export type SpeechProvider = {
  supported: boolean;
  start: (handlers: SpeechHandlers) => void;
  stop: () => void;
};
