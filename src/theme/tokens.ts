import type { ClassicId } from "@/theme/classics";

export type ThemeTokenSet = {
  primary: string;
  primaryForeground: string;
  primaryShadow: string;
  softPrimary: string;
};

export type BaseTokenSet = {
  background: string;
  foreground: string;
  card: string;
  cardForeground: string;
  muted: string;
  mutedForeground: string;
  border: string;
  danger: string;
  streak: string;
  secondaryShadow: string;
  bodyBg: string;
};

export const LIGHT_BASE: BaseTokenSet = {
  background: "#f7f7f7",
  foreground: "#3c3c3c",
  card: "#ffffff",
  cardForeground: "#3c3c3c",
  muted: "#f0f0f0",
  mutedForeground: "#777777",
  border: "#e5e5e5",
  danger: "#ff4b4b",
  streak: "#ff9600",
  secondaryShadow: "#cfcfcf",
  bodyBg: "#ececec",
};

export const DARK_BASE: BaseTokenSet = {
  background: "#161616",
  foreground: "#e8e8e8",
  card: "#1e1e1e",
  cardForeground: "#e8e8e8",
  muted: "#2a2a2a",
  mutedForeground: "#a3a3a3",
  border: "#333333",
  danger: "#f97066",
  streak: "#ffb020",
  secondaryShadow: "#0a0a0a",
  bodyBg: "#0f0f0f",
};

export const CLASSIC_TOKENS: Record<
  ClassicId,
  { light: ThemeTokenSet; dark: ThemeTokenSet }
> = {
  neijing: {
    light: {
      primary: "#187653",
      primaryForeground: "#ffffff",
      primaryShadow: "#0f4d34",
      softPrimary: "#e8f7ef",
    },
    dark: {
      primary: "#42d392",
      primaryForeground: "#ffffff",
      primaryShadow: "#146344",
      softPrimary: "#0f241c",
    },
  },
  shanghan: {
    light: {
      primary: "#c9372c",
      primaryForeground: "#ffffff",
      primaryShadow: "#912018",
      softPrimary: "#fdecea",
    },
    dark: {
      primary: "#f04438",
      primaryForeground: "#ffffff",
      primaryShadow: "#912018",
      softPrimary: "#2b1210",
    },
  },
  jingui: {
    light: {
      primary: "#c48a00",
      primaryForeground: "#ffffff",
      primaryShadow: "#8a6000",
      softPrimary: "#fff6d8",
    },
    dark: {
      primary: "#d4a72c",
      primaryForeground: "#ffffff",
      primaryShadow: "#a87400",
      softPrimary: "#2a220c",
    },
  },
  nanjing: {
    light: {
      primary: "#6d28d9",
      primaryForeground: "#ffffff",
      primaryShadow: "#4c1d95",
      softPrimary: "#f3e8ff",
    },
    dark: {
      primary: "#7c3aed",
      primaryForeground: "#ffffff",
      primaryShadow: "#5b21b6",
      softPrimary: "#1c1033",
    },
  },
  bencao: {
    light: {
      primary: "#A67C52",
      primaryForeground: "#ffffff",
      primaryShadow: "#6f5410",
      softPrimary: "#F5EDE3",
    },
    dark: {
      primary: "#D2A679",
      primaryForeground: "#ffffff",
      primaryShadow: "#8B6914",
      softPrimary: "#2a2118",
    },
  },
};

export function applyThemeCssVars(params: {
  root: HTMLElement;
  classicId: ClassicId;
  dark: boolean;
}) {
  const base = params.dark ? DARK_BASE : LIGHT_BASE;
  const classic =
    CLASSIC_TOKENS[params.classicId][params.dark ? "dark" : "light"];

  const map: Record<string, string> = {
    "--background": base.background,
    "--foreground": base.foreground,
    "--card": base.card,
    "--card-foreground": base.cardForeground,
    "--muted": base.muted,
    "--muted-foreground": base.mutedForeground,
    "--border": base.border,
    "--danger": base.danger,
    "--streak": base.streak,
    "--secondary-shadow": base.secondaryShadow,
    "--body-bg": base.bodyBg,
    "--primary": classic.primary,
    "--primary-foreground": classic.primaryForeground,
    "--primary-shadow": classic.primaryShadow,
    "--soft-primary": classic.softPrimary,
  };

  for (const [key, value] of Object.entries(map)) {
    params.root.style.setProperty(key, value);
  }
}
