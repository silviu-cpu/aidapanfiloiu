/** Un dicționar „text în română” → „traducere”. */
export type Dictionary = Record<string, string>;

/**
 * Caută traducerea unui text într-un dicționar. Fără dicționar (pagina în română) sau fără
 * traducere, textul rămâne cel original.
 * E separat de `translate.ts` ca să nu tragă `en.json` în JavaScript-ul trimis browserului.
 */
export function lookup(dictionary: Dictionary | null | undefined, text: string): string {
  if (!dictionary) return text;
  return dictionary[text.replace(/\s+/g, " ").trim()] ?? text;
}
