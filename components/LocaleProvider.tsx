"use client";

import { createContext, useContext, type ReactNode } from "react";
import { type Locale, localePath } from "@/lib/i18n";
import { lookup, type Dictionary } from "@/lib/translate-core";

/*
 * Dicționarul de traduceri NU e importat aici: astfel paginile în română nu descarcă deloc
 * cei ~90 KB din en.json. Pe paginile în engleză îl primește ca prop din layout (server).
 */
const LocaleContext = createContext<{ lang: Locale; dictionary: Dictionary | null }>({ lang: "ro", dictionary: null });

export function LocaleProvider({ lang, dictionary = null, children }: { lang: Locale; dictionary?: Dictionary | null; children: ReactNode }) {
  return <LocaleContext.Provider value={{ lang, dictionary }}>{children}</LocaleContext.Provider>;
}

export function useTranslation() {
  const { lang, dictionary } = useContext(LocaleContext);
  return {
    lang,
    t: (text: string) => (lang === "ro" ? text : lookup(dictionary, text)),
    path: (href: string) => localePath(lang, href),
  };
}
