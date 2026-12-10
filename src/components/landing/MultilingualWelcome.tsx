"use client";

import { useEffect, useState } from "react";

const WELCOME_GREETINGS = [
  { text: "Welcome", lang: "en", dir: "ltr" },
  { text: "欢迎", lang: "zh", dir: "ltr" },
  { text: "स्वागत है", lang: "hi", dir: "ltr" },
  { text: "Bienvenido", lang: "es", dir: "ltr" },
  { text: "Bienvenue", lang: "fr", dir: "ltr" },
  { text: "مرحباً", lang: "ar", dir: "rtl" },
  { text: "স্বাগতম", lang: "bn", dir: "ltr" },
  { text: "Bem-vindo", lang: "pt", dir: "ltr" },
  { text: "Добро пожаловать", lang: "ru", dir: "ltr" },
  { text: "خوش آمدید", lang: "ur", dir: "rtl" },
] as const;

const HOLD_MS = 4200;

/** A quiet caption under the mark that greets in ten languages, one at a time. */
export function MultilingualWelcome({ className = "" }: { className?: string }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer = 0;
    const schedule = () => {
      timer = window.setTimeout(() => {
        if (!document.hidden) setIndex((i) => (i + 1) % WELCOME_GREETINGS.length);
        schedule();
      }, HOLD_MS);
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <p className={`ls-welcome ${className}`} aria-label="Welcome">
      {WELCOME_GREETINGS.map((g, i) => (
        <span
          key={g.lang}
          lang={g.lang}
          dir={g.dir}
          aria-hidden="true"
          className="ls-welcome-word"
          data-active={i === index ? "true" : undefined}
        >
          {g.text}
        </span>
      ))}
    </p>
  );
}
