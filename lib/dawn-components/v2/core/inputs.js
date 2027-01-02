// Behaviours around native inputs. The input stays the one owner of the value.
import { announce, scope, setInputValue } from './util.js';

/** Button loading state: blocks a second submit, swaps the icon for a spinner, keeps the label. */
export function setButtonLoading(button, loading) {
  if (!button || (button.getAttribute('aria-busy') === 'true') === !!loading) return;
  if (loading) {
    button.dataset.dcWasDisabled = String(button.disabled);
    button.disabled = true; button.setAttribute('aria-busy', 'true');
    const s = button.ownerDocument.createElement('span');
    s.className = 'dc-spinner'; s.setAttribute('aria-hidden', 'true');
    button.prepend(s);
  } else {
    button.disabled = button.dataset.dcWasDisabled === 'true'; delete button.dataset.dcWasDisabled;
    button.removeAttribute('aria-busy');
    button.querySelector(':scope > .dc-spinner')?.remove();
  }
}

/** `.dc-search`: the clear button empties the input, tells the app and gives focus back. Returns destroy(). */
export function initSearch(root) {
  const input = root?.querySelector('input'), { on, end } = scope();
  on(root?.querySelector('.dc-search__clear'), 'click', () => { if (!input.readOnly) setInputValue(input, ''); input.focus(); });
  return end;
}

// Again after the event: an app that owns the value may have put another one back.
const settled = (input, on, sync) => { on(input, 'input', () => { sync(); setTimeout(sync); }); sync(); };

/** `.dc-slider`: keeps the filled part and the <output> in step with the range input. Returns destroy(). */
export function initSlider(root, { format = String } = {}) {
  const input = root?.querySelector('input'), out = root?.querySelector('output'), { on, end } = scope();
  if (!input) return end;
  const sync = () => {
    const min = Number(input.min || 0), max = Number(input.max || 100);
    input.style.setProperty('--dc-fill', `${max > min ? ((Number(input.value) - min) / (max - min)) * 100 : 0}%`);
    const text = format(input.value);
    if (out && out.textContent !== text) out.textContent = text;
    if (text !== input.value) input.setAttribute('aria-valuetext', text);
  };
  settled(input, on, sync);
  return end;
}

/** `.dc-stepper`: − and + move the number input by its own step, min and max. Returns destroy(). */
export function initStepper(root) {
  const input = root?.querySelector('input'), { on, end } = scope();
  if (!input) return end;
  const buttons = [...root.querySelectorAll('[data-dc-step]')];
  const atEdge = (dir) => { const edge = dir > 0 ? input.max : input.min; return input.value !== '' && edge !== '' && (Number(input.value) - Number(edge)) * dir >= 0; };
  const sync = () => { for (const b of buttons) b.setAttribute('aria-disabled', String(input.disabled || input.readOnly || atEdge(Number(b.dataset.dcStep)))); };
  for (const b of buttons) {
    on(b, 'click', () => {
      if (b.getAttribute('aria-disabled') === 'true') return;
      if (Number(b.dataset.dcStep) > 0) input.stepUp(); else input.stepDown();
      announce(input); sync();
    });
  }
  settled(input, on, sync);
  return end;
}

/** Does `file` fit an <input accept> list? Same rules as the browser: .ext, type/*, type/sub. */
export function acceptsFile(file, accept = '') {
  const rules = accept.split(',').map((r) => r.trim().toLowerCase()).filter(Boolean);
  const name = file.name.toLowerCase(), type = (file.type || '').toLowerCase();
  return !rules.length || rules.some((r) => (r.startsWith('.') ? name.endsWith(r) : r.endsWith('/*') ? type.startsWith(r.slice(0, -1)) : type === r));
}

export const DEFAULT_DROPZONE_OPTIONS = Object.freeze({
  maxBytes: 0,
});

/**
 * `.dc-dropzone` (a <label> around a file input): picked and dropped files take the same path, checked against the
 * input's own accept and multiple. onFiles(files) gets the good ones, onReject([{ file, reason }]) the rest, with
 * reason "type", "size" or "count". Returns destroy().
 */
export function initDropzone(root, { onFiles, onReject, ...options } = {}) {
  const { maxBytes } = { ...DEFAULT_DROPZONE_OPTIONS, ...options };
  const input = root?.querySelector('input[type="file"]'), { on, end } = scope();
  if (!input) return end;
  let depth = 0; // dragenter / dragleave also fire for children
  const over = (n) => { depth = n; root.toggleAttribute('data-over', depth > 0); };
  const take = (list) => {
    const good = [], bad = [];
    for (const file of list) {
      const reason = !acceptsFile(file, input.accept) ? 'type' : maxBytes > 0 && file.size > maxBytes ? 'size' : !input.multiple && good.length ? 'count' : '';
      if (reason) bad.push({ file, reason }); else good.push(file);
    }
    if (bad.length) onReject?.(bad);
    if (good.length) onFiles?.(good);
  };
  const files = (e) => [...(e.dataTransfer?.types ?? [])].includes('Files');
  on(root, 'dragenter', (e) => { if (files(e) && !input.disabled) { e.preventDefault(); over(depth + 1); } });
  on(root, 'dragover', (e) => { if (files(e)) e.preventDefault(); }); // also when disabled, or the browser opens the file
  on(root, 'dragleave', () => over(Math.max(0, depth - 1)));
  on(root, 'drop', (e) => { if (!files(e)) return; e.preventDefault(); over(0); if (!input.disabled) take(e.dataTransfer.files); });
  on(input, 'change', () => { const picked = [...input.files]; input.value = ''; take(picked); }); // emptied, so the same file can be picked again
  return end;
}
