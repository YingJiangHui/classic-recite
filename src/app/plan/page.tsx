"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** 旧「计划」入口并入记忆模块。 */
export default function PlanRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/memory");
  }, [router]);
  return <p className="pt-8 text-center text-muted-foreground">正在打开记忆…</p>;
}
