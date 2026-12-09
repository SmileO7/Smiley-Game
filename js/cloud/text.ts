// Kleine Helfer für Texte, die von Spielern kommen oder in die Datenbank gehen.

/** Spielernamen, Gildennamen und Texte kommen von anderen Spielern: nie als HTML einfügen. */
export function escapeHtml(value: unknown): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Schlüssel einer Gilde in der Datenbank. Firebase-Schlüssel dürfen kein
 * `. $ # [ ] /` enthalten; wir erlauben nur Buchstaben, Ziffern, `_` und `-`.
 * Muss zu den Regeln in database.rules.json passen (höchstens 20 Zeichen).
 */
export function toGuildKey(name: string): string {
  return name
    .trim()
    .replace(/\s+/g, "_")
    .replace(/[^\p{L}\p{N}_-]/gu, "")
    .slice(0, 20);
}
