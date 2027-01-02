import { tabbable } from '../vendor.js';

export const DEFAULT_DIALOG_OPTIONS = Object.freeze({
  focusableSelector: '',
  modal: true,
  initialFocus: true,
  trapFocus: true,
  returnFocus: true,
  closeOnOutside: true,
});

// One live session per dialog: re-opening replaces the previous one instead of stacking listeners.
const sessions = new WeakMap();
// Open dialogs, oldest first. Only the last one reacts to a press outside.
const stack = [];
const watchers = new Set();

/** The top open modal: everything outside it is inert, so whatever must stay usable has to live inside it. */
export const topModal = () => stack.findLast((d) => sessions.get(d)?.modal) ?? null;
/** Call `fn` whenever a dialog opens or closes. Returns stop(). */
export function onDialogs(fn) { watchers.add(fn); return () => watchers.delete(fn); }
const changed = () => { for (const fn of watchers) fn(); };

/**
 * Open `dialog`, keep Tab inside it, close it on a press outside and return focus to `trigger` on close.
 * Returns release(): stops the trap and outside-press closing now; focus still returns when it closes.
 */
export function openDialog(dialog, trigger, options = {}) {
  if (!dialog) return () => {};
  const o = { ...DEFAULT_DIALOG_OPTIONS, ...options };
  const doc = dialog.ownerDocument;
  sessions.get(dialog)?.end();
  // Before show(): opening moves focus into the dialog. <body> means nothing had focus.
  const prev = trigger ?? (doc.activeElement === doc.body ? null : doc.activeElement);
  if (!dialog.open) { dialog.returnValue = ''; if (o.modal) dialog.showModal(); else dialog.show(); }

  // `displayCheck` needs layout; without it (happy-dom, a detached tree) every candidate counts as visible.
  const laidOut = dialog.getClientRects().length > 0;
  const focusables = () => (o.focusableSelector
    ? [...dialog.querySelectorAll(o.focusableSelector)].filter((el) => !el.disabled)
    : tabbable(dialog, { displayCheck: laidOut ? 'full' : 'none' }));
  if (o.initialFocus) focusables()[0]?.focus();

  const onKeydown = (e) => {
    if (e.key !== 'Tab') return;
    const f = focusables(); if (!f.length) return;
    const at = f.indexOf(doc.activeElement), first = f[0], last = f[f.length - 1];
    const before = (el) => el.compareDocumentPosition(doc.activeElement) & 2; // DOCUMENT_POSITION_PRECEDING
    const after = (el) => el.compareDocumentPosition(doc.activeElement) & 4; // DOCUMENT_POSITION_FOLLOWING
    // Focus can also sit on something Tab skips (a heading with tabindex="-1"): it counts by its place.
    if (e.shiftKey ? at === 0 || (at < 0 && before(first)) : at === f.length - 1 || (at < 0 && after(last))) {
      e.preventDefault(); (e.shiftKey ? last : first).focus();
    }
  };

  // Press and release must both land outside, so a text selection dragged out of the box does not close it.
  // closedby="any" would do this natively, but Safari only supports it from 27.3.
  const outside = (e) => {
    if (stack.at(-1) !== dialog || dialog.getAttribute('role') === 'alertdialog' || prev?.contains?.(e.target)) return false;
    if (e.target !== dialog && dialog.contains(e.target)) return false;
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let armed = false, byOutside = false;
  const onDown = (e) => { armed = outside(e); };
  const onClick = (e) => { if (armed && outside(e)) { byOutside = true; dialog.close(); } armed = false; };

  const release = () => {
    dialog.removeEventListener('keydown', onKeydown);
    doc.removeEventListener('pointerdown', onDown, true);
    doc.removeEventListener('click', onClick, true);
  };
  const end = () => {
    release();
    dialog.removeEventListener('close', onClose);
    if (sessions.get(dialog)?.end === end) sessions.delete(dialog);
    const i = stack.indexOf(dialog); if (i >= 0) stack.splice(i, 1);
    changed();
  };
  function onClose(e) {
    // The browser queues `close`: one from before a re-open arrives while the dialog is open again.
    if (e.target !== dialog || (e.isTrusted && dialog.open)) return;
    end();
    const now = doc.activeElement; // a press outside may have put focus on another field: leave it there
    if (o.returnFocus && !(byOutside && now && now !== doc.body && !dialog.contains(now))) prev?.focus?.();
  }
  if (o.trapFocus) dialog.addEventListener('keydown', onKeydown);
  dialog.addEventListener('close', onClose);
  if (o.closeOnOutside) {
    doc.addEventListener('pointerdown', onDown, true);
    doc.addEventListener('click', onClick, true);
  }
  sessions.set(dialog, { end, modal: o.modal });
  stack.push(dialog);
  changed();
  return release;
}

export const DEFAULT_SHEET_OPTIONS = Object.freeze({
  handleSelector: '.dc-sheet__handle',
  dismissRatio: 0.25,
  dismissVelocity: 0.5,
});

/**
 * Open a bottom sheet: openDialog() plus drag-down on the handle. Let go past `dismissRatio` of the height, or
 * faster than `dismissVelocity` px/ms, and it closes; otherwise it springs back. Takes every dialog option too.
 */
export function openSheet(sheet, trigger, options = {}) {
  if (!sheet) return () => {};
  const { handleSelector, dismissRatio, dismissVelocity, ...dialogOptions } = { ...DEFAULT_SHEET_OPTIONS, ...options };
  const release = openDialog(sheet, trigger, dialogOptions);
  const handle = sheet.querySelector(handleSelector);
  if (!handle) return release;
  const ac = new AbortController(), on = (el, type, fn) => el.addEventListener(type, fn, { signal: ac.signal });
  let start = null, last = null, speed = 0;
  const move = (y) => { sheet.style.translate = y > 0 ? `0 ${y}px` : ''; };
  on(handle, 'pointerdown', (e) => {
    start = last = { y: e.clientY, t: e.timeStamp }; speed = 0;
    handle.setPointerCapture?.(e.pointerId);
    sheet.setAttribute('data-dragging', '');
  });
  on(handle, 'pointermove', (e) => {
    if (!start) return;
    const dt = e.timeStamp - last.t;
    if (dt > 0) { speed = (e.clientY - last.y) / dt; last = { y: e.clientY, t: e.timeStamp }; }
    move(e.clientY - start.y);
  });
  const drop = (e) => {
    if (!start) return;
    const dy = e.clientY - start.y, held = e.timeStamp - last.t > 100; // stopped before letting go: no flick
    start = null;
    sheet.removeAttribute('data-dragging');
    move(0);
    if (e.type === 'pointerup' && dy > 0 && (dy > sheet.offsetHeight * dismissRatio || (!held && speed > dismissVelocity))) sheet.close();
  };
  on(handle, 'pointerup', drop);
  on(handle, 'pointercancel', drop);
  on(sheet, 'close', (e) => { if (e.target === sheet && !sheet.open) ac.abort(); });
  return () => { release(); ac.abort(); };
}
