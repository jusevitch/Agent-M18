export const UUID = 'local.herdr.m18.integration';
export const DIRECTORY = `${UUID}.sdPlugin`;
export const ACTION = `${UUID}.session`;
export const validAddress = value => typeof value === 'string' && /^t[0-9a-z]+$/.test(value);
export const validAlias = value => typeof value === 'string' && /^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,127}$/.test(value);
export const validRoute = value => validAddress(value) || (typeof value==='string' && value.split('/').length===2 && validAlias(value.split('/')[0]) && validAddress(value.split('/')[1]));
export const terminalIdentity = t => t.machineId ? JSON.stringify([t.machineId,t.terminalId,t.created_ms]) : `${t.address??t.terminal}:${t.created_ms}`;

export function viewState({enabled, connected, terminal, address, created, appState}) {
  if (!validRoute(address)) return address ? 'invalid' : 'unassigned';
  if (!enabled) return 'stopped';
  if (!connected) return 'disconnected';
  if (!terminal) return 'missing';
  if (created && terminal.created_ms !== created) return 'replaced';
  if (terminal.state !== 'live') return 'exited';
  if (!terminal.reported || !terminal.status) return 'unknown';
  const state = terminal.status.state;
  if (!['working', 'done', 'blocked', 'error', 'idle'].includes(state)) return 'unknown';
  // Herdr's native attention model can display an unseen working→idle transition
  // as done, and a viewed core done as idle. Follow its display in both cases.
  if (['idle','done'].includes(state) && ['idle','done'].includes(appState)) return appState;
  return state;
}

// A completion is an unread cue, not a delayed core state.
export class FinishedHold {
  constructor() { this.entries = new Map(); }
  clear() { this.entries.clear(); }
  get pending() { return [...this.entries.values()].some(e => !e.acknowledged); }
  acknowledge(address, identity) {
    const e = this.entries.get(address);
    if (e?.identity === identity) e.acknowledged = true;
  }
  state(address, identity, actual) {
    let e = this.entries.get(address);
    if (!identity || (e && e.identity !== identity)) {
      this.entries.delete(address); e = undefined;
    }
    if (actual === 'done' && identity) {
      if (!e) {
        if (this.entries.size >= 256) this.entries.delete(this.entries.keys().next().value);
        e = {identity, acknowledged: false};
        this.entries.set(address, e);
      }
      return e.acknowledged ? 'idle' : 'done';
    }
    if (actual === 'idle') {
      if (e && !e.acknowledged) return 'done';
      if (e?.acknowledged) this.entries.delete(address);
    }
    if (!['idle','unknown','disconnected'].includes(actual)) this.entries.delete(address);
    return actual;
  }
}

export function focusedTerminal(tree, status, machines=[]) {
  if (typeof status?.focused_pane !== 'string' || !status.focused_pane) return null;
  const space = (tree.spaces||[]).filter(s => s.id === status.space && s.active === true);
  if (space.length !== 1) return null;
  const tabs = (space[0].tabs||[]).filter(t => t.id === status.tab && t.active === true);
  if (tabs.length !== 1) return null;
  const matches = appTerminals({spaces:[{...space[0],tabs}]}, machines).filter(t => t.pane === status.focused_pane);
  return matches.length === 1 ? matches[0] : null;
}

export const captions = {
  empty:'EMPTY', working:'WORKING', done:'DONE', blocked:'NEEDS YOU', error:'ERROR', idle:'IDLE',
  unknown:'UNKNOWN', disconnected:'OFFLINE', stopped:'STOPPED', missing:'MISSING',
  replaced:'REASSIGN', exited:'EXITED', unassigned:'CHOOSE', invalid:'INVALID',
};
export function xml(s) {
  return String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/gu,'�').replace(/[<>&"']/g, x => ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[x]));
}
export function renderSvg(state, label, frame = 0, presentation = {}) {
  if(state==='empty')return '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" rx="4" fill="#30343A"/><text x="32" y="32" text-anchor="middle" dominant-baseline="central" fill="white" font-family="DejaVu Sans, sans-serif" font-size="11" font-weight="bold">EMPTY</text></svg>';
  const background = {working:'#000000', done:'#137A42', blocked:'#E1B627', error:'#AC2636',
    idle:'#34434B', unknown:'#373737', disconnected:'#20252B', stopped:'#262A30'}[state] || '#30343A';
  const ink = state === 'blocked' ? '#171C22' : '#FFFFFF';
  const symbols = {blocked:'?', error:'!', idle:'·', unknown:'?', disconnected:'×', stopped:'Ⅱ',
    missing:'—', replaced:'↻', exited:'—', unassigned:'+', invalid:'!'};
  let icon='';
  if(state==='working')icon=`<circle cx="32" cy="35" r="11" fill="none" stroke="#333" stroke-width="4"/><path d="M32 24 A11 11 0 0 1 43 35" fill="none" stroke="white" stroke-width="4" stroke-linecap="round" transform="rotate(${frame%12*30} 32 35)"/>`;
  else if(state==='done')icon='<path d="M19 34 L28 43 L46 25" fill="none" stroke="white" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>';
  else icon=`<text x="32" y="46" text-anchor="middle" font-size="30" font-weight="bold">${symbols[state]||''}</text>`;
  const oversized=typeof label==='string'&&new TextEncoder().encode(label).length>8192;
  const invalid=/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/u.test(label);
  const art=oversized?{error:'label-too-long'}:invalid?{error:'invalid-label'}:presentation.labelArt,offset=presentation.offset||0;
  const boundedLabel=art?.error==='label-too-long'||art?.error==='label-raster-limit'?'Name exceeds supported size':art?.error==='invalid-label'?'Name contains unsupported text':String(label||'Herdr').length>512?'Herdr session: full name scrolls in the header':label||'Herdr';
  let heading;
  if(art?.png){
    const y=1+(15-art.height)/2;
    if(art.width>58){
      const cycle=art.width+16;
      heading=`<image x="${3-offset}" y="${y}" width="${art.width}" height="${art.height}" href="data:image/png;base64,${art.png}"/><image x="${3-offset+cycle}" y="${y}" width="${art.width}" height="${art.height}" href="data:image/png;base64,${art.png}"/>`;
    }else heading=`<image x="${(64-art.width)/2}" y="${y}" width="${art.width}" height="${art.height}" href="data:image/png;base64,${art.png}"/>`;
  }else{
    const fallback=art?.error==='label-too-long'||art?.error==='label-raster-limit'?'NAME LIMIT':art?.error==='invalid-label'?'INVALID NAME':art?.error==='label-render-failed'?'NAME ERROR':label||'Herdr';
    heading=`<text x="3" y="12" font-size="${art?.error?8:10}" font-weight="bold" fill="white">${xml(fallback)}</text>`;
  }
  // The header ends at y17. Reserve x2..18,y20..36 for a larger body badge;
  // move only the remote primary symbol right, keeping both ink regions separate.
  const badge=presentation.remote?`<g data-remote="${presentation.remoteConnected?'connected':'offline'}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="21" width="14" height="10" rx="1.5"/><path d="M10 31v4m-4 0h8"/>${presentation.remoteConnected?'<path d="M6 26h8m-3-2 3 2-3 2"/>':'<path d="M3 21l14 14"/>'}</g>`:'';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><title>${xml(boundedLabel)}</title><defs><clipPath id="label-clip"><rect x="3" y="1" width="58" height="15"/></clipPath></defs><rect width="64" height="64" rx="4" fill="${background}"/><rect width="64" height="17" fill="#000" opacity=".32"/><g fill="${ink}" color="${ink}" font-family="DejaVu Sans, sans-serif"><g clip-path="url(#label-clip)">${heading}</g><g data-primary-symbol="true" transform="translate(${presentation.remote?7:0} 0)">${icon}</g><text x="32" y="60" text-anchor="middle" font-size="8" font-weight="bold">${captions[state]}</text>${badge}</g></svg>`;
}

export function lexical(a,b){
  // Explicit Unicode code-point order, NFC-normalized, case-sensitive; digits are lexical.
  const left=Array.from(String(a??'').normalize('NFC')),right=Array.from(String(b??'').normalize('NFC'));
  for(let i=0;i<Math.min(left.length,right.length);i++){
    const difference=left[i].codePointAt(0)-right[i].codePointAt(0);if(difference)return difference;
  }
  return left.length-right.length;
}

export function localAppTerminals(tree) {
  const results = [];
  for (const space of tree.spaces || []) {
    if (space.machine) continue;
    for (const tab of space.tabs || []) for (const terminal of tab.terminals || []) {
      const add = t => {
        if(typeof t==='string')t={terminal:t};
        if (validAddress(t.terminal)) {
          const spaceName=String(space.name??''),tabName=String(tab.name??''),terminalName=typeof t.name==='string'&&t.name.trim().length?t.name:tabName;
          results.push({address:t.terminal,status:t.status,spaceName,tabName,terminalName,
            appKey:JSON.stringify([space.id??spaceName,tab.id??tabName,t.pane??'',t.terminal]),
            label:`${spaceName} / ${tabName}`,pane:t.pane,app:t.app});
        }
        for (const sub of t.sub_agents || []) add(sub);
      };
      add(terminal);
    }
  }
  return results;
}

// All data comes from the local app's cached tree and local machine metadata.
// The current alias is a route, never an identity or part of the visible label.
export function appTerminals(tree,machines=[]) {
  const results=localAppTerminals(tree);
  for(const space of tree.spaces||[]){
    if(!validAlias(space.machine))continue;
    const matches=machines.filter(m=>m.name===space.machine);
    if(matches.length!==1)continue;
    const machine=matches[0];
    const unqualify=value=>{const t=typeof value==='string'?{terminal:value}:value;return {...t,terminal:validAddress(t.terminal)?t.terminal:typeof t.terminal==='string'&&t.terminal.startsWith(space.machine+'/')?t.terminal.slice(space.machine.length+1):'',sub_agents:(t.sub_agents||[]).map(unqualify)};};
    const local={...space,machine:null,tabs:(space.tabs||[]).map(tab=>({...tab,terminals:(tab.terminals||[]).map(unqualify)}))};
    for(const item of localAppTerminals({spaces:[local]}))results.push({...item,address:`${machine.name}/${item.address}`,machineId:machine.id,terminalId:item.address,remote:true});
  }
  return [...new Map(results.map(t=>[t.address,t])).values()];
}
