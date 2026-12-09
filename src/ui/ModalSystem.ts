// js/systems/ModalSystem.js

export class ModalSystem {
  game: unknown;
  activeModals: Set<string>;

  constructor(game: unknown) {
    this.game = game;
    this.activeModals = new Set();

    this.handleKeyDown = this.handleKeyDown.bind(this);
  }

  init(): void {
    document.addEventListener("keydown", this.handleKeyDown);
  }

  open(id: string): void {
    const modal = document.getElementById(id);
    if (!modal) {
      console.warn(`Modal nicht gefunden: ${id}`);
      return;
    }
    modal.classList.add("is-open");
    this.activeModals.add(id);
  }

  close(id: string): void {
    const modal = document.getElementById(id);
    if (!modal) return;

    modal.classList.remove("is-open");
    this.activeModals.delete(id);
    // Schwebende Tooltips hängen an <body> und bekommen sonst kein mouseleave mehr
    const tooltip = document.getElementById("prestige-tooltip-modal");
    if (tooltip) tooltip.style.display = "none";
  }

  closeTop(): void {
    const lastModal = [...this.activeModals].at(-1);
    if (lastModal) this.close(lastModal);
  }

  closeAll(): void {
    for (const id of this.activeModals) {
      this.close(id);
    }
  }

  handleKeyDown(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      this.closeTop();
    }
  }

  destroy(): void {
    document.removeEventListener("keydown", this.handleKeyDown);
    this.closeAll();
  }
}
