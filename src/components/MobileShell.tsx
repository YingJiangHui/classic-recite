"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Brain, FolderOpen, Mic } from "lucide-react";
import { cn } from "@/lib/utils";

const tabs = [
  { href: "/", label: "背诵", icon: Mic },
  { href: "/memory", label: "记忆", icon: Brain },
  { href: "/archive", label: "档案", icon: FolderOpen },
  { href: "/corpus", label: "语料", icon: BookOpen },
];

export function MobileShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const hideTab =
    pathname.startsWith("/recite") ||
    pathname.startsWith("/review") ||
    pathname.startsWith("/result") ||
    pathname.startsWith("/chapter");

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-background text-foreground">
      <main
        className={cn(
          "flex-1 overflow-y-auto px-4 pt-[max(1rem,env(safe-area-inset-top))]",
          hideTab
            ? "pb-[max(1rem,env(safe-area-inset-bottom))]"
            : "pb-[calc(4.5rem+env(safe-area-inset-bottom))]",
        )}
      >
        {children}
      </main>
      {!hideTab && (
        <nav className="fixed bottom-0 left-1/2 z-40 w-full max-w-md -translate-x-1/2 border-t border-border bg-card pb-[env(safe-area-inset-bottom)]">
          <ul className="grid grid-cols-4">
            {tabs.map((tab) => {
              const active =
                tab.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(tab.href);
              const Icon = tab.icon;
              return (
                <li key={tab.href}>
                  <Link
                    href={tab.href}
                    className={cn(
                      "flex min-h-14 flex-col items-center justify-center gap-1 text-xs font-bold",
                      active ? "text-primary" : "text-muted-foreground",
                    )}
                  >
                    <Icon className="h-5 w-5" />
                    {tab.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </div>
  );
}
