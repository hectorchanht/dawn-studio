/* Dawn Tab Design — vanilla implementation. Tabs, Not Stacks.
   Markup contract:
   <div class="dtd-tabs" data-dtd-tabs>
     <div class="dtd-tabbar" role="tablist">
       <button class="dtd-tab" role="tab" data-dtd-target="overview" aria-selected="true">Overview</button>
       <button class="dtd-tab" role="tab" data-dtd-target="details" aria-selected="false">Details</button>
     </div>
     <section class="dtd-panel" data-dtd-panel="overview" role="tabpanel">…</section>
     <section class="dtd-panel" data-dtd-panel="details" role="tabpanel" hidden>…</section>
   </div> */
export function initTabs(root = document) {
  root.querySelectorAll('[data-dtd-tabs]').forEach((wrap) => {
    const tabs = [...wrap.querySelectorAll('.dtd-tab')];
    const panels = new Map(
      [...wrap.querySelectorAll('[data-dtd-panel]')].map((p) => [p.dataset.dtdPanel, p]),
    );
    const activated = new Set();
    function activate(tab, { focus = false } = {}) {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        const panel = panels.get(t.dataset.dtdTarget);
        if (panel) panel.hidden = !on;
      });
      const id = tab.dataset.dtdTarget;
      if (!activated.has(id)) {
        activated.add(id);
        // First show: let bars/charts inside animate to their real values now, not while hidden.
        panels.get(id)?.querySelectorAll('[data-dtd-fill]').forEach((el) => {
          el.style.width = el.dataset.dtdFill;
        });
      }
      if (focus) tab.focus();
    }
    tabs.forEach((tab, i) => {
      tab.addEventListener('pointerdown', () => activate(tab));
      tab.addEventListener('click', () => activate(tab));
      tab.addEventListener('keydown', (e) => {
        let next = null;
        if (e.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length];
        if (e.key === 'ArrowLeft') next = tabs[(i - 1 + tabs.length) % tabs.length];
        if (e.key === 'Home') next = tabs[0];
        if (e.key === 'End') next = tabs[tabs.length - 1];
        if (next) { e.preventDefault(); activate(next, { focus: true }); }
      });
    });
    const first = tabs.find((t) => t.getAttribute('aria-selected') === 'true') ?? tabs[0];
    if (first) activate(first);
  });
}
export default initTabs;
