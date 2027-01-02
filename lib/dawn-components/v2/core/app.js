// Faces for app-level state: who, whether we are online, whether the app can be installed.
import { scope } from './util.js';

/** Initials for an avatar: first and last word for spaced names, the first character for names without spaces. */
export function initials(name = '') {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = (w) => [...w][0].toLocaleUpperCase();
  return words.length > 1 ? first(words[0]) + first(words.at(-1)) : words.length ? first(words[0]) : '';
}

/** `.dc-avatar`: a picture that fails to load is removed, and the initials under it show. Returns destroy(). */
export function initAvatar(root) {
  const img = root?.querySelector('img'), { on, end } = scope();
  const drop = () => { img.hidden = true; };
  on(img, 'error', drop);
  if (img?.complete && img.getAttribute('src') && img.naturalWidth === 0) drop(); // failed before we listened
  return end;
}

/** Show `banner` only while the browser is offline. onChange(online) runs on every change. Returns destroy(). */
export function initOfflineBanner(banner, { onChange } = {}) {
  if (!banner) return () => {};
  const win = banner.ownerDocument.defaultView, { on, end } = scope();
  const sync = () => { banner.hidden = win.navigator.onLine !== false; };
  const changed = () => { sync(); onChange?.(!!banner.hidden); };
  on(win, 'online', changed); on(win, 'offline', changed); sync();
  return end;
}

/**
 * The face of @dawn-studio/install: `controller` is its createInstallController(). The button shows only when the
 * controller says to invite; a click runs the native prompt, or onManual() where there is none (iOS). The controller
 * has one onChange, so call refresh() from it. Returns { refresh, destroy }.
 */
export function initInstallButton(button, controller, { onManual, onResult } = {}) {
  const { on, end } = scope();
  const refresh = () => { if (button) button.hidden = !controller?.shouldInvite(); };
  on(button, 'click', async () => {
    if (controller.state() === 'native-prompt') onResult?.(await controller.prompt()); else onManual?.();
    refresh();
  });
  refresh();
  return { refresh, destroy: end };
}
