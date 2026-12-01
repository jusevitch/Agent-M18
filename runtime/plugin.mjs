import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {CoreWatch,rpc,readTerminal,MachineRegistry} from './core.mjs';
import {Pager} from './pager.mjs';
import {waitForPane} from './focus-retry.mjs';
import {LabelCache,renderLabelBatch,marqueeOffset,animates,FRAME_MS,TICK_MS,MAX_VISIBLE,ImageBudget,MAX_BUFFERED_BYTES,MAX_IMAGE_BYTES,startRenderLoop} from './ui.mjs';
import {activationAdapter,instanceId,startedAt} from './platform.mjs';
import {validateConfig} from './config.mjs';
import {ACTION,DIRECTORY,validAddress,validRoute,FinishedHold, focusedTerminal, viewState,renderSvg,appTerminals as discoverTerminals,terminalIdentity} from './model.mjs';

const run=promisify(execFile), root=path.dirname(fileURLToPath(import.meta.url));
let config;
try{config=validateConfig(JSON.parse(fs.readFileSync(path.join(root,'runtime-config.json'),'utf8')));}
catch{throw new Error('Herdr M18 runtime configuration is missing or invalid. Run the documented installer/doctor; no monitoring started.');}
const args={};for(let i=2;i<process.argv.length;i+=2)args[process.argv[i]]=process.argv[i+1];
if (!/^\d+$/.test(args['-port']||'') || args['-pluginUUID']!==DIRECTORY) throw new Error('OpenDeck launch arguments required');
const ws=new WebSocket(`ws://127.0.0.1:${args['-port']}`);
const instances=new Map(), watches=new Map();
const activation=activationAdapter(config),activationLease=activation.lease;
const payloadFiles=JSON.parse(fs.readFileSync(path.join(root,'files.json'),'utf8'));
const codeHashes=Object.fromEntries([...payloadFiles,'runtime-config.json',...(process.platform==='darwin'?['runtime-node-path']:[])].map(name=>[name,createHash('sha256').update(fs.readFileSync(path.join(root,name))).digest('hex')]));
let selectedProfile=null;
function refreshProfile(){
  try{selectedProfile=JSON.parse(fs.readFileSync(config.deviceProfile,'utf8')).selected_profile;}catch{selectedProfile=null;}
}
refreshProfile();
const active=context=>typeof selectedProfile==='string'&&context.startsWith(`${config.device}.${selectedProfile}.Keypad.`);
const activeInstances=()=>[...instances].filter(([context])=>active(context));
let savedOrder=[];try{savedOrder=JSON.parse(fs.readFileSync(path.join(root,'page-order.json'),'utf8'));}catch{}
const pager=new Pager(Array.isArray(savedOrder)?savedOrder:[]);
let enabled=false,appTerminals=[],appAvailable=false,polling=false,ending=false,epoch=0,focusSequence=0;
const animationStarted=performance.now();
const imageBudget=new ImageBudget();
const machines=new MachineRegistry();
const finishedHold=new FinishedHold();
const finishIdentity=s=>s?.terminal&&s.created_ms!=null
  ?JSON.stringify([terminalIdentity(s),machines.generation(s)]):null;
const acknowledge=s=>finishedHold.acknowledge(s?.terminal,finishIdentity(s));
const macFocusScript=fileURLToPath(new URL('./activate-macos.js',import.meta.url));
let machinePolling=null, focusJob=null;
const labelCache=new LabelCache({render:(labels,options)=>renderLabelBatch(labels,{...options,python:config.python}),onChange:()=>renderAll()});
const lcdInstances=()=>activeInstances().filter(([,v])=>!['prev','next'].includes(v.settings.pageRole)).slice(0,MAX_VISIBLE);
const paged=()=>activeInstances().some(([,v])=>v.settings.pageRole);
function settingsFor(v){
  if(v.settings.pageRole!=='slot'){
    const s=v.settings,m=machines.machines.find(m=>m.id===s.machineId);
    return m&&validAddress(s.terminalId)?{...s,terminal:`${m.name}/${s.terminalId}`} : s;
  }
  const t=pager.at(v.settings.slot);
  return t?{terminal:t.address,created_ms:t.created_ms,label:t.label,machineId:t.machineId,terminalId:t.terminalId,remote:t.remote}:{};
}
const send=(event,context,payload)=>{
  if(ws.readyState!==WebSocket.OPEN)return false;
  try{
    const message=JSON.stringify({event,context,payload});
    if(event==='setImage'){
      const bytes=Buffer.byteLength(message);
      if(bytes>MAX_IMAGE_BYTES||(ws.bufferedAmount||0)+bytes>MAX_BUFFERED_BYTES)return false;
    }
    ws.send(message);return true;
  }catch{return false;}
};
const log=message=>{console.log(new Date().toISOString(),message);};
const stateFor=settings=>{
  const watch=watches.get(settings.terminal);
  const state=viewState({enabled,address:settings.terminal,created:settings.created_ms,
    connected:appAvailable&&watch?.connected&&machines.connected(settings,performance.now()),terminal:watch?.terminal,
    appState:appTerminals.find(t=>t.address===settings.terminal)?.status});
  const actual=['working','done','idle','blocked','error'].includes(state)&&machines.needsEvidence(settings)?'unknown':state;
  return finishedHold.state(settings.terminal,finishIdentity(settings),actual);
};
function diagnostics() {
  const data={instanceId,startedAt,pid:process.pid,processStartTime:activationLease.identity.startTime,executable:activationLease.identity.executable,codeHashes,updated:new Date().toISOString(),enabled,appAvailable,
    selectedProfile,page:pager.page+1,pages:pager.pages,sessionCount:pager.items.length,watchCount:watches.size,
    instances:activeInstances().map(([context,v])=>{const s=settingsFor(v);return {context,role:v.settings.pageRole||'manual',terminal:s.terminal||'',label:s.label||'',created_ms:s.created_ms,state:stateFor(s)};}),
    terminals:appTerminals.map(t=>({address:t.address,label:t.label,status:t.status})),
    lastFocus:diagnostics.lastFocus||null};
  const target=path.join(root,'runtime-status.json');
  try{fs.writeFileSync(target+'.tmp',JSON.stringify(data,null,2),{mode:0o600});fs.renameSync(target+'.tmp',target);}
  catch(error){if(!ending)log(`Diagnostics unavailable: ${error.code||'write failed'}`);}
}
let diagnosticTimer=null;
function scheduleDiagnostics(){
  if(diagnosticTimer!==null||ending)return;
  diagnosticTimer=setTimeout(()=>{diagnosticTimer=null;diagnostics();},200);
}
function syncWatches() {
  const needed=new Map(enabled?lcdInstances().map(([,v])=>settingsFor(v)).filter(s=>validRoute(s.terminal)).map(s=>[s.terminal,`${terminalIdentity(s)}:${machines.generation(s)}`]):[]);
  for(const [address,watch] of watches)if(!needed.has(address)||watch.boundIdentity!==needed.get(address)){watch.stop();watches.delete(address);}
  for(const [address,identity] of needed)if(!watches.has(address)){
    const watch=new CoreWatch(config.coreSocket,address);watch.boundIdentity=identity;watches.set(address,watch);
    const settings=lcdInstances().map(([,v])=>settingsFor(v)).find(s=>s.terminal===address),machineGeneration=machines.generation(settings);
    watch.on('evidence',()=>{if(watches.get(address)===watch&&watch.terminal?.created_ms===settings.created_ms)machines.evidence(settings,machineGeneration,performance.now());});
    watch.on('change',()=>renderAll());watch.start();
  }
}
function presentationFor(v){
  const settings=settingsFor(v),state=v.settings.pageRole==='slot'&&!settings.terminal?'empty':stateFor(settings);
  const label=String(settings.label||(v.settings.pageRole?'Empty':'Herdr'));
  return {settings,state,label};
}
function frameCandidate(context,v,index,now){
  const {settings,state,label}=presentationFor(v),labelArt=labelCache.get(label);
  const animated=enabled&&appAvailable&&animates(state);
  const frame=state==='working'&&animated?Math.floor((now-animationStarted)/FRAME_MS)%12:0;
  const offset=animated&&labelArt?.width?marqueeOffset(labelArt.width,terminalIdentity(settings),now,animationStarted):0;
  const displayedIdentity=settings.terminal?terminalIdentity(settings):null;
  const remoteConnected=machines.connected(settings,now);
  const semantic=JSON.stringify([displayedIdentity,state,label,!!settings.remote,remoteConnected]);
  const artChanged=labelArt!==v.lastArt;
  const signature=JSON.stringify([semantic,frame,offset]);
  if(!artChanged&&signature===v.last)return null;
  return {context,v,index,lastSent:v.lastSent,urgent:artChanged||semantic!==v.lastSemantic||!v.last,settings,state,label,labelArt,
    animated,frame,offset,displayedIdentity,semantic,signature,remoteConnected};
}
function renderTick(now=performance.now()){
  // Recompute only latest frames: no queued obsolete status or animation images.
  const candidates=lcdInstances().map(([context,v],index)=>frameCandidate(context,v,index,now)).filter(Boolean);
  for(const item of imageBudget.select(candidates,now,ws.bufferedAmount||0)){
    const {context,v,settings,state,label,labelArt,animated,frame,offset,displayedIdentity,semantic,signature,remoteConnected}=item;
    if(!send('setImage',context,{image:'data:image/svg+xml;base64,'+Buffer.from(renderSvg(state,label,frame,{labelArt,offset,remote:settings.remote,remoteConnected})).toString('base64'),target:0}))continue;
    v.last=signature;v.lastArt=labelArt;v.lastSemantic=semantic;v.lastSent=now;v.displayedIdentity=animated?displayedIdentity:null;
    if(v.state!==state){v.state=state;log(`${settings.terminal||'unassigned'}: ${state}`);}
  }
}

function renderAll(){
  const visible=lcdInstances();
  const labels=enabled&&appAvailable?visible.map(([,v])=>presentationFor(v)).filter(p=>animates(p.state)).map(p=>p.label):[];
  if(labels.length)labelCache.ensure(labels);else labelCache.stop();
  // Only the shared bounded scheduler emits images; events coalesce to latest state.
  scheduleDiagnostics();
}

function inspector(context){const v=instances.get(context);send('sendToPropertyInspector',context,{enabled,appAvailable,terminals:appTerminals,settings:v?settingsFor(v):{},pageRole:v?.settings.pageRole,page:pager.page+1,pages:pager.pages});}
async function pollMachines(fresh=false){
  if(!enabled)return;
  if(machinePolling){await machinePolling;if(fresh&&enabled)return pollMachines();return;}
  const generation=epoch;
  machinePolling=(async()=>{
    try{const data=await rpc(config.coreSocket,'machine.list',{},1500);if(generation===epoch&&enabled)machines.update(data,performance.now());}
    catch{if(generation===epoch)machines.invalidate();}
    finally{machinePolling=null;syncWatches();renderAll();}
  })();
  return machinePolling;
}
async function pollApp() {
  refreshProfile();syncWatches();
  if(!enabled || polling)return;
  polling=true;
  const generation=epoch;
  try{
    const {stdout}=await run(config.app,['ls'],{timeout:3000,maxBuffer:2e6});
    // Retain known route ownership for app-cached spaces during missing metadata;
    // these fallback entries can discover an old identity but cannot authorize it.
    const discoveryMachines=[...machines.machines];
    for(const previous of pager.items.filter(t=>t.remote)){
      const name=previous.address.split('/')[0];
      if(!discoveryMachines.some(m=>m.name===name))discoveryMachines.push({name,id:previous.machineId});
    }
    const tree=JSON.parse(stdout);
    let focus=null;
    if(process.platform==='darwin'&&finishedHold.pending){
      try{
        const [status,front]=await Promise.all([
          run(config.app,['status'],{timeout:700,maxBuffer:128e3}),
          run('/usr/bin/osascript',['-l','JavaScript',macFocusScript,'--query-frontmost',config.app],{timeout:700,maxBuffer:4096}),
        ]);
        if(JSON.parse(front.stdout).foreground===true)
          focus=focusedTerminal(tree,JSON.parse(status.stdout),discoveryMachines);
      }catch{} // Unconfirmed focus never acknowledges a completion.
    }
    const discovered=discoverTerminals(tree,discoveryMachines);
    const routeConflicts=[];
    const owned=discovered.filter(t=>{
      const previous=t.remote&&pager.items.find(p=>p.remote&&p.address===t.address&&p.machineId!==t.machineId&&p.appKey===t.appKey);
      if(previous){routeConflicts.push(previous);return false;}return true;
    });
    let records=[];
    if(paged()){
      // Four local-socket reads at once; qualified routes read mirrored snapshots
      // through events.subscribe, never terminal.get/list which forwards remotely.
      let cursor=0;
      await Promise.all(Array.from({length:Math.min(4,owned.length)},async()=>{
        while(cursor<owned.length){const t=owned[cursor++];
          try{const r=await readTerminal(config.coreSocket,t.address);if(r?.state==='live')records.push({...t,created_ms:r.created_ms});
            else if(t.remote&&!machines.connected(t,performance.now())){const previous=pager.items.find(p=>p.machineId===t.machineId&&p.terminalId===t.terminalId);if(previous)records.push({...t,created_ms:previous.created_ms});}}
          catch(error){if(!t.remote)throw error;const previous=pager.items.find(p=>p.machineId===t.machineId&&p.terminalId===t.terminalId);if(previous)records.push({...t,created_ms:previous.created_ms});}
        }
      }));
      if(discovered.some(t=>t.remote))await pollMachines(true);
      // Reconfirm alias ownership after asynchronous mirror reads. A renamed or
      // reused alias must never bind a new core to an old stable identity.
      records=records.filter(t=>!t.remote||machines.machines.some(m=>m.id===t.machineId&&t.address===`${m.name}/${t.terminalId}`));
      for(const previous of pager.items.filter(t=>t.remote)){
        const known=machines.machines.find(m=>m.id===previous.machineId);
        const stillListed=owned.some(t=>t.machineId===previous.machineId&&t.terminalId===previous.terminalId);
        if((!machines.valid||(known&&known.state!=='connected')||(!known&&stillListed))&&!records.some(t=>terminalIdentity(t)===terminalIdentity(previous)))records.push(previous);
      }
      for(const previous of routeConflicts)if(!records.some(t=>terminalIdentity(t)===terminalIdentity(previous)))records.push(previous);
    }
    if(generation!==epoch || !enabled)return;
    appTerminals=owned;appAvailable=true;
    if(paged()){
      const before=JSON.stringify(pager.order);pager.update(records);
      if(JSON.stringify(pager.order)!==before){const target=path.join(root,'page-order.json');fs.writeFileSync(target+'.tmp',JSON.stringify(pager.order));fs.renameSync(target+'.tmp',target);}
      syncWatches();
    }
    if(focus){
      const selected=lcdInstances().map(([,v])=>settingsFor(v))
        .find(s=>s.terminal===focus.address&&s.machineId===focus.machineId);
      const live=selected&&watches.get(selected.terminal);
      if(live?.connected&&live.terminal?.state==='live'&&live.terminal.created_ms===selected.created_ms)
        acknowledge(selected);
    }
  }
  catch{appTerminals=[];appAvailable=false;}
  finally{polling=false;renderAll();}
}
async function focus(context) {
  const v=instances.get(context);if(!v)return;
  const settings=settingsFor(v),address=settings.terminal,watch=watches.get(address);
  if(focusJob?.context===context&&!focusJob.controller.signal.aborted&&focusJob.current())return;
  focusJob?.controller.abort();
  const sequence=++focusSequence,displayedIdentity=terminalIdentity(settings),machineGeneration=machines.generation(settings),watchGeneration=watch?.generation;
  // Status evidence controls UNKNOWN/DONE, not whether a verified live pane can be selected.
  // A connection-generation change still cancels this pending click across asynchronous reads.
  const current=()=>{
    refreshProfile();const now=instances.get(context),s=now&&settingsFor(now);
    return sequence===focusSequence&&enabled&&appAvailable&&active(context)&&now?.displayedIdentity===displayedIdentity
      &&s?.terminal===address&&terminalIdentity(s)===displayedIdentity&&machines.connected(s,performance.now())
      &&machines.generation(s)===machineGeneration&&watches.get(address)===watch&&watch?.connected&&watch.generation===watchGeneration
      &&watch.terminal?.state==='live'&&watch.terminal.created_ms===settings.created_ms;
  };
  if(!current() || !validRoute(address) || !watch?.connected || !watch.terminal || watch.terminal.state!=='live'
    || (settings.created_ms && settings.created_ms!==watch.terminal.created_ms)) {
    send('showAlert',context);return;
  }
  acknowledge(settings);
  renderAll();
  const controller=new AbortController(),job={context,current,controller};
  focusJob=job;
  try {
    const found=await waitForPane(async (timeout,signal)=>{
      const {stdout}=await run(config.app,['ls'],{timeout,signal,maxBuffer:2e6});
      return discoverTerminals(JSON.parse(stdout),machines.machines).some(t=>t.address===address&&t.machineId===settings.machineId);
    },current,{signal:controller.signal});
    if(found===null)return;
    if(!found)throw new Error('Terminal has no pane in the local Herdr app');
    if(!current())return; // Stop, page change, replacement or removal cancels pending focus.
    const fresh=await readTerminal(config.coreSocket,address);
    if(settings.remote)await pollMachines(true);
    if(!current() || fresh?.state!=='live' || fresh.created_ms!==settings.created_ms)return;
    await run(config.app,['do','agent.focus','--terminal',address],{timeout:3000,signal:controller.signal,maxBuffer:2e6});
    if(!current())return;
    const focusResult={terminal:address,time:new Date().toISOString(),result:'selected',activation:'selected-only'};
    diagnostics.lastFocus=focusResult;
    if(config.activationMode!=='select-only'&&current()){
      try{focusResult.activation=await activation.activate();}
      catch(error){focusResult.activation='failed';focusResult.activationError=error.message.split('\n')[0];send('showAlert',context);log(`Session selected, but ${focusResult.activationError}`);}
    }
    await pollApp();log(`Selected ${address}`);
  } catch(error){if(!current()||controller.signal.aborted)return;diagnostics.lastFocus={terminal:address,time:new Date().toISOString(),result:'failed'};send('showAlert',context);log(`Focus failed for ${address}: ${error.message.split('\n')[0]}`);}
  finally{if(focusJob===job)focusJob=null;diagnostics();}
}
function setEnabled(value){
  focusJob?.controller.abort();
  for(const v of instances.values()){v.displayedIdentity=null;v.last='';}
  epoch++;machines.invalidate();finishedHold.clear();labelCache.stop();activationLease.stop();enabled=false;
  if(value){try{activationLease.start();enabled=true;}catch(error){log(`Start refused: ${error.message}`);}}
  syncWatches();renderAll();if(enabled){pollMachines().then(pollApp);pollApp();}log(enabled?'Started manually':'Stopped');diagnostics();
}
ws.addEventListener('open',()=>{ws.send(JSON.stringify({event:args['-registerEvent']||'registerPlugin',uuid:DIRECTORY}));log('Connected to OpenDeck; waiting for manual Start');diagnostics();});
ws.addEventListener('message',async ({data})=>{
  try {
    const e=JSON.parse(data);
    refreshProfile();
    if(e.event==='didReceiveDeepLink') {
      const url=new URL(e.payload.url),operation=url.pathname.split('/').at(-1);
      if(operation==='start')setEnabled(true);
      if(operation==='stop')setEnabled(false);
      return;
    }
    if(e.action!==ACTION)return;
    if(e.event==='willAppear'||e.event==='didReceiveSettings'){
      const old=instances.get(e.context);
      // OpenDeck can send settings for inactive profiles. Only willAppear makes
      // an instance visible; a settings echo must not resurrect a hidden key.
      if(e.event==='didReceiveSettings'&&!old)return;
      instances.set(e.context,{settings:e.payload.settings||{},last:'',lastSemantic:old?.lastSemantic,lastSent:old?.lastSent,displayedIdentity:old?.displayedIdentity,state:old?.state});syncWatches();renderAll();
    } else if(e.event==='willDisappear'){instances.delete(e.context);syncWatches();renderAll();}
    else if(e.event==='keyDown'){
      const role=instances.get(e.context)?.settings.pageRole;
      if(['prev','next'].includes(role)){if(enabled&&active(e.context)){pager.move(role==='next'?1:-1);if(focusJob&&!focusJob.current())focusJob.controller.abort();syncWatches();renderAll();}}
      else await focus(e.context);
    }
    else if(e.event==='propertyInspectorDidAppear')inspector(e.context);
    else if(e.event==='sendToPlugin') {
      if(e.payload?.operation==='refresh'){await pollApp();inspector(e.context);}
      if(e.payload?.operation==='start'){setEnabled(true);await pollApp();inspector(e.context);}
      if(e.payload?.operation==='stop'){setEnabled(false);inspector(e.context);}
      if(e.payload?.operation==='bind') {
        if(instances.get(e.context)?.settings.pageRole)return;
        const address=e.payload.terminal;
        const target=appTerminals.find(t=>t.address===address);
        if(!validRoute(address) || !target)return;
        // Bind address and creation epoch, so a replacement terminal cannot silently inherit a key.
        const record=await readTerminal(config.coreSocket,address);if(!record)return;
        const settings={terminal:address,created_ms:record.created_ms,label:String(e.payload.label||address),remote:target.remote,machineId:target.machineId,terminalId:target.terminalId};
        send('setSettings',e.context,settings);instances.set(e.context,{settings,last:''});syncWatches();renderAll();inspector(e.context);
      }
    }
  } catch(error){log(`Event failed: ${error.message.split('\n')[0]}`);}
});
const stopImageLoop=startRenderLoop(renderTick);
const appTimer=setInterval(pollApp,1000);
const machineTimer=setInterval(pollMachines,1000);
function shutdown(){if(ending)return;ending=true;enabled=false;focusJob?.controller.abort();if(diagnosticTimer!==null)clearTimeout(diagnosticTimer);diagnostics();machines.invalidate();labelCache.dispose();activationLease.stop();for(const w of watches.values())w.stop();renderAll();stopImageLoop();clearInterval(appTimer);clearInterval(machineTimer);ws.close();setTimeout(()=>process.exit(0),100).unref();}
ws.addEventListener('close',shutdown);ws.addEventListener('error',()=>log('OpenDeck connection error'));
process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);

process.on('exit',()=>activationLease.stop());
