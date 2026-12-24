export class Listeners {
  private readonly listeners = new Set<() => void>();

  /** Devolve a função que cancela. */
  add(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  notify(): void {
    for (const listener of this.listeners) listener();
  }
}
