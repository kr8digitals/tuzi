import { useCallback, useEffect, useState } from "react";

const KEY = "theme";

// Light/dark preference kept on this device. Read after mount so server and first render match.
export function useTheme() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);
  const toggle = useCallback((next: boolean) => {
    document.documentElement.classList.toggle("dark", next);
    window.localStorage.setItem(KEY, next ? "dark" : "light");
    setDark(next);
  }, []);
  return { dark, toggle };
}

export function applyStoredTheme() {
  const stored = window.localStorage.getItem(KEY);
  document.documentElement.classList.toggle("dark", stored === "dark");
}
