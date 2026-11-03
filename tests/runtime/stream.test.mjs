import {temporaryFixture} from './temp-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {CoreWatch,rpc} from '../../runtime/core.mjs';

const waitFor=(condition,timeout=5000)=>new Promise((resolve,reject)=>{
  const start=Date.now();const timer=setInterval(()=>{if(condition()){clearInterval(timer);resolve();}
    else if(Date.now()-start>timeout){clearInterval(timer);reject(new Error('Condition timed out'));}},20);
});
test('real socket: fragmented snapshot, status refresh, disconnect and reconnect',async()=>{
  const dir=temporaryFixture('runtime-stream-'),socketPath=process.platform==='win32'?String.raw`\\.\pipe\herdr-test-${process.pid}-${Date.now()}`:path.join(dir,'core.sock');
  let record={address:'t9',created_ms:123,state:'live',reported:true,status:{state:'working'}};
  let subscriber,deferred,delayGet=false;const sockets=new Set();const methods=[];
  const server=net.createServer(socket=>{
    sockets.add(socket);socket.on('close',()=>sockets.delete(socket));let buffer='';
    socket.on('data',chunk=>{buffer+=chunk;let end;
      while((end=buffer.indexOf('\n'))>=0){const request=JSON.parse(buffer.slice(0,end));buffer=buffer.slice(end+1);
        methods.push(request.method);assert.equal(request.params.terminal,'t9');
        const result=request.method==='events.subscribe'?{seq:1,terminals:[record]}:record;
        const reply=JSON.stringify({jsonrpc:'2.0',id:request.id,result})+'\n';
        if(request.method==='events.subscribe')subscriber=socket;
        const deliver=()=>{socket.write(reply.slice(0,12));setImmediate(()=>{if(!socket.destroyed)socket.write(reply.slice(12));});};
        if(delayGet && request.method==='terminal.get')deferred=deliver;else deliver();
      }
    });
  });
  await new Promise(resolve=>server.listen(socketPath,resolve));
  const watch=new CoreWatch(socketPath,'t9');
  try {
    watch.start();await waitFor(()=>watch.connected);assert.equal(watch.terminal.status.state,'working');
    record={...record,status:{state:'done'}};
    subscriber.write(JSON.stringify({jsonrpc:'2.0',method:'event',params:{seq:2,type:'status',terminal:'t9',data:{}}})+'\n');
    await waitFor(()=>watch.terminal?.status.state==='done');
    delayGet=true;
    subscriber.write(JSON.stringify({jsonrpc:'2.0',method:'event',params:{seq:3,type:'status',terminal:'t9',data:{}}})+'\n');
    await waitFor(()=>deferred);
    record={...record,status:{state:'idle'}};
    subscriber.write(JSON.stringify({jsonrpc:'2.0',method:'missed',params:{seq:4,terminals:[record]}})+'\n');
    await waitFor(()=>watch.terminal?.status.state==='idle');
    deferred();deferred=null;await waitFor(()=>!watch.fetching);
    assert.equal(watch.terminal.status.state,'idle','old RPC must not overwrite a newer missed snapshot');
    subscriber.write(JSON.stringify({jsonrpc:'2.0',method:'event',params:{seq:5,type:'status',terminal:'t9',data:{}}})+'\n');
    await waitFor(()=>deferred);
    subscriber.write(JSON.stringify({jsonrpc:'2.0',method:'event',params:{seq:6,type:'removed',terminal:'t9',data:{}}})+'\n');
    await waitFor(()=>watch.terminal===null);
    deferred();deferred=null;await waitFor(()=>!watch.fetching);
    assert.equal(watch.terminal,null,'old RPC must not resurrect a removed terminal');
    delayGet=false;
    subscriber.destroy();await waitFor(()=>!watch.connected);assert.equal(watch.terminal,null);
    record={...record,status:{state:'idle'}};
    await waitFor(()=>watch.connected);assert.equal(watch.terminal.status.state,'idle');
    assert.ok(methods.every(m=>['terminal.get','events.subscribe'].includes(m)));
    assert.equal((await rpc(socketPath,'terminal.get',{terminal:'t9'})).status.state,'idle');
  } finally {watch.stop();for(const s of sockets)s.destroy();await new Promise(resolve=>server.close(resolve));fs.rmSync(dir,{recursive:true});}
});
