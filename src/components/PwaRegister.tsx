"use client";

import { useEffect } from "react";

/** 注册 Service Worker，使「添加到主屏幕」具备独立 App 体验 */
export function PwaRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;
    // 开发态不注册，避免旧壳缓存导致首屏长时间「加载中」或错乱
    if (process.env.NODE_ENV === "development") {
      void navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((reg) => reg.unregister())))
        .catch(() => undefined);
      return;
    }
    // 仅 https / localhost（生产预览）
    const ok =
      window.location.protocol === "https:" ||
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";
    if (!ok) return;

    void navigator.serviceWorker.register("/sw.js").catch((error) => {
      console.warn("[pwa] service worker register failed", error);
    });
  }, []);

  return null;
}
