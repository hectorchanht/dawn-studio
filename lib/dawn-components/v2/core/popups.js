// Menu and tooltip. The popover attribute gives the top layer and light dismiss; Floating UI gives the place.
import { computePosition, autoUpdate, offset, flip, shift, size } from '../vendor.js';
import { scope } from './util.js';

let ids = 0;
const ensureId = (el, prefix) => (el.id ||= `${prefix}-${++ids}`);

/** Keep `floating` beside `anchor` while it is open; returns stop(). */
function place(anchor, floating, placement, gap) {
  return autoUpdate(anchor, floating, async () => {
    const { x, y } = await computePosition(anchor, floating, {
      placement, strategy: 'fixed',
      middleware: [offset(gap), flip({ padding: 8 }), shift({ padding: 8 }), size({
        padding: 8,
        apply: ({ availableHeight }) => floating.style.setProperty('--dc-popup-max-height', `${Math.max(96, availableHeight)}px`),
      })],
    });
    Object.assign(floating.style, { left: `${x}px`, top: `${y}px` });
  });
}

export const DEFAULT_MENU_OPTIONS = Object.freeze({
  placement: 'bottom-start',
  gap: 4,
  itemSelector: '[role^="menuitem"]',
  typeaheadMs: 500,
});

/**
 * Wire `trigger` to `menu` (role="menu" with role="menuitem" buttons inside): click or arrow keys open it, arrows,
 * Home, End and letters move, choosing an item or Escape closes it and focus goes back. Returns destroy().
 */
export function initMenu(trigger, menu, options = {}) {
  if (!trigger || !menu) return () => {};
  const o = { ...DEFAULT_MENU_OPTIONS, ...options };
  const doc = trigger.ownerDocument, { on, end } = scope();
  let stop = null, wanted = 'first', typed = '', typedAt = 0;
  menu.setAttribute('role', 'menu');
  menu.setAttribute('popover', 'auto');
  if (!menu.hasAttribute('aria-label')) menu.setAttribute('aria-labelledby', ensureId(trigger, 'dc-menu-trigger'));
  trigger.setAttribute('aria-haspopup', 'menu');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', ensureId(menu, 'dc-menu'));
  trigger.popoverTargetElement = menu; // the browser then treats a click on the trigger as a toggle, not as outside
  const items = () => [...menu.querySelectorAll(o.itemSelector)].filter((el) => !el.disabled && el.getAttribute('aria-disabled') !== 'true');
  const isOpen = () => menu.matches(':popover-open');
  const focusAt = (i) => { const all = items(); all.at(i % all.length)?.focus(); };
  const close = () => { if (isOpen()) menu.hidePopover(); };

  on(menu, 'toggle', (e) => {
    const open = e.newState === 'open';
    trigger.setAttribute('aria-expanded', String(open));
    stop?.(); stop = null;
    if (!open) { wanted = 'first'; return; }
    stop = place(trigger, menu, o.placement, o.gap);
    for (const el of menu.querySelectorAll(o.itemSelector)) el.tabIndex = -1;
    focusAt(wanted === 'last' ? -1 : 0);
  });
  on(trigger, 'keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    wanted = e.key === 'ArrowUp' ? 'last' : 'first';
    if (!isOpen()) menu.showPopover();
  });
  on(menu, 'keydown', (e) => {
    const all = items(), at = all.indexOf(doc.activeElement);
    const to = { ArrowDown: at + 1, ArrowUp: at < 0 ? -1 : at - 1, Home: 0, End: -1 }[e.key];
    if (to !== undefined) { e.preventDefault(); focusAt(to); return; }
    if (e.key === 'Tab') { trigger.focus(); close(); return; } // focus moves on from the trigger, as the APG asks
    if (e.key.length !== 1 || e.key === ' ' || e.ctrlKey || e.metaKey || e.altKey) return;
    typed = e.timeStamp - typedAt > o.typeaheadMs ? e.key : typed + e.key; typedAt = e.timeStamp;
    const again = [...typed].every((c) => c === typed[0]); // "sss" walks through the items that start with s
    const find = (again ? typed[0] : typed).toLocaleLowerCase(), from = again ? at + 1 : Math.max(at, 0);
    [...all.slice(from), ...all.slice(0, from)].find((el) => el.textContent.trim().toLocaleLowerCase().startsWith(find))?.focus();
  });
  on(menu, 'click', (e) => {
    const item = e.target.closest(o.itemSelector);
    if (!item || !items().includes(item)) return;
    if (menu.contains(doc.activeElement)) trigger.focus(); // an item handler that moved focus elsewhere keeps it
    close();
  });
  return () => { end(); stop?.(); close(); trigger.popoverTargetElement = null; trigger.setAttribute('aria-expanded', 'false'); };
}

export const DEFAULT_TOOLTIP_OPTIONS = Object.freeze({
  placement: 'top',
  gap: 6,
  openDelay: 500,
  closeDelay: 120,
});

/**
 * Show `tip` (role="tooltip") for `trigger` on hover or keyboard focus. Escape hides it, and the pointer can move
 * onto it (WCAG 1.4.13). Touch gets none: never put needed information only here. Returns destroy().
 */
export function initTooltip(trigger, tip, options = {}) {
  if (!trigger || !tip) return () => {};
  const o = { ...DEFAULT_TOOLTIP_OPTIONS, ...options };
  const doc = trigger.ownerDocument, { on, end } = scope();
  let stop = null, timer = null;
  tip.setAttribute('role', 'tooltip');
  tip.setAttribute('popover', 'manual');
  const id = ensureId(tip, 'dc-tip');
  const described = (trigger.getAttribute('aria-describedby') ?? '').split(/\s+/).filter((x) => x && x !== id);
  trigger.setAttribute('aria-describedby', [...described, id].join(' '));
  const isOpen = () => tip.matches(':popover-open');
  const hide = () => { clearTimeout(timer); stop?.(); stop = null; if (isOpen()) tip.hidePopover(); };
  const show = () => { clearTimeout(timer); if (!isOpen() && trigger.isConnected) { tip.showPopover(); stop = place(trigger, tip, o.placement, o.gap); } };
  const later = (fn, ms) => { clearTimeout(timer); timer = setTimeout(fn, ms); };
  for (const el of [trigger, tip]) {
    on(el, 'pointerenter', (e) => { if (e.pointerType !== 'touch') later(show, isOpen() ? 0 : o.openDelay); });
    on(el, 'pointerleave', (e) => { if (e.pointerType !== 'touch') later(hide, o.closeDelay); });
  }
  on(trigger, 'focus', () => { if (trigger.matches(':focus-visible')) show(); });
  on(trigger, 'blur', hide);
  on(trigger, 'click', hide);
  on(doc, 'keydown', (e) => { if (e.key === 'Escape' && isOpen()) { e.preventDefault(); hide(); } }); // one Escape, one thing: a dialog around it stays
  return () => {
    end(); hide();
    if (described.length) trigger.setAttribute('aria-describedby', described.join(' ')); else trigger.removeAttribute('aria-describedby');
  };
}
