import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { LaunchSplash } from "@/components/LaunchSplash";
import { MobileShell } from "@/components/MobileShell";
import { PwaRegister } from "@/components/PwaRegister";
import { ThemeProvider } from "@/theme/ThemeProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "書香",
  description: "本地优先的经典条文背诵应用",
  applicationName: "書香",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: {
    capable: true,
    title: "書香",
    statusBarStyle: "black-translucent",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#c9372c" },
    { media: "(prefers-color-scheme: dark)", color: "#c9372c" },
  ],
};

/**
 * 启动前写入 dark class + CSS 变量，避免 React 水合前闪白。
 * 注意：不要给 html 设置 React className（会冲掉 dark）。
 */
const themeBootScript = `
(function(){
  try {
    var m = localStorage.getItem("corpus-recite:colorMode") || "system";
    var dark = m === "dark" || (m === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    var c = localStorage.getItem("corpus-recite:classic") || "shanghan";
    var r = document.documentElement;
    r.classList.toggle("dark", dark);
    r.dataset.classic = c;
    r.style.colorScheme = dark ? "dark" : "light";
    var classic = {
      neijing: { light:["#187653","#ffffff","#0f4d34","#e8f7ef"], dark:["#42d392","#ffffff","#146344","#0f241c"] },
      shanghan: { light:["#c9372c","#ffffff","#912018","#fdecea"], dark:["#f04438","#ffffff","#912018","#2b1210"] },
      jingui: { light:["#c48a00","#ffffff","#8a6000","#fff6d8"], dark:["#d4a72c","#ffffff","#a87400","#2a220c"] },
      nanjing: { light:["#6d28d9","#ffffff","#4c1d95","#f3e8ff"], dark:["#7c3aed","#ffffff","#5b21b6","#1c1033"] },
      bencao: { light:["#A67C52","#ffffff","#6f5410","#F5EDE3"], dark:["#D2A679","#ffffff","#8B6914","#2a2118"] }
    };
    var base = dark
      ? ["#161616","#e8e8e8","#1e1e1e","#e8e8e8","#2a2a2a","#a3a3a3","#333333","#f97066","#ffb020","#0a0a0a","#0f0f0f"]
      : ["#f7f7f7","#3c3c3c","#ffffff","#3c3c3c","#f0f0f0","#777777","#e5e5e5","#ff4b4b","#ff9600","#cfcfcf","#ececec"];
    var keys = ["--background","--foreground","--card","--card-foreground","--muted","--muted-foreground","--border","--danger","--streak","--secondary-shadow","--body-bg"];
    for (var i=0;i<keys.length;i++) r.style.setProperty(keys[i], base[i]);
    var pack = (classic[c] || classic.shanghan)[dark ? "dark" : "light"];
    r.style.setProperty("--primary", pack[0]);
    r.style.setProperty("--primary-foreground", pack[1]);
    r.style.setProperty("--primary-shadow", pack[2]);
    r.style.setProperty("--soft-primary", pack[3]);
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning data-classic="shanghan">
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        <meta name="mobile-web-app-capable" content="yes" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
      </head>
      <body className="min-h-full antialiased">
        <ThemeProvider>
          <LaunchSplash />
          <MobileShell>{children}</MobileShell>
          <Toaster position="top-center" richColors />
          <PwaRegister />
        </ThemeProvider>
      </body>
    </html>
  );
}
