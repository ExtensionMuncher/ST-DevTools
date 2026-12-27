// Layout only: preserve the pinned Eruda instance and its capture hooks.
export function installDocking(instance, doc = document) {
    const host = doc.getElementById('eruda');
    const shadow = host?.shadowRoot;
    const container = shadow?.querySelector('.eruda-container');
    const panel = container?.querySelector('.eruda-dev-tools');
    if (!panel) throw new Error('F12 docking container unavailable');
    const existing = shadow.querySelector('#f12-dock-controls');
    if (existing) return;
    const style = doc.createElement('style');
    style.textContent = `
.eruda-container { width:100vw!important; min-width:0!important; height:100vh!important; height:100dvh!important; }
.eruda-dev-tools { box-sizing:border-box!important; padding-top:84px!important; }
.eruda-dev-tools > .eruda-tab { top:44px!important; }
.eruda-dev-tools[data-f12-dock="right"] { left:auto!important; right:0!important; width:min(55%,720px)!important; height:100%!important; }
.eruda-dev-tools[data-f12-dock="full"] { width:100%!important; height:100%!important; }
.eruda-dev-tools:not([data-f12-dock="bottom"]) > .eruda-resizer { display:none!important; }
#f12-dock-controls { position:absolute; top:0; left:0; right:0; height:44px; display:flex; gap:3px; align-items:center; padding:0 4px; box-sizing:border-box; background:var(--background); z-index:110; }
#f12-dock-controls button { flex:1; min-width:0; height:40px; border:1px solid var(--border); border-radius:4px; background:var(--background); color:var(--foreground); font:inherit; font-size:12px; cursor:pointer; }
#f12-dock-controls button[aria-pressed="true"] { background:var(--contrast); font-weight:bold; }
.eruda-container[data-f12-narrow="true"] .eruda-dev-tools[data-f12-dock="right"] { width:100%!important; }
`;
    shadow.append(style);
    // ST's mobile HTML element is transformed; fixed descendants therefore
    // inherit the root's scroll offset. Anchor only Eruda's shadow container
    // to the visible viewport, without resetting or scrolling the host.
    const view = doc.defaultView;
    container.dataset.f12Shortcut = 'false';

    const syncShortcut = () => { container.dataset.f12Shortcut = String(doc.getElementById('f12-shortcut')?.getAttribute('aria-pressed') === 'true'); };
    doc.addEventListener('f12-shortcut-change', syncShortcut);
    syncShortcut();
    let viewportFrame = null;
    function syncViewport() {
        if (!view || !container.isConnected) return;
        const vv = view.visualViewport;
        const width = vv?.width || view.innerWidth;
        const height = vv?.height || view.innerHeight;
        if (!(width > 0 && height > 0)) return;
        container.dataset.f12Narrow = String(width <= 600);
        container.style.setProperty('width', width + 'px', 'important');
        container.style.setProperty('height', height + 'px', 'important');
        // Measure the uncorrected containing-block origin before applying
        // offsets, so repeated scroll/resize events cannot accumulate drift.
        container.style.setProperty('left', '0px', 'important');
        container.style.setProperty('top', '0px', 'important');
        const rect = container.getBoundingClientRect();
        const sx = rect.width / width || 1, sy = rect.height / height || 1;
        container.style.setProperty('left', ((vv?.offsetLeft || 0) - rect.left) / sx + 'px', 'important');
        container.style.setProperty('top', ((vv?.offsetTop || 0) - rect.top) / sy + 'px', 'important');
    }
    function viewportChanged() {
        if (viewportFrame !== null || !view || !container.isConnected) return;
        viewportFrame = view.requestAnimationFrame(() => { viewportFrame = null; syncViewport(); });
    }
    view?.addEventListener('resize', viewportChanged, {passive:true});
    view?.addEventListener('scroll', viewportChanged, {passive:true});
    view?.visualViewport?.addEventListener('resize', viewportChanged, {passive:true});
    view?.visualViewport?.addEventListener('scroll', viewportChanged, {passive:true});
    const bar = doc.createElement('div'); bar.id = 'f12-dock-controls'; bar.setAttribute('role','group'); bar.setAttribute('aria-label','DevTools layout');
    const buttons = new Map();
    function select(mode) {
        panel.dataset.f12Dock = mode;
        syncViewport();
        for (const [key, button] of buttons) button.setAttribute('aria-pressed', String(key === mode));
        // Notify existing tool resize handlers only on user layout changes.
        doc.defaultView?.dispatchEvent(new Event('resize'));
    }
    for (const [mode,label] of [['bottom','Bottom'],['right','Right'],['full','Full screen']]) {
        const button = doc.createElement('button'); button.type='button'; button.textContent=label;
        button.addEventListener('click',()=>select(mode)); buttons.set(mode,button); bar.append(button);
    }
    const minimize=doc.createElement('button'); minimize.type='button'; minimize.textContent='Close'; minimize.addEventListener('click',()=>instance.hide()); bar.append(minimize);
    panel.prepend(bar); select('bottom');
}
