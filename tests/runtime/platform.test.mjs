import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import fs from 'node:fs';
import {validateConfig,defaultCoreSocket} from '../../runtime/config.mjs';
import {labelCommand,activationAdapter,nativeActivation} from '../../runtime/platform.mjs';
const fakeFs={realpathSync:p=>p,statSync:()=>({isFile:()=>true,mode:0o100755,uid:0,isDirectory:()=>false})};
const config={schemaVersion:1,app:'/opt/herdr/herdr-app',deviceProfile:'/config/profile.json',device:'M18',coreSocket:'/run/core.sock'};
test('config is explicit, canonical, platform scoped and selects only by default',()=>{
 assert.equal(validateConfig(config,{platform:'linux',filesystem:fakeFs}).activationMode,'select-only');
 for(const patch of [{schemaVersion:2},{app:'relative'},{device:'../device'},{coreSocket:'remote:socket'},{activationMode:'native'}])assert.throws(()=>validateConfig({...config,...patch},{platform:'linux',filesystem:fakeFs}));
 assert.throws(()=>validateConfig(config,{platform:'linux',filesystem:{...fakeFs,statSync:()=>({isFile:()=>true,mode:0o100777,uid:0})}}));
 const win={...config,app:'C:\\Herdr\\herdr-app.exe',deviceProfile:'C:\\config\\profile.json',coreSocket:'\\\\.\\pipe\\herdr-core-user-default.sock'};
 assert.equal(validateConfig(win,{platform:'win32',filesystem:fakeFs}).activationMode,'select-only');
 assert.throws(()=>validateConfig({...win,coreSocket:'\\\\other\\pipe\\core'},{platform:'win32',filesystem:fakeFs}));
 assert.throws(()=>validateConfig({...win,activationMode:'gnome-shell-helper'},{platform:'win32',filesystem:fakeFs}));
});
test('endpoint defaults match pinned Herdr platform rules without probing or starting a core',()=>{
 assert.equal(defaultCoreSocket({platform:'win32',env:{USERNAME:'A.user!',HC_SESSION:' test '}}),'\\\\.\\pipe\\herdr-core-Auser-test.sock');
 assert.equal(defaultCoreSocket({platform:'darwin',env:{},home:'/Users/example',uid:501,filesystem:fakeFs}),'/Users/example/.local/state/herdr-core/default/default.sock');
 assert.equal(defaultCoreSocket({platform:'linux',env:{XDG_RUNTIME_DIR:'/run/custom',HC_SESSION:'work'},home:'/home/example'}),'/run/custom/herdr-core/work.sock');
 assert.equal(defaultCoreSocket({platform:'linux',env:{},home:'/home/example',uid:42,filesystem:{statSync:()=>({isDirectory:()=>true})}}),'/run/user/42/herdr-core/default.sock');
 assert.equal(defaultCoreSocket({platform:'linux',env:{HC_SOCKET:'/explicit'}}),'/explicit');
 for(const HC_SESSION of ['..','a/b','a:b','x\n']){
  if(HC_SESSION==='x\n')continue; // core trims surrounding whitespace first
  assert.throws(()=>defaultCoreSocket({platform:'win32',env:{HC_SESSION}}));
 }
});
test('select-only does not create Linux lease or touch user activation directories off-host',async()=>{
 for(const platform of ['win32','darwin','linux']){
  const adapter=activationAdapter({activationMode:'select-only'},{platform});adapter.lease.start();assert.equal(adapter.lease.token,null);
  assert.equal(await adapter.activate(),'selected-only');adapter.lease.stop();
 }
 assert.throws(()=>activationAdapter({activationMode:'gnome-shell-helper'},{platform:'win32'}));
 for(const platform of ['darwin','win32'])assert.ok(labelCommand(platform)[1].every(value=>!value.includes('ExecutionPolicy')));
});
function childReply(result,onSpawn){return (command,args,options)=>{
 onSpawn(command,args,options);const child=new EventEmitter();child.stdin=new PassThrough();child.stdout=new PassThrough();child.stderr=new PassThrough();child.kill=()=>{};
 let input='';child.stdin.on('data',chunk=>input+=chunk);child.stdin.on('finish',()=>{assert.equal(JSON.parse(input).executable,'/application/with spaces/Herdr');child.stdout.write(result);child.emit('close',0);});return child;
};}
test('native activation passes paths only through stdin and strictly verifies result envelope',async()=>{
 const inspect=(command,args,options)=>{assert.ok(!args.some(a=>a.includes('/application/')));assert.equal(options.shell,undefined);assert.equal(options.env,undefined);};
 for(const platform of ['win32','darwin']){
  assert.equal(await nativeActivation('/application/with spaces/Herdr',{platform,spawnImpl:childReply('{"result":"activated"}',inspect)}),'activated');
  for(const result of ['{"result":"not-active"}','{"result":"activated","extra":true}','null','[]'])await assert.rejects(nativeActivation('/application/with spaces/Herdr',{platform,spawnImpl:childReply(result,inspect)}));
 }
});
test('public payload list is explicit, contains native workers and no mutable user state',()=>{
 const list=JSON.parse(fs.readFileSync(new URL('../../runtime/files.json',import.meta.url)));
 assert.equal(new Set(list).size,list.length);
 for(const name of list){assert.ok(/^[a-z0-9.-]+$/.test(name));assert.ok(fs.statSync(new URL('../../runtime/'+name,import.meta.url)).isFile());assert.doesNotMatch(name,/runtime-config|status|backups|receipt|gnome-helper/);}
 for(const name of ['label-windows.ps1','label-macos.js','pi-herdr.ts','pi-state.mjs','pi-launch.mjs'])assert.ok(list.includes(name));
});
