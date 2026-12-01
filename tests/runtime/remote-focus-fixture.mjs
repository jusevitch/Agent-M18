// Actual plugin entrypoints with synthetic local app/core/OpenDeck only.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {EventEmitter} from 'node:events';
import {waitForPane} from '../../runtime/focus-retry.mjs';
export const settle=async()=>{for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));};
export async function focusFixture(runtime){
 const model=await import(new URL('model.mjs',runtime)),ui=await import(new URL('ui.mjs',runtime));
 const {MachineRegistry}=await import(new URL('core.mjs',runtime)),{Pager}=await import(new URL('pager.mjs',runtime));
 const state={now:0,machines:[{id:'fixture-core',name:'peer',state:'connected'}],focusCalls:[],requests:[],missing:false,holdRead:false,readReplies:[],machineError:false,
  records:[{machineId:'fixture-core',terminalId:'t1',created_ms:11,space:'A',name:'Shell',reported:false,status:null},{machineId:'fixture-core',terminalId:'t2',created_ms:12,space:'B',name:'Agent',reported:true,status:'working'},{machineId:null,terminalId:'t1',created_ms:13,space:'C',name:'Local shell',reported:false,status:null}]};
 const route=t=>t.machineId?`${state.machines.find(m=>m.id===t.machineId)?.name}/${t.terminalId}`:t.terminalId;
 const record=address=>{const item=state.records.find(t=>route(t)===address);return item&&!state.missing?{address,created_ms:item.created_ms,state:'live',reported:item.reported,status:item.status?{state:item.status}:null}:null;};
 const tree=()=>({spaces:state.records.map(t=>({name:t.space,machine:t.machineId?state.machines.find(m=>m.id===t.machineId)?.name:undefined,tabs:[{name:t.name,terminals:[{terminal:route(t),name:t.name,status:t.status}]}]}))});
 const base='/fixture',files=new Map([[base+'/runtime-config.json',JSON.stringify({schemaVersion:1,device:'test',deviceProfile:'/fixture/device.json',app:'/fixture/app',coreSocket:'/fixture/core.sock',activationMode:'gnome-shell-helper'})],[base+'/device.json','{"selected_profile":"Fixture"}'],[base+'/files.json','["plugin.mjs"]']]);
 const fakeFs={readFileSync:name=>files.get(name)??'fixture source',writeFileSync:(name,value)=>files.set(name,String(value)),renameSync:(from,to)=>{files.set(to,files.get(from));files.delete(from);}};
 let socket,next=1;const timers=new Map();
 class Socket{static OPEN=1;readyState=1;bufferedAmount=0;sent=[];handlers=new Map();constructor(){socket=this;}addEventListener(name,fn){this.handlers.set(name,fn);}send(value){this.sent.push(JSON.parse(value));}close(){this.readyState=3;}receive(value){return this.handlers.get('message')({data:JSON.stringify(value)});}}
 class Watch extends EventEmitter{constructor(_endpoint,address){super();this.address=address;this.generation=1;}start(){this.connected=true;this.terminal=record(this.address);}stop(){this.connected=false;this.terminal=null;}}
 class Lease{identity={startTime:'fixture-start',executable:'/fixture/node'};start(){this.token='a'.repeat(64);}stop(){this.token=null;}}
 class Labels extends ui.LabelCache{constructor(options){super({...options,render:async labels=>labels.map(label=>({label,width:10,height:10,png:'AAAA'}))});}}
 const rpc=async(_endpoint,method,params={})=>{
  state.requests.push({method,params});
  if(method==='machine.list'){if(state.machineError)throw Error('missing metadata');return {machines:structuredClone(state.machines)};}
  assert.ok(method==='events.subscribe'||(method==='terminal.get'&&model.validAddress(params.terminal)),'never forward a remote RPC');
  const value=record(params.terminal),reply=method==='events.subscribe'?{seq:1,terminals:value?[value]:[]}:value;
  if(state.holdRead&&params.terminal.includes('/'))return new Promise(resolve=>state.readReplies.push(()=>resolve(reply)));
  return reply;
 };
 const readTerminal=async(endpoint,address)=>{if(model.validAddress(address))return rpc(endpoint,'terminal.get',{terminal:address});const value=await rpc(endpoint,'events.subscribe',{terminal:address});return value.terminals.find(t=>t.address===address)||null;};
 const run=async(_app,args)=>{if(args[0]==='ls')return {stdout:JSON.stringify(tree())};assert.deepEqual(Array.from(args.slice(0,3)),['do','agent.focus','--terminal']);state.focusCalls.push(args.at(-1));return {stdout:'{}'};};
 const context={...model,...ui,fs:fakeFs,path,fileURLToPath,createHash,execFile(){},promisify:()=>run,
  discoverTerminals:model.appTerminals,CoreWatch:Watch,MachineRegistry,Pager,LabelCache:Labels,ActivationLease:Lease,activateHerdr:async()=> 'activated',activationAdapter:()=>({lease:new Lease(),activate:async()=> 'activated'}),instanceId:'fixture-instance',startedAt:'fixture-start',validateConfig:value=>value,rpc,readTerminal,WebSocket:Socket,performance:{now:()=>state.now},Buffer,AbortController,waitForPane,URL,TextEncoder,console:{log(){}},process:{argv:['node','plugin','-port','1','-pluginUUID',model.DIRECTORY],env:{},pid:1,on(){},exit(){}},
  setInterval(fn,ms){const id=next++;timers.set(id,{fn,ms,due:state.now+ms,repeat:true});return id;},clearInterval:id=>timers.delete(id),
  setTimeout(fn,ms){const id={unref:()=>timers.delete(id)};timers.set(id,{fn,ms,due:state.now+ms});return id;},clearTimeout:id=>timers.delete(id),spawn(){throw Error('Fixture cannot launch an app');}};
 context.startRenderLoop=fn=>ui.startRenderLoop(fn,{now:()=>state.now,setTimer:context.setTimeout,clearTimer:context.clearTimeout});
 const source=fs.readFileSync(new URL('plugin.mjs',runtime),'utf8').replace(/^import[^\n]*\n/gm,'').replaceAll('import.meta.url',JSON.stringify('file:///fixture/plugin.mjs'))+'\nglobalThis.audit={pollMachines,pollApp,setEnabled,focus,pager,watches,machines,shutdown};';
 vm.runInNewContext(source,context,{filename:'actual-plugin-focus-fixture.mjs'});
 const advance=async delta=>{const until=state.now+delta;while(true){const entry=[...timers].filter(([,timer])=>timer.ms<1000&&timer.due<=until).sort((a,b)=>a[1].due-b[1].due)[0];if(!entry)break;const [id,timer]=entry;state.now=timer.due;if(timer.repeat)timer.due+=timer.ms;else timers.delete(id);timer.fn();await settle();}state.now=until;await settle();};
 const key=index=>`test.Fixture.Keypad.${index}.0`;
 const event=(event,index,payload)=>socket.receive({event,action:model.ACTION,context:key(index),payload});
 for(let slot=0;slot<15;slot++)await event('willAppear',slot,{settings:{pageRole:'slot',slot}});
 context.audit.setEnabled(true);await settle();await context.audit.pollMachines();await context.audit.pollApp();await advance(300);
 const index=id=>context.audit.pager.visible.findIndex(t=>t.address===id);
 const focus=address=>context.audit.focus(key(index(address)));
 const caption=address=>{const image=socket.sent.filter(e=>e.event==='setImage'&&e.context===key(index(address))).at(-1);return Buffer.from(image.payload.image.split(',')[1],'base64').toString();};
 return {...context.audit,state,advance,focus,caption,model};
}
