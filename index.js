import {installDocking} from './docking.js';
import {filterEntries, formatEntry, exportLogs} from './diagnostics.js';
import { createCapture } from './capture.js';
const capture = createCapture();
const root = new URL('.', import.meta.url);
let initialized = null, pending, status = 'Starting';
let shortcutEnabled = false;
function update(value) {
    status = value;
    const button = document.getElementById('f12-open');
    if (button) { button.textContent = value; button.setAttribute('aria-busy', String(value === 'Loading…')); }
}
// Fetch the pinned same-origin asset with a real abortable watchdog. A
// removed classic script can still execute later and coalesce with retries.
async function loadLocalBundle() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let script, objectUrl;
    try {
        const response = await fetch(new URL('vendor/eruda.js', root), {
            signal: controller.signal, credentials: 'same-origin', cache: 'no-store',
        });
        if (!response.ok || !/(?:java|ecma)script/i.test(response.headers.get('content-type') || ''))
            throw new Error('Local Eruda bundle missing or blocked');
        const blob = await response.blob();
        if (controller.signal.aborted) throw new Error('Local Eruda load timed out');
        objectUrl = URL.createObjectURL(blob);
        await new Promise((resolve, reject) => {
            script = document.createElement('script');
            script.src = objectUrl;
            const finish = (error) => {
                controller.signal.removeEventListener('abort', onAbort);
                script.onload = script.onerror = null;
                error ? reject(error) : resolve();
            };
            const onAbort = () => finish(new Error('Local Eruda load timed out'));
            script.onload = () => finish();
            script.onerror = () => finish(new Error('Local Eruda bundle missing or blocked'));
            controller.signal.addEventListener('abort', onAbort, {once:true});
            document.head.append(script);
        });
    } catch (error) {
        if (controller.signal.aborted) throw new Error('Local Eruda load timed out');
        throw new Error('Local Eruda bundle missing or blocked');
    } finally {
        clearTimeout(timer);
        script?.remove();
        if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
}
async function initialize() {
    if (initialized) return initialized;
    if (!pending) pending = (async () => {
        update('Loading…');
        if (!window.eruda) await loadLocalBundle();
        if (typeof window.eruda?.init !== 'function' || typeof window.eruda?.show !== 'function') throw new Error('Invalid Eruda bundle');
        const instance = window.eruda;
        instance.init({tool: ['console','elements','network','resources','sources','info']});
        // ST mobile transforms the zero-height documentElement into the
        // containing block of fixed descendants. Eruda's percentage-height
        // shadow container would otherwise collapse above the viewport.
        const container = document.getElementById('eruda')?.shadowRoot?.querySelector('.eruda-container');
        if (container) container.style.setProperty('height', CSS.supports('height','100dvh') ? '100dvh' : '100vh', 'important');
        const shadow = document.getElementById('eruda')?.shadowRoot;
        if (shadow) {
            const privacyStyle = document.createElement('style');
            // Keep the hidden entry measurable: Eruda's resize handler uses
            // offsetWidth to calculate its default and valid position.
            privacyStyle.textContent = '.eruda-container:not([data-f12-shortcut="true"]) .eruda-entry-btn { visibility:hidden!important; pointer-events:none!important; }';
            shadow.append(privacyStyle);
        }
        try { installDocking(instance); } catch (error) { console.warn('[F12] Docking unavailable', error); }
        initialized = instance;
        update('Open DevTools');
        return initialized;
    })().catch(error => { update('Unavailable — retry'); throw error; }).finally(() => { pending = undefined; });
    return pending;
}
async function open() {
    try { (await initialize()).show(); update('Open DevTools'); }
    catch (error) { update('Unavailable — retry'); console.error('[F12]', error); window.toastr?.error(error.message, 'F12'); }
}
let closeCapture = null;
function showCapture() {
    closeCapture?.();
    const dialog = document.createElement('dialog'); dialog.id = 'f12-capture-dialog';
    const heading = document.createElement('h3'); heading.textContent = 'F12 — Session diagnostics';
    const summary = document.createElement('p');
    const output = document.createElement('pre');
    const clear = document.createElement('button'); clear.textContent = 'Clear captured logs'; clear.type = 'button'; clear.className = 'menu_button';
    const close = document.createElement('button'); close.textContent = 'Close'; close.type = 'button'; close.className = 'menu_button';
    const controls = document.createElement('div'); controls.className = 'f12-controls';
    const level = document.createElement('select'); level.className='text_pole'; level.setAttribute('aria-label','Severity');
    for (const name of ['all','log','info','debug','warn','error']) { const option=document.createElement('option'); option.value=name; option.textContent=name; level.append(option); }
    const search=document.createElement('input'); search.type='search'; search.className='text_pole'; search.placeholder='Filter logs'; search.setAttribute('aria-label','Filter logs');
    const redaction=document.createElement('input'); redaction.type='checkbox'; redaction.checked=true;
    const label=document.createElement('label'); label.className='checkbox_label'; label.append(redaction,' Redact common credentials');
    const notice=document.createElement('p'); notice.textContent='Exports contain filtered logs. Redaction is best-effort; review before sharing. Chat content may remain.';
    const selected=()=>filterEntries(capture.entries(),level.value,search.value);
    for (const format of ['txt','json']) { const button=document.createElement('button'); button.type='button'; button.className='menu_button'; button.textContent='Export '+format.toUpperCase(); button.addEventListener('click',()=>{
        if (!redaction.checked && !window.confirm('Export raw private logs?')) return;
        const blob=new Blob([exportLogs(selected(),format,redaction.checked)],{type:format==='json'?'application/json':'text/plain'});
        const url=URL.createObjectURL(blob); const link=document.createElement('a'); link.href=url; link.download=`f12-session-${Date.now()}.${format}`; document.body.append(link); link.click(); link.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000);
    }); controls.append(button); }
    controls.prepend(level,search,label);
    const refresh = () => { const stats = capture.stats(); summary.textContent = `${stats.count} retained · ${stats.errors} errors since clear · ${stats.dropped} evicted`; const matches=selected(); summary.textContent += ` · ${matches.length} matching · ${Math.ceil(capture.memory().retainedBytes/1024)} KiB estimated`; output.textContent = matches.map(formatEntry).join('\n'); };
    let frame = null, closed = false;
    const unsubscribe = capture.subscribe(() => {
        if (closed || frame !== null) return;
        frame = setTimeout(() => { frame = null; if (!closed && dialog.open) refresh(); }, 250);
    });
    const dispose = () => {
        if (closed) return;
        closed = true;
        unsubscribe();
        if (frame !== null) clearTimeout(frame);
        if (dialog.open) dialog.close();
        dialog.remove();
        if (closeCapture === dispose) closeCapture = null;
    };
    closeCapture = dispose;
    clear.addEventListener('click', () => capture.clear()); close.addEventListener('click', dispose);
    dialog.addEventListener('close', dispose, {once:true});
    level.addEventListener('change',refresh); search.addEventListener('input',refresh);
    dialog.append(heading,summary,controls,notice,clear,close,output);
    try { document.body.append(dialog); refresh(); dialog.showModal(); }
    catch (error) { dispose(); console.error('[F12] Session diagnostics unavailable',error); window.toastr?.error('Session diagnostics unavailable','F12'); }
}
function panelHost() { return document.querySelector('#extensions_settings2') || document.querySelector('#extensions_settings'); }
function mount() {
    const host = panelHost();
    if (!host || document.getElementById('f12-settings')) return;
    const panel = document.createElement('div');
    panel.id = 'f12-settings';
    panel.innerHTML = `<div class="inline-drawer">
        <div class="inline-drawer-toggle inline-drawer-header">
            <b>F12 Console</b>
            <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
        </div>
        <div class="inline-drawer-content">
            <button type="button" id="f12-open" class="menu_button"></button>
            <button type="button" id="f12-shortcut" class="menu_button"></button>
            <button type="button" id="f12-capture" class="menu_button"></button>
        </div>
    </div>`;
    const shortcut = panel.querySelector('#f12-shortcut');
    const sync = () => { shortcut.setAttribute('aria-pressed', String(shortcutEnabled)); shortcut.textContent = `Floating shortcut: ${shortcutEnabled ? 'On' : 'Off'}`; };
    shortcut.addEventListener('click', () => { shortcutEnabled = !shortcutEnabled; sync(); document.dispatchEvent(new Event('f12-shortcut-change')); });
    panel.querySelector('#f12-open').addEventListener('click', open);
    panel.querySelector('#f12-capture').addEventListener('click', showCapture);
    sync(); host.append(panel); update(status); updateCount();
}
function updateCount() { const button = document.getElementById('f12-capture'); if (button) { const {errors} = capture.stats(); const label = `Session logs (${errors} errors)`; if (button.textContent !== label) button.textContent = label; } }
let countTimer=null;
capture.subscribe(()=>{ if(countTimer===null) countTimer=setTimeout(()=>{countTimer=null;updateCount();},250); });
// Wait for the Extensions panel only; stop observing once mounted.
const observer = new MutationObserver(()=>{ if (panelHost()) { observer.disconnect(); mount(); } });
mount(); if (!document.getElementById('f12-settings')) observer.observe(document.documentElement,{childList:true,subtree:true});
initialize().catch(error => console.warn('[F12]', error.message));
