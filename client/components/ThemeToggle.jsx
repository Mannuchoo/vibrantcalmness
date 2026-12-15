"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export default function ThemeToggle({ className }) {
  const [isDarkTheme, setIsDarkTheme] = useState(false);

  useEffect(() => {
    setIsDarkTheme(document.documentElement.dataset.theme === "dark");
  }, []);

  const toggleTheme = () => {
    const nextTheme = isDarkTheme ? "light" : "dark";
    document.documentElement.dataset.theme = nextTheme;
    setIsDarkTheme(nextTheme === "dark");
    try {
      window.localStorage.setItem("vibrantcalmness-theme", nextTheme);
    } catch (error) {
      console.error("Unable to save theme preference.", error);
    }
  };

  return (
    <button
      type="button"
      className={className}
      onClick={toggleTheme}
      aria-label="Switch theme"
      aria-pressed={isDarkTheme}
      title="Switch theme"
    >
      {isDarkTheme ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
    </button>
  );
}
