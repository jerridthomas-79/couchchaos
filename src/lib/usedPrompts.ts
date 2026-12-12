/**
 * Prompt ids already played on this TV, remembered in localStorage so reloading the page
 * (or opening a new room) doesn't bring the same prompts straight back. Same API as a Set.
 */
export class UsedPrompts {
  private ids: Set<string>;
  constructor(private key: string) {
    let saved: string[] = [];
    try {
      saved = JSON.parse(localStorage.getItem(key) || '[]');
    } catch {
      /* no storage: remember for this page only */
    }
    this.ids = new Set(Array.isArray(saved) ? saved : []);
  }
  has(id: string) {
    return this.ids.has(id);
  }
  add(id: string) {
    this.ids.add(id);
    this.save();
  }
  delete(id: string) {
    this.ids.delete(id);
    this.save();
  }
  private save() {
    try {
      localStorage.setItem(this.key, JSON.stringify([...this.ids]));
    } catch {
      /* private mode / quota: ignore */
    }
  }
}
