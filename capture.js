// Bounded, in-memory diagnostic capture; no network or disk persistence.
export function createCapture(host = window, limit = 500, budget = 2 * 1024 * 1024) {
    const entries = [], originals = new Map();
    let retainedBytes = 0;
    const sizes = [];
    let sequence = 0, errors = 0, dropped = 0, active = true, recording = false;
    const subscribers = new Set();
    // V8 uses a built-in lazy stack accessor; retain real diagnostic frames
    // without invoking a user-defined stack getter.
    const nativeStackGetter = Object.getOwnPropertyDescriptor(new Error(),'stack')?.get;
    // Preview values without running ordinary property getters or toJSON.
    // Bound traversal as well as final text; a console preview must not
    // serialize an arbitrarily large application object on the main thread.
    function snapshot(value) {
        const seen = new WeakSet();
        let remaining = 8192, nodes = 0;
        const clip = text => {
            const available = Math.max(0, remaining);
            const result = text.length > available ? text.slice(0,available) + '[Truncated]' : text;
            remaining -= Math.min(text.length, available);
            return result;
        };
        function preview(v, depth = 0) {
            if (++nodes > 160 || remaining <= 0 || depth > 6) return '[Truncated]';
            if (v === null) return null;
            switch (typeof v) {
                case 'string': return clip(v);
                case 'number': case 'boolean': return v;
                case 'undefined': return '[undefined]';
                case 'bigint': case 'symbol': return clip(String(v));
                case 'function': return '[Function]';
            }
            if (seen.has(v)) return '[Circular]';
            seen.add(v);
            if (v instanceof Error) {
                const stack = Object.getOwnPropertyDescriptor(v,'stack');
                const message = Object.getOwnPropertyDescriptor(v,'message');
                if (typeof stack?.value === 'string') return clip(stack.value);
                if (typeof nativeStackGetter === 'function' && stack?.get === nativeStackGetter) {
                    const nativeStack = Reflect.apply(nativeStackGetter,v,[]);
                    if (typeof nativeStack === 'string') return clip(nativeStack);
                }
                if (typeof message?.value === 'string') return clip(message.value);
                return '[Error]';
            }
            const result = Array.isArray(v) ? [] : Object.create(null);
            const keys = Object.keys(v);
            for (const key of keys.slice(0,64)) {
                if (remaining <= 0 || nodes >= 160) break;
                const descriptor = Object.getOwnPropertyDescriptor(v,key);
                if (!descriptor) continue;
                const val = 'value' in descriptor ? preview(descriptor.value,depth+1) : '[Accessor]';
                if (Array.isArray(result)) result.push(val);
                else result[clip(key)] = val;
            }
            if (keys.length > 64 || remaining <= 0 || nodes >= 160) {
                if (Array.isArray(result)) result.push('[Truncated]');
                else result['[Truncated]'] = true;
            }
            return result;
        }
        try {
            const safe = preview(value);
            const text = typeof safe === 'string' ? safe : JSON.stringify(safe);
            const result=text ?? '[undefined]';
            return result.length>8192?result.slice(0,8181)+'[Truncated]':result;
        } catch { return '[Unserializable]'; }
    }
    function record(level, args, source) {
        if (!active || recording) return;
        recording = true;
        try { const entry = {id: ++sequence, timestamp: new Date().toISOString(), level, source, args: Array.from(args).slice(0,16).map(snapshot)};
        const size = 256 + entry.args.reduce((n,a) => n + 32 + 2*a.length,0);
        entries.push(entry); sizes.push(size); retainedBytes += size;
        if (level === 'error') errors++;
        while (entries.length && (entries.length > limit || retainedBytes > budget)) { entries.shift(); retainedBytes -= sizes.shift(); dropped++; }
        for (const fn of subscribers) { try { fn(); } catch {} }
        } finally { recording = false; }
    }
    for (const level of ['log','info','debug','warn','error']) {
        const original = host.console[level];
        if (typeof original !== 'function') continue;
        const wrapper = function (...args) { try { record(level,args,'console'); } catch {} return Reflect.apply(original, this, args); };
        host.console[level] = wrapper;
        originals.set(level,{original,wrapper});
    }
    const onError = e => record('error',[e.message || 'Resource load error', e.filename || e.target?.tagName || '', e.lineno || '', e.error || ''],'window');
    const onRejection = e => record('error',[e.reason],'unhandledrejection');
    host.addEventListener('error',onError,true);
    host.addEventListener('unhandledrejection',onRejection);
    return {
        entries: () => entries.map(e => ({...e,args:[...e.args]})),
        stats: () => ({count:entries.length, errors,dropped}),
        memory: () => ({retainedBytes, budget}),
        subscribe(fn) { subscribers.add(fn); return () => subscribers.delete(fn); },
        clear() { entries.length = 0; sizes.length = 0; retainedBytes = 0; errors = dropped = 0; for (const fn of subscribers) { try { fn(); } catch {} } },
        stop() { active = false; for (const [level,{original,wrapper}] of originals) if (host.console[level] === wrapper) host.console[level] = original; host.removeEventListener('error',onError,true); host.removeEventListener('unhandledrejection',onRejection); subscribers.clear(); }
    };
}
