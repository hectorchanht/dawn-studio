// Switches and chips: a button whose on/off state lives in one ARIA attribute.
export const DEFAULT_SWITCH_OPTIONS = Object.freeze({
  selector: '.dc-switch',
});
export const DEFAULT_CHIP_OPTIONS = Object.freeze({
  selector: '.dc-chip[aria-pressed]',
});

// element -> { owners, off }. Overlapping roots share one listener; it goes when the last owner does.
const wired = new WeakMap();

function initToggles(root, selector, attribute, role) {
  const mine = [...root.querySelectorAll(selector)];
  for (const el of mine) {
    if (role) el.setAttribute('role', role);
    const entry = wired.get(el);
    if (entry) { entry.owners += 1; continue; }
    const flip = () => {
      const on = el.getAttribute(attribute) !== 'true';
      el.setAttribute(attribute, String(on));
      el.dispatchEvent(new el.ownerDocument.defaultView.CustomEvent('dc-change', { bubbles: true, detail: { on } }));
    };
    el.addEventListener('click', flip);
    wired.set(el, { owners: 1, off: () => el.removeEventListener('click', flip) });
  }
  return () => {
    for (const el of mine.splice(0)) {
      const entry = wired.get(el);
      if (entry && --entry.owners === 0) { entry.off(); wired.delete(el); }
    }
  };
}

/** Make every switch under `root` toggle aria-checked and fire `dc-change`. Idempotent; returns destroy(). */
export function initSwitches(root = document, options = {}) {
  return initToggles(root, { ...DEFAULT_SWITCH_OPTIONS, ...options }.selector, 'aria-checked', 'switch');
}

/** Make every selectable chip under `root` toggle aria-pressed and fire `dc-change`. Returns destroy(). */
export function initChips(root = document, options = {}) {
  return initToggles(root, { ...DEFAULT_CHIP_OPTIONS, ...options }.selector, 'aria-pressed');
}
