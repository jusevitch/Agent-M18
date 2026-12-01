import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build,manifest} from '../../scripts/build.mjs';
import {DIRECTORY,PROFILE,sha256,regular,walkFiles,zip} from '../../scripts/package-lib.mjs';
import {planInstall,install,rollback,recover,locations,control,defaultConfigDir,hasCustomCoreSocket} from '../../scripts/install.mjs';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const VERSION=JSON.parse(regular(path.join(ROOT,'package.json'))).version;
const WORK=path.join(ROOT,'.work');fs.mkdirSync(WORK,{recursive:true});
const labels={linux:'linux',darwin:'macos',win32:'windows'};
async function fixture(run){const dir=fs.mkdtempSync(path.join(WORK,'packaging-'));try{const output=path.join(dir,'dist');build({output});const pkg=path.join(output,'releases','herdr-m18-integration-'+VERSION+'-'+labels[process.platform]);const config=path.join(dir,'config');fs.mkdirSync(path.join(config,'profiles','18-SYNTHETIC'),{recursive:true});fs.writeFileSync(path.join(config,'profiles','18-SYNTHETIC.json'),JSON.stringify({selected_profile:'Unrelated'}));fs.writeFileSync(path.join(config,'preserve.txt'),'unrelated user data');const opts={package:pkg,'manifest-sha256':sha256(regular(path.join(pkg,'release.json'))),'config-dir':config,app:process.execPath,'core-socket':process.platform==='win32'?'\\\\.\\pipe\\synthetic-herdr.sock':path.join(dir,'synthetic.sock')};await run({dir,output,pkg,config,opts,plan:()=>planInstall(opts)});}finally{fs.rmSync(dir,{recursive:true,force:true});}}
function hashes(root){return Object.fromEntries(walkFiles(root).map(name=>[name,sha256(regular(path.join(root,name)))]));}

test('deterministic ZIPs, native single-root manifest and explicit payload contract',async()=>fixture(async({dir,output,pkg})=>{
 const first=build({output}),second=build({output:path.join(dir,'second')});assert.deepEqual(first.artifacts,second.artifacts);assert.equal(Object.keys(first.artifacts).length,5);const release=JSON.parse(regular(path.join(pkg,'release.json')));assert.equal(release.uuid,'local.herdr.m18.integration');assert.ok(!Object.keys(release.pluginFiles).some(name=>name==='runtime-config.json'||name.startsWith('gnome-helper/')));const m=manifest();assert.deepEqual([m.CodePathLin,m.CodePathMac,m.CodePathWin],['plugin.mjs','launch-macos.sh','plugin.mjs']);assert.ok(regular(path.join(output,'herdr-m18-integration-'+VERSION+'.streamDeckPlugin')).includes(Buffer.from(DIRECTORY+'/plugin.mjs')));assert.throws(()=>zip({'../escape':'bad'}));
}));
test('dry-run is mutation-free, pin tampering fails, install and rollback own only new files',async()=>fixture(async({config,opts,plan})=>{
 const before=hashes(config),p=await plan();assert.equal(install(p,{dryRun:true}).dryRun,true);assert.deepEqual(hashes(config),before);await assert.rejects(planInstall({...opts,'manifest-sha256':'0'.repeat(64)}),/pin mismatch/);assert.throws(()=>install(p),/Close OpenDeck/);install(p,{closed:true});assert.equal(JSON.parse(regular(path.join(config,'profiles','18-SYNTHETIC.json'))).selected_profile,'Unrelated');const profile=JSON.parse(regular(p.profile));assert.equal(profile.keys.filter(Boolean).length,17);assert.equal(profile.keys[15].settings.pageRole,'prev');assert.equal(profile.keys[17].settings.pageRole,'next');assert.equal(profile.keys[16],null);await assert.rejects(plan(),/overwritten/);const result=rollback(config,{closed:true});assert.equal(result.removed,true);assert.ok(fs.existsSync(path.join(result.backup,DIRECTORY,'runtime-config.json')));assert.equal(regular(path.join(config,'preserve.txt')).toString(),'unrelated user data');assert.ok(!fs.existsSync(p.plugin));
}));
test('interrupted fresh installation recovers before commit and preserves a committed receipt',async()=>{
 for(const point of ['journal','plugin','profile','receipt'])await fixture(async({config,plan})=>{const p=await plan();assert.throws(()=>install(p,{closed:true,failpoint:stage=>{if(stage===point)throw Error('interrupted');}}),/interrupted/);assert.ok(fs.existsSync(locations(config).journal));const result=recover(config);assert.equal(result.committed,point==='receipt');assert.equal(fs.existsSync(p.plugin),point==='receipt');assert.equal(fs.existsSync(p.profile),point==='receipt');assert.equal(fs.existsSync(locations(config).journal),false);});
});
test('interrupted removal restores all precommit moves and recognizes committed archive',async()=>{
 for(const point of ['remove-journal','remove-plugin','remove-profile','remove-receipt','remove-commit'])await fixture(async({config,plan})=>{const p=await plan();install(p,{closed:true});assert.throws(()=>rollback(config,{closed:true,failpoint:stage=>{if(stage===point)throw Error('interrupted');}}),/interrupted/);const result=recover(config);assert.equal(result.committed,point==='remove-commit');assert.equal(fs.existsSync(p.plugin),point!=='remove-commit');assert.equal(fs.existsSync(p.profile),point!=='remove-commit');assert.equal(fs.existsSync(p.receipt),point!=='remove-commit');});
});
test('later edits, symlink parents, malformed receipt identifiers and selected profile are preserved',async()=>fixture(async({config,plan})=>{
 const p=await plan();install(p,{closed:true});const original=regular(p.profile);fs.appendFileSync(p.profile,' ');assert.throws(()=>rollback(config,{closed:true}),/edited/);assert.ok(fs.existsSync(p.plugin));fs.writeFileSync(p.profile,original);const receipt=JSON.parse(regular(p.receipt));fs.writeFileSync(p.receipt,JSON.stringify({...receipt,id:'../../../escape'}));assert.throws(()=>rollback(config,{closed:true}),/Invalid installation receipt/);fs.writeFileSync(p.receipt,JSON.stringify(receipt));fs.writeFileSync(p.deviceProfile,JSON.stringify({selected_profile:PROFILE}));assert.throws(()=>rollback(config,{closed:true}),/Select another profile/);
}));
test('manual Start waits for asynchronous reload, retries registration, and verifies selected profile',async()=>fixture(async({config,plan})=>{
 const p=await plan();install(p,{closed:true});let clock=0,status={instanceId:'old-instance-identifier',startedAt:new Date().toISOString(),enabled:false,codeHashes:{}},reloadAt=null,startCount=0,switchAt=null;const names=JSON.parse(regular(path.join(p.plugin,'files.json')));const codeHashes=Object.fromEntries([...names,'runtime-config.json',...(p.platform==='darwin'?['runtime-node-path']:[])].map(name=>[name,p.owned[name]]));const calls=[];
 const runCommand=args=>{calls.push(args);if(args[0]==='--reload-plugin')reloadAt=clock+100;else if(args[0].includes('/start?')){startCount++;if(startCount===2)status={...status,enabled:true};}else if(args[0]==='--process-message')switchAt=clock+200;};
 const pause=async ms=>{clock+=ms;if(reloadAt!==null&&clock>=reloadAt){status={instanceId:'new-instance-identifier',startedAt:new Date().toISOString(),enabled:false,codeHashes};reloadAt=null;}if(switchAt!==null&&clock>=switchAt){status={...status,selectedProfile:PROFILE};switchAt=null;}};
 const result=await control('start',config,null,{runCommand,readStatus:()=>status,now:()=>clock,pause,timeout:3000});assert.equal(result.started,true);assert.equal(startCount,2);assert.equal(calls[0][0],'--reload-plugin');assert.equal(calls.at(-1)[0],'--process-message');assert.equal(result.selectedProfile,PROFILE);
}));
test('manual Start never sends a hidden link when reload has no verified fresh instance',async()=>fixture(async({config,plan})=>{
 install(await plan(),{closed:true});let clock=0;const calls=[];await assert.rejects(control('start',config,null,{runCommand:args=>calls.push(args),readStatus:()=>({instanceId:'old-instance-identifier',startedAt:new Date().toISOString(),enabled:false,codeHashes:{}}),now:()=>clock,pause:async ms=>{clock+=ms;},timeout:200}),/new verified bridge/);assert.equal(calls.length,1);
}));
test('platform paths and custom core socket detection use only local metadata',()=>{
 assert.equal(defaultConfigDir('linux',{XDG_CONFIG_HOME:'/synthetic/config'},'/unused'),'/synthetic/config/opendeck');assert.equal(defaultConfigDir('darwin',{},'/synthetic/home'),'/synthetic/home/Library/Application Support/opendeck');assert.equal(defaultConfigDir('win32',{APPDATA:'C:\\Synthetic\\Roaming'},'C:\\Unused'),'C:\\Synthetic\\Roaming\\opendeck');const dir=fs.mkdtempSync(path.join(WORK,'toml-'));try{fs.mkdirSync(path.join(dir,'herdr-core'));fs.writeFileSync(path.join(dir,'herdr-core','config.toml'),'# synthetic\nsocket = "/synthetic/custom.sock"\n');assert.equal(hasCustomCoreSocket({platform:'linux',env:{XDG_CONFIG_HOME:dir},home:'/unused'}),true);}finally{fs.rmSync(dir,{recursive:true});}
});
test('macOS dry run and install pin the exact Node executable without modifying the existing profile',{skip:process.platform==='win32'},async()=>fixture(async({output,config,opts})=>{
 const pkg=path.join(output,'releases','herdr-m18-integration-'+VERSION+'-macos');
 const p=await planInstall({...opts,package:pkg,'manifest-sha256':sha256(regular(path.join(pkg,'release.json')))}, {platform:'darwin'});
 const before=hashes(config);install(p,{dryRun:true});assert.deepEqual(hashes(config),before);
 install(p,{closed:true});
 const bytes=regular(path.join(p.plugin,'runtime-node-path'));
 assert.equal(bytes.toString(),fs.realpathSync(process.execPath)+'\n');
 assert.equal(sha256(bytes),p.owned['runtime-node-path']);
 assert.equal(fs.statSync(path.join(p.plugin,'runtime-node-path')).mode&0o777,0o600);
 assert.equal(JSON.parse(regular(p.deviceProfile)).selected_profile,'Unrelated');
 assert.equal(rollback(config,{closed:true}).removed,true);
}));
