/** Join class names; falsy parts drop out. */
export const cx = (...parts) => parts.filter(Boolean).join(' ');

/** `variantClass('dc-btn', ['primary', 'lg', fullWidth && 'full'], className)` -> "dc-btn dc-btn--primary dc-btn--lg …". */
export const variantClass = (base, mods = [], extra) => cx(base, ...mods.filter(Boolean).map((m) => `${base}--${m}`), extra);

/** Listeners that all go away with one call. */
export function scope() {
  const ac = new AbortController();
  return {
    on: (el, type, fn, opts = {}) => el?.addEventListener(type, fn, { ...opts, signal: ac.signal }),
    end: () => ac.abort(),
  };
}

/**
 * Set an input's value as if the user had typed it: React's value tracker and Svelte bindings both see the
 * events. The prototype setter is needed because React shadows `value` on the element itself.
 */
export function setInputValue(input, value) {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set.call(input, value);
  announce(input);
}

/** Tell the app that an input changed. */
export function announce(input) {
  const E = input.ownerDocument.defaultView.Event;
  input.dispatchEvent(new E('input', { bubbles: true }));
  input.dispatchEvent(new E('change', { bubbles: true }));
}
