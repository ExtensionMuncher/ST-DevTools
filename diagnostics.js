// Best-effort redaction of common credential formats; not anonymization.
// The original retained entries are never mutated. Export strings only.
const KEY = '(?:proxy[-_ ]?authorization|authorization|set[-_ ]?cookie|cookie|x[-_ ]?api[-_ ]?key|api[-_ ]?key|access[-_ ]?token|refresh[-_ ]?token|id[-_ ]?token|token|password|passwd|client[-_ ]?secret|secret|session[-_ ]?id)';
const exactKey=new RegExp('^'+KEY+'$','i');
const keyTail=new RegExp('(?:^|[\\s,{])["\']?'+KEY+'["\']?\\s*[:=]\\s*$','i');
const bareKey=new RegExp('^\\s*["\']?'+KEY+'["\']?\\s*[:=]?\\s*$','i');
const quotedKeyValue=new RegExp('((?<![\\w-])["\']?'+KEY+'["\']?\\s*[:=]\\s*)("(?:\\\\.|[^"\\\\\\r\\n])*"?|\'(?:\\\\.|[^\'\\\\\\r\\n])*\'?)','gi');
const fullLineSecret=/((?<![\w-])(?:proxy[-_ ]?authorization|authorization|set[-_ ]?cookie|cookie|password|passwd|client[-_ ]?secret|secret)\s*[:=]\s*)(?!\[REDACTED\])[^\r\n]*(?:\r?\n[ \t]+[^\r\n]*)*/gi;
const tokenValue=new RegExp('((?<![\\w-])["\']?'+KEY+'["\']?\\s*[:=]\\s*)(?!\\[REDACTED\\]|["\'])[^\\s,;}\\]&#]+','gi');
const queryValue=new RegExp('([?&]'+KEY+'=)[^&#\\s"\']*','gi');
function redactText(value) {
    return String(value)
        // Redact all of a quoted value, including a truncated unterminated quote.
        .replace(quotedKeyValue,(_,prefix,quoted)=>prefix+quoted[0]+'[REDACTED]'+(quoted.length>1&&quoted.endsWith(quoted[0])?quoted[0]:''))
        // Cookie/Authorization are multi-token headers, not single words.
        .replace(fullLineSecret,'$1[REDACTED]')
        .replace(queryValue,'$1[REDACTED]')
        .replace(/\b(Bearer|Basic)\s+[^\s"',;]+/gi,'$1 [REDACTED]')
        .replace(tokenValue,'$1[REDACTED]')
        .replace(/\b(?:sk-[\w-]{8,}|AIza[\w-]{20,}|gh[pousr]_[\w]{12,}|github_pat_[\w]{12,}|AKIA[A-Z0-9]{16})\b/g,'[REDACTED]')
        .replace(/\beyJ[\w-]{6,}\.[\w-]{6,}\.[\w-]{6,}\b/g,'[REDACTED]')
        .replace(/(https?:\/\/)[^\s/@]+:[^\s/@]+@/gi,'$1[REDACTED]@');
}
function redactArgs(args, transform=redact) {
    let pending=false;
    return args.map(value=>{
        const text=String(value), scheme=/^\s*(?:Bearer|Basic)\s*$/i.test(text);
        if(pending){pending=scheme||bareKey.test(text)||keyTail.test(text);return '[REDACTED]';}
        pending=bareKey.test(text)||keyTail.test(text)||scheme;
        return transform(text);
    });
}
export function redact(value) {
    const text=String(value),trimmed=text.trim();
    if(trimmed.startsWith('{')||trimmed.startsWith('[')){
        try {
            const parsed=JSON.parse(trimmed);
            const walk=(v,depth=0)=>{
                // Fail closed on deeply-nested structured diagnostics.
                if(depth>40)return '[REDACTED: nested data]';
                if(typeof v==='string')return redactText(v);
                if(Array.isArray(v))return v.every(x=>typeof x==='string')?redactArgs(v,redactText):v.map(x=>walk(x,depth+1));
                if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,exactKey.test(k)?'[REDACTED]':walk(x,depth+1)]));
                return v;
            };
            return JSON.stringify(walk(parsed));
        }catch{} // Incomplete JSON still receives text credential protection.
    }
    return redactText(text);
}
export function filterEntries(entries, level='all', query='') {
    const needle=query.trim().toLowerCase();
    return entries.filter(e=>(level==='all'||e.level===level)&&(!needle||[e.source,e.level,...e.args].some(a=>a.toLowerCase().includes(needle))));
}
export function formatEntry(e) { return `${e.timestamp} [${e.level}] (${e.source}) ${e.args.join(' ')}`; }
export function exportLogs(entries, format, sanitized=true) {
    const safe=entries.map(e=>({...e,args:sanitized?redactArgs(e.args):[...e.args]}));
    return format==='json'?JSON.stringify({redacted:sanitized,entries:safe},null,2):safe.map(formatEntry).join('\n');
}
