"use client";

// The theme lives on <html class="dark"> (set early by a script in layout.tsx).
// The label is switched with CSS, so this component needs no React state.
export function ThemeToggle() {
  function toggleTheme() {
    const isNowDark = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem("theme", isNowDark ? "dark" : "light");
    } catch {
      // Storage can be blocked; the theme still changes for this visit.
    }
  }

  return (
    <button
      onClick={toggleTheme}
      aria-label="Toggle light and dark theme"
      className="rounded-md border border-slate-300 px-2.5 py-1 text-sm hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
    >
      <span className="dark:hidden">☾ Dark</span>
      <span className="hidden dark:inline">☀ Light</span>
    </button>
  );
}
