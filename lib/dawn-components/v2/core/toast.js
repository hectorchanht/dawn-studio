import { cx } from './util.js';
import { onDialogs, topModal } from './dialog.js';

/** Defaults for toast(). The principle's 4–10 s window is the default clamp, not a fixed rule. */
export const DEFAULT_TOAST_OPTIONS = Object.freeze({
  timeout: 6000,
  minTimeout: 4000,
  maxTimeout: 10000,
  role: 'status',
  tone: '',
  className: 'dc-toast',
  actionClassName: 'dc-btn dc-btn--ghost dc-btn--sm',
});

/** Clamp a toast timeout into [minTimeout, maxTimeout]; 0 or less = no auto-dismiss (returns 0). */
export function toastDelay(timeout, { minTimeout = DEFAULT_TOAST_OPTIONS.minTimeout, maxTimeout = DEFAULT_TOAST_OPTIONS.maxTimeout } = {}) {
  if (!(timeout > 0)) return 0;
  return Math.min(Math.max(timeout, minTimeout), maxTimeout);
}

/**
 * Show a toast in `host`. A toast with an action never auto-dismisses (principle rule).
 * Returns dismiss().
 */
export function toast(host, { text, actionLabel, onAction, onDismiss, ...options } = {}) {
  const o = { ...DEFAULT_TOAST_OPTIONS, ...options };
  const doc = host?.ownerDocument ?? document;
  const el = doc.createElement('div');
  el.className = cx(o.className, o.tone && `dc-tone--${o.tone}`); el.setAttribute('role', o.role);
  el.appendChild(doc.createElement('span')).textContent = text;
  let timer = null, gone = false;
  if (actionLabel) {
    const b = doc.createElement('button'); b.type = 'button'; b.className = o.actionClassName; b.textContent = actionLabel;
    b.addEventListener('click', () => { onAction?.(); dismiss(); }); el.appendChild(b);
  } else {
    const delay = toastDelay(o.timeout, o);
    if (delay > 0) timer = setTimeout(dismiss, delay);
  }
  function dismiss() {
    if (gone) return;
    gone = true;
    if (timer) clearTimeout(timer);
    el.remove(); onDismiss?.();
  }
  host?.appendChild(el); return dismiss;
}

export const DEFAULT_TOASTER_OPTIONS = Object.freeze({
  max: 3,
  className: 'dc-toaster',
});

/**
 * One stacking host for the app's toasts. While a modal dialog is open the host sits inside it, so toasts can be pressed. At most `max` show; the rest wait their turn, so nothing is lost.
 * show(content) returns dismiss(), which also works while the toast is still waiting.
 */
export function createToaster(options = {}) {
  const { max, className, parent, ...defaults } = { ...DEFAULT_TOASTER_OPTIONS, ...options };
  const waiting = [], live = new Set();
  let host = null, ended = false;
  const settle = () => {
    const into = topModal() ?? parent ?? document.body;
    if (host && host.parentNode !== into) into.appendChild(host);
  };
  const unwatch = onDialogs(settle);
  const next = () => {
    if (ended) return;
    if (!host) {
      host = (parent?.ownerDocument ?? document).createElement('div'); host.className = className;
    }
    settle();
    while (live.size < max && waiting.length) {
      const item = waiting.shift();
      live.add(item);
      item.close = toast(host, { ...defaults, ...item.content, onDismiss: () => { live.delete(item); item.content.onDismiss?.(); next(); } });
    }
  };
  const show = (content) => {
    const item = { content: typeof content === 'string' ? { text: content } : content };
    waiting.push(item); next();
    return () => {
      const i = waiting.indexOf(item);
      if (i >= 0) { waiting.splice(i, 1); item.content.onDismiss?.(); } else item.close?.();
    };
  };
  const tone = (name) => (content) => show({ tone: name, ...(typeof content === 'string' ? { text: content } : content) });
  return {
    show, success: tone('success'), warning: tone('warning'), error: tone('error'), info: tone('info'),
    destroy() { ended = true; unwatch(); waiting.length = 0; for (const item of [...live]) item.close(); host?.remove(); host = null; },
  };
}
