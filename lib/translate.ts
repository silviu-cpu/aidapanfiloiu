import english from "./en.json";
import type { Locale } from "./i18n";
import { lookup, type Dictionary } from "./translate-core";

const dictionary: Dictionary = english;

/** Translate display copy; Romanian remains the source language. */
export function translate(lang: Locale, text: string): string {
  return lang === "ro" ? text : lookup(dictionary, text);
}

export function translator(lang: Locale) {
  return (text: string) => translate(lang, text);
}
