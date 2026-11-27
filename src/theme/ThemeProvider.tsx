"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import * as api from "@/data/api";
import {
  CLASSIC_IDS,
  CLASSIC_STORAGE_KEY,
  COLOR_MODE_STORAGE_KEY,
  classicIdFromCorpusId,
  DEFAULT_CLASSIC_ID,
  DEFAULT_COLOR_MODE,
  isColorMode,
  resolveDark,
  type ClassicId,
  type ColorMode,
} from "@/theme/classics";
import { applyThemeCssVars } from "@/theme/tokens";

type ThemeContextValue = {
  colorMode: ColorMode;
  classicId: ClassicId;
  isDark: boolean;
  setColorMode: (mode: ColorMode) => Promise<void>;
  setClassicId: (id: ClassicId) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readStoredColorMode(): ColorMode {
  if (typeof window === "undefined") return DEFAULT_COLOR_MODE;
  try {
    const raw = localStorage.getItem(COLOR_MODE_STORAGE_KEY);
    return isColorMode(raw) ? raw : DEFAULT_COLOR_MODE;
  } catch {
    return DEFAULT_COLOR_MODE;
  }
}

function isClassicId(value: unknown): value is ClassicId {
  return (
    typeof value === "string" &&
    (CLASSIC_IDS as readonly string[]).includes(value)
  );
}

function readStoredClassic(): ClassicId {
  if (typeof window === "undefined") return DEFAULT_CLASSIC_ID;
  try {
    const raw = localStorage.getItem(CLASSIC_STORAGE_KEY);
    if (isClassicId(raw)) return raw;
  } catch {
    /* ignore */
  }
  return DEFAULT_CLASSIC_ID;
}

function readPrefersDark(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function applyDomTheme(params: {
  colorMode: ColorMode;
  classicId: ClassicId;
  prefersDark: boolean;
}) {
  const root = document.documentElement;
  const dark = resolveDark(params.colorMode, params.prefersDark);
  root.classList.toggle("dark", dark);
  root.dataset.classic = params.classicId;
  applyThemeCssVars({ root, classicId: params.classicId, dark });
  root.style.colorScheme = dark ? "dark" : "light";

  try {
    localStorage.setItem(COLOR_MODE_STORAGE_KEY, params.colorMode);
    localStorage.setItem(CLASSIC_STORAGE_KEY, params.classicId);
  } catch {
    /* ignore */
  }

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute(
      "content",
      getComputedStyle(root).getPropertyValue("--primary").trim() ||
        (dark ? "#f04438" : "#c9372c"),
    );
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [colorMode, setColorModeState] =
    useState<ColorMode>(readStoredColorMode);
  const [classicId, setClassicIdState] = useState<ClassicId>(readStoredClassic);
  const [prefersDark, setPrefersDark] = useState(readPrefersDark);

  useLayoutEffect(() => {
    applyDomTheme({ colorMode, classicId, prefersDark });
  }, [colorMode, classicId, prefersDark]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setPrefersDark(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const settings = await api.getSettings();
      if (cancelled) return;
      const mode = isColorMode(settings.colorMode)
        ? settings.colorMode
        : DEFAULT_COLOR_MODE;
      setColorModeState(mode);
      setClassicIdState(classicIdFromCorpusId(settings.activeCorpusId));
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const setColorMode = useCallback(
    async (mode: ColorMode) => {
      setColorModeState(mode);
      applyDomTheme({
        colorMode: mode,
        classicId,
        prefersDark: readPrefersDark(),
      });
      const settings = await api.getSettings();
      await api.saveSettings({ ...settings, colorMode: mode });
    },
    [classicId],
  );

  const setClassicId = useCallback(
    (id: ClassicId) => {
      setClassicIdState(id);
      applyDomTheme({
        colorMode,
        classicId: id,
        prefersDark: readPrefersDark(),
      });
    },
    [colorMode],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      colorMode,
      classicId,
      isDark: resolveDark(colorMode, prefersDark),
      setColorMode,
      setClassicId,
    }),
    [colorMode, classicId, prefersDark, setColorMode, setClassicId],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return ctx;
}
