"use client";

import { useEffect, useState } from "react";

/** 进入应用过渡层：红底 + 图标 + 底部白字「書香」 */
export function LaunchSplash() {
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setFading(true), 280);
    const hideTimer = window.setTimeout(() => setVisible(false), 520);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      aria-hidden
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-5 bg-[#c9372c] transition-opacity duration-200"
      style={{ opacity: fading ? 0 : 1 }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/icons/icon-192.png"
        alt=""
        width={96}
        height={96}
        className="rounded-[22%] shadow-lg"
      />
      <p className="m-0 text-lg font-bold tracking-[0.35em] text-white">書香</p>
    </div>
  );
}
