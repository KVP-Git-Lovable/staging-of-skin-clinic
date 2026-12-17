import { useEffect } from "react";
import type { BlogTheme } from "./types";

/** Loads the website's own Google Fonts while the preview is open. */
export function useThemeFonts(t?: BlogTheme) {
  useEffect(() => {
    const names = (t?.googleFonts ?? "").split(",").map((x) => x.trim()).filter((x) => /^[A-Za-z][A-Za-z0-9 -]{1,40}$/.test(x));
    if (!names.length) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?${names.map((n) => `family=${encodeURIComponent(n).replace(/%20/g, "+")}:wght@400;500;600`).join("&")}&display=swap`;
    document.head.appendChild(link);
    return () => { link.remove(); };
  }, [t?.googleFonts]);
}
