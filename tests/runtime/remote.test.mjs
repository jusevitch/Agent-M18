import {temporaryFixture} from './temp-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {appTerminals,terminalIdentity,validRoute,validAddress,renderSvg,captions,viewState} from '../../runtime/model.mjs';
import {MachineRegistry,MACHINE_FRESH_MS,readTerminal,CoreWatch} from '../../runtime/core.mjs';
import {Pager} from '../../runtime/pager.mjs';
const machines=[{name:'studio',id:'core-a',state:'connected'},{name:'office',id:'core-b',state:'connected'}];
const space=(machine,terminal)=>({name:'Same space',machine,tabs:[{name:'Same tab',terminals:[{terminal,name:'Agent',status:'done'}]}]});
test('local cached app discovery qualifies duplicates without computer names in labels',()=>{
 const found=appTerminals({spaces:[space(null,'t1'),space('studio','studio/t1'),space('office','t1'),space('absent','absent/t1')]},machines);
 assert.deepEqual(found.map(t=>t.address),['t1','studio/t1','office/t1']);
 assert.ok(found.every(t=>t.label==='Same space / Same tab'));assert.deepEqual(found.map(t=>t.machineId),[undefined,'core-a','core-b']);
 for(const value of ['a/t1','a-b.c_2/tz'])assert.ok(validRoute(value));
 for(const value of ['a/t1/t2','../t1','a/t1\n','--flag','a;bad/t1'])assert.equal(validRoute(value),false);
 assert.equal(validAddress('studio/t1'),false);
});
test('identity survives alias rename but rejects machine reuse and creation replacement',()=>{
 const t={address:'studio/t1',machineId:'core-a',terminalId:'t1',created_ms:3,spaceName:'A',terminalName:'A'};
 assert.equal(terminalIdentity(t),terminalIdentity({...t,address:'renamed/t1'}));
 assert.notEqual(terminalIdentity(t),terminalIdentity({...t,machineId:'other'}));
 assert.notEqual(terminalIdentity(t),terminalIdentity({...t,created_ms:4}));
 const pager=new Pager();pager.update([{...t,machineId:'core-z'},{...t,machineId:'core-a'}]);assert.deepEqual(pager.items.map(t=>t.machineId),['core-a','core-z']);
 pager.update([{...t,address:'renamed/t1'}]);assert.equal(pager.items.length,1);
});
test('connection states and stale/failing metadata fail remote closed while local remains usable',()=>{
 const registry=new MachineRegistry(),target={terminal:'studio/t1',machineId:'core-a',terminalId:'t1'};
 registry.update({machines},100);assert.equal(registry.connected(target,100),true);
 assert.equal(registry.connected(target,100+MACHINE_FRESH_MS),false);assert.equal(registry.connected(target,99),false);
 for(const state of ['connecting','unreachable','needs_login','needs_update','unknown']){registry.update({machines:[{...machines[0],state}]},200);assert.equal(registry.connected(target,200),false);}
 registry.update({machines},300);registry.invalidate();assert.equal(registry.connected(target,300),false);assert.equal(registry.connected({terminal:'t1'},300),true);
 assert.throws(()=>registry.update({machines:[machines[0],machines[0]]},400));
 registry.update({machines:[{...machines[0],name:'renamed'}]},500);assert.equal(registry.connected(target,500),false);assert.equal(registry.connected({...target,terminal:'renamed/t1'},500),true);
});
test('remote OFFLINE overrides cached done; unreported agents remain UNKNOWN',()=>{
 const base={enabled:true,connected:false,address:'studio/t1',created:3,terminal:{created_ms:3,state:'live',reported:true,status:{state:'done'}}};
 assert.equal(viewState(base),'disconnected');assert.equal(viewState({...base,connected:true,terminal:{...base.terminal,reported:false}}),'unknown');
});
test('badge has a separate upper-left body region and distinct offline symbol in all states',()=>{
 for(const state of Object.keys(captions).filter(s=>s!=='empty')){
  const local=renderSvg(state,'Full label',0),online=renderSvg(state,'Full label',0,{remote:true,remoteConnected:true}),offline=renderSvg(state,'Full label',0,{remote:true,remoteConnected:false});
  assert.doesNotMatch(local,/data-remote/);assert.match(online,/data-remote="connected"/);assert.match(offline,/data-remote="offline"/);assert.notEqual(online,offline);
  assert.match(online,/<text x="32" y="60"[^>]+font-size="8"/);assert.match(online,/x="3" y="21" width="14" height="10"/);assert.match(online,/>[^<]+<\/text>/);
 }
 assert.doesNotMatch(renderSvg('empty','ignored',0,{remote:true}),/data-remote/);
});
const waitFor=(fn,limit=3000)=>new Promise((resolve,reject)=>{const start=Date.now(),timer=setInterval(()=>{if(fn()){clearInterval(timer);resolve();}else if(Date.now()-start>limit){clearInterval(timer);reject(Error('timeout'));}},10);});
test('real isolated local socket: remote snapshot/event refresh never forwards terminal.get',async()=>{
 const dir=temporaryFixture('runtime-remote-'),socketPath=process.platform==='win32'?String.raw`\\.\pipe\herdr-remote-test-${process.pid}-${Date.now()}`:path.join(dir,'core.sock'),sockets=new Set(),methods=[];
 let record={address:'studio/t1',created_ms:3,state:'live',reported:true,status:{state:'done'}},seq=1;
 const server=net.createServer(socket=>{sockets.add(socket);socket.on('close',()=>sockets.delete(socket));socket.on('error',()=>{});let buffer='';socket.on('data',chunk=>{buffer+=chunk;let end;while((end=buffer.indexOf('\n'))>=0){const request=JSON.parse(buffer.slice(0,end));buffer=buffer.slice(end+1);methods.push(request.method);assert.equal(request.method,'events.subscribe');assert.equal(request.params.terminal,'studio/t1');socket.write(JSON.stringify({id:1,result:{seq,terminals:record?[record]:[]}})+'\n');}});});
 await new Promise(resolve=>server.listen(socketPath,resolve));const watch=new CoreWatch(socketPath,'studio/t1');
 try{
  assert.equal((await readTerminal(socketPath,'studio/t1')).created_ms,3);watch.start();await waitFor(()=>watch.connected);assert.equal(watch.terminal.status.state,'done');
  record={...record,status:{state:'blocked'}};seq++;
  for(const socket of sockets)socket.write(JSON.stringify({method:'event',params:{seq,terminal:'studio/t1',type:'status',data:{}}})+'\n');
  await waitFor(()=>watch.terminal?.status.state==='blocked');
  record=null;seq++;for(const socket of sockets)socket.write(JSON.stringify({method:'event',params:{seq,terminal:'studio/t1',type:'removed',data:{}}})+'\n');
  await waitFor(()=>watch.terminal===null);assert.ok(methods.length>=3);assert.ok(methods.every(method=>method==='events.subscribe'));
 }finally{watch.stop();for(const socket of sockets)socket.destroy();await new Promise(resolve=>server.close(resolve));fs.rmSync(dir,{recursive:true});}
});
test('reconnect barriers are generation-bound, survive disappearance and need meaningful evidence',()=>{
 const registry=new MachineRegistry(),s={terminal:'studio/t1',machineId:'core-a',terminalId:'t1',created_ms:3};
 registry.update({machines},0);assert.equal(registry.needsEvidence(s),false);
 registry.update({machines:[{...machines[0],state:'unreachable'}]},10);const offline=registry.generation(s);
 registry.update({machines:[{...machines[0],state:'unreachable'}]},20);assert.equal(registry.generation(s),offline);
 registry.update({machines:[machines[0]]},30);assert.equal(registry.needsEvidence(s),true);
 registry.evidence(s,offline,30);assert.equal(registry.needsEvidence(s),true);
 registry.evidence(s,registry.generation(s),30);assert.equal(registry.needsEvidence(s),false);
 registry.update({machines:[]},40);registry.update({machines:[machines[0]]},50);assert.equal(registry.needsEvidence(s),true);
 assert.ok(registry.generations.size<=registry.machines.length);
});
