// Hängt die Methoden einer Mixin-Klasse an eine Zielklasse (Prototype).
// So lässt sich SmileyGame auf mehrere Dateien verteilen, ohne dass sich
// `this` oder irgendein Aufruf ändert.
export function applyMixin(
  Target: { prototype: object },
  Mixin: { prototype: object },
): void {
  for (const name of Object.getOwnPropertyNames(Mixin.prototype)) {
    if (name === "constructor") continue;
    Object.defineProperty(
      Target.prototype,
      name,
      Object.getOwnPropertyDescriptor(Mixin.prototype, name)!,
    );
  }
}
