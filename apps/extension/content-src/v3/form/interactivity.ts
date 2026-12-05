




































const MAX_LOCK_MS = 5000;

export class InteractivityController {





  private _locks = new WeakMap<HTMLElement, number>();





  private _timers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();




  private _stylesheetInjected = false;







  lock(field: HTMLElement, duration = 250): number {
    if (!isLockable(field)) {



      const now = Date.now();
      const existing = this._locks.get(field) ?? 0;
      const expiresAt = Math.min(
        Math.max(now + duration, existing),
        now + MAX_LOCK_MS
      );
      this._locks.set(field, expiresAt);
      this._ensureStylesheet();
      try {
        if (field instanceof HTMLElement) {
          field.setAttribute("inert", "");
          field.setAttribute("aria-disabled", "true");
          field.setAttribute("data-vk-locked", "1");

          if (field.isContentEditable || field.getAttribute("contenteditable") !== null) {
            field.setAttribute("contenteditable", "false");
          }
        }
      } catch {

      }
      this._scheduleUnlock(field, expiresAt);
      return expiresAt;
    }
    const now = Date.now();
    const existing = this._locks.get(field) ?? 0;
    const expiresAt = Math.min(
      Math.max(now + duration, existing),
      now + MAX_LOCK_MS
    );
    this._locks.set(field, expiresAt);
    try {
      field.setAttribute("inert", "");
      field.setAttribute("aria-disabled", "true");
      field.setAttribute("data-vk-locked", "1");
    } catch {

    }
    this._scheduleUnlock(field, expiresAt);
    return expiresAt;
  }





  unlock(field: HTMLElement): void {
    const timer = this._timers.get(field);
    if (timer != null) {
      clearTimeout(timer);
      this._timers.delete(field);
    }
    this._locks.delete(field);
    try {
      field.removeAttribute("inert");
      field.removeAttribute("aria-disabled");
      field.removeAttribute("data-vk-locked");
    } catch {

    }
  }


  isLocked(field: HTMLElement): boolean {
    const expiresAt = this._locks.get(field);
    if (expiresAt == null) return false;
    return Date.now() < expiresAt;
  }






  lockAll(fields: HTMLElement[], duration = 250): void {
    for (const f of fields) this.lock(f, duration);
  }


  unlockAll(fields: HTMLElement[]): void {
    for (const f of fields) this.unlock(f);
  }







  async withLock<T>(
  field: HTMLElement,
  body: () => T | Promise<T>,
  duration = 250)
  : Promise<T> {
    this.lock(field, duration);
    try {
      return await body();
    } finally {
      this.unlock(field);
    }
  }

  private _scheduleUnlock(field: HTMLElement, expiresAt: number): void {

    const existing = this._timers.get(field);
    if (existing != null) {
      clearTimeout(existing);
      this._timers.delete(field);
    }
    const ms = Math.max(0, expiresAt - Date.now());
    const timer = setTimeout(() => {
      this._timers.delete(field);



      if ((this._locks.get(field) ?? 0) <= Date.now()) {
        this._locks.delete(field);
        try {
          field.removeAttribute("inert");
          field.removeAttribute("aria-disabled");
          field.removeAttribute("data-vk-locked");
        } catch {

        }
      }
    }, ms);
    this._timers.set(field, timer);
  }







  private _ensureStylesheet(): void {
    if (this._stylesheetInjected) return;
    if (typeof document === "undefined") return;
    if (document.getElementById("vk-inert-style")) {
      this._stylesheetInjected = true;
      return;
    }
    try {
      const style = document.createElement("style");
      style.id = "vk-inert-style";
      style.textContent = `
[data-vk-locked] {
  pointer-events: none !important;
  user-select: none !important;
  -webkit-user-select: none !important;
}
      `.trim();
      document.head?.appendChild(style);
      this._stylesheetInjected = true;
    } catch {

    }
  }
}


function isLockable(field: HTMLElement): boolean {
  return (
    field instanceof HTMLInputElement ||
    field instanceof HTMLTextAreaElement ||
    field instanceof HTMLSelectElement);

}