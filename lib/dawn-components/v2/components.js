/* Dawn Components — the mechanism layer: behaviour, accessibility and state, shared by the vanilla, React and
   Svelte doors. Every init*() returns destroy(). Defaults are frozen objects; pass overrides per call. */
import { openDialog, openSheet } from './core/dialog.js';
import { toast, createToaster } from './core/toast.js';
import { initSwitches, initChips } from './core/toggles.js';
import { initMenu, initTooltip } from './core/popups.js';

export { DEFAULT_DIALOG_OPTIONS, DEFAULT_SHEET_OPTIONS, openDialog, openSheet } from './core/dialog.js';
export { DEFAULT_TOAST_OPTIONS, DEFAULT_TOASTER_OPTIONS, toast, toastDelay, createToaster } from './core/toast.js';
export { DEFAULT_SWITCH_OPTIONS, DEFAULT_CHIP_OPTIONS, initSwitches, initChips } from './core/toggles.js';
export { DEFAULT_MENU_OPTIONS, DEFAULT_TOOLTIP_OPTIONS, initMenu, initTooltip } from './core/popups.js';
export { DEFAULT_DROPZONE_OPTIONS, setButtonLoading, initSearch, initSlider, initStepper, initDropzone, acceptsFile } from './core/inputs.js';
export { initials, initAvatar, initOfflineBanner, initInstallButton } from './core/app.js';
export { cx, variantClass } from './core/util.js';
export default { openDialog, openSheet, toast, createToaster, initSwitches, initChips, initMenu, initTooltip };
