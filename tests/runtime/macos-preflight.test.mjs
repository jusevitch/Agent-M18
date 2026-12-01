import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter,once} from 'node:events';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import {inflateSync} from 'node:zlib';
import {spawnSync} from 'node:child_process';
import {renderLabelBatch} from '../../runtime/ui.mjs';
import {rpc,CoreWatch} from '../../runtime/core.mjs';
import {waitForPane} from '../../runtime/focus-retry.mjs';
const label='Test 😀 机器人';
function split(value){
 const data=Buffer.from(JSON.stringify(value)+'\n');
 const i=data.indexOf(Buffer.from('😀'))+1;
 return [data.subarray(0,i),data.subarray(i)];
}
test('Darwin label worker accepts UTF-8 split in the middle of an emoji',async()=>{
 const expected=[{label,width:50,height:12,png:'AAAA'}];
 const spawnImpl=()=>{
  const child=new EventEmitter();
  Object.assign(child,{stdin:new EventEmitter(),stdout:new EventEmitter(),stderr:new EventEmitter(),kill(){}});
  child.stdin.end=()=>queueMicrotask(()=>{for(const bytes of split(expected))child.stdout.emit('data',bytes);child.emit('close',0);});
  return child;
 };
 assert.deepEqual(await renderLabelBatch([label],{platform:'darwin',spawnImpl}),expected);
});
test('socket RPC and live subscription preserve split UTF-8',{skip:process.platform==='win32'},async()=>{
 const dir=fs.mkdtempSync(path.join('/tmp','m18-utf-')),endpoint=path.join(dir,'s');
 const record={address:'t1',name:label,state:'live',created_ms:1};
 const server=net.createServer(socket=>{socket.once('data',data=>{
   const request=JSON.parse(data);const result=request.method==='events.subscribe'?{terminals:[record],seq:1}:record;
   const [first,second]=split({jsonrpc:'2.0',id:1,result});socket.write(first);setTimeout(()=>socket.write(second),25);
 });});
 const watch=new CoreWatch(endpoint,'t1');
 try{server.listen(endpoint);await once(server,'listening');
   assert.deepEqual(await rpc(endpoint,'terminal.get',{terminal:'t1'}),record);
   const changed=once(watch,'change');watch.start();await changed;
   assert.deepEqual(watch.terminal,record);
 }finally{watch.stop();await new Promise(resolve=>server.close(resolve));fs.rmSync(dir,{recursive:true,force:true});}
});
test('focus discovery stops at the total deadline under repeated timeouts',async()=>{
 let time=0;const probes=[];
 const result=await waitForPane(async timeout=>{probes.push(timeout);time+=timeout;throw Error('timeout');},()=>true,{now:()=>time,pause:async delay=>{time+=delay;}});
 assert.equal(result,false);assert.equal(time,2600);assert.deepEqual(probes,[850,850,600]);
});
test('focus discovery drops stale clicks, and an aborted wait is not failure',async()=>{
 let live=true,calls=0;
 assert.equal(await waitForPane(async()=>{calls++;live=false;return true;},()=>live),null);
 assert.equal(calls,1);
 const controller=new AbortController();
 assert.equal(await waitForPane(async()=>false,()=>true,{signal:controller.signal,pause:async()=>{controller.abort();throw Error('aborted');}}),null);
});
test('macOS launcher works without GUI PATH and passes literal arguments',{skip:process.platform==='win32'},()=>{
 const dir=fs.mkdtempSync(path.join('/tmp','m18 launch-'));
 try{
  const launcher=path.join(dir,'launch-macos.sh');
  fs.copyFileSync(new URL('../../runtime/launch-macos.sh',import.meta.url),launcher);
  const node=path.join(dir,'literal node');fs.symlinkSync(process.execPath,node);
  fs.writeFileSync(path.join(dir,'runtime-node-path'),node+'\n');
  fs.writeFileSync(path.join(dir,'plugin.mjs'),'console.log(JSON.stringify(process.argv.slice(2)))');
  const r=spawnSync('/bin/sh',[launcher,'-port','1024','name with spaces','$(not-a-command)'],{env:{PATH:'/nonexistent'},encoding:'utf8'});
  assert.equal(r.status,0,r.stderr);assert.deepEqual(JSON.parse(r.stdout),['-port','1024','name with spaces','$(not-a-command)']);
  fs.writeFileSync(path.join(dir,'runtime-node-path'),'relative-node\n');
  assert.match(spawnSync('/bin/sh',[launcher],{encoding:'utf8'}).stderr,/Invalid Node/);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('native AppKit renderer produces a bounded PNG for non-ASCII titles',{skip:process.platform!=='darwin'},async()=>{
 const [tile,wide]=await renderLabelBatch([label,'W'.repeat(40)]);
 assert.ifError(tile.error);assert.ifError(wide.error);
 assert.equal(Buffer.from(tile.png,'base64').subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.ok(tile.height>=1&&tile.height<=15);
 assert.ok(wide.width>58);
 for(const image of [tile,wide]){
  const bytes=Buffer.from(image.png,'base64'),parts=[];
  for(let i=8;i<bytes.length;){const n=bytes.readUInt32BE(i);if(bytes.toString('ascii',i+4,i+8)==='IDAT')parts.push(bytes.subarray(i+8,i+8+n));i+=12+n;}
  assert.ok(inflateSync(Buffer.concat(parts)).some(x=>x!==0),'label PNG must not be blank');
 }
});
