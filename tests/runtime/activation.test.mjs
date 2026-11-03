import {temporaryFixture} from './temp-fixture.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn,spawnSync} from 'node:child_process';
import {APP_ID,COOLDOWN_US,TOKEN_PATTERN,targetFor,belongsTo,authorized,activationPlan,sameIdentity} from '../../runtime/gnome-helper/policy.js';
import {activateHerdr,ACTIVATION_CLIENT} from '../../runtime/activation.mjs';
import {ActivationLease,readLease} from '../../runtime/activation-auth.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const EXPECTED_EXECUTABLE='/opt/herdr/herdr-app';
const token='a'.repeat(64), other='b'.repeat(64);
const identity=pid=>({pid,startTime:'123',executable:EXPECTED_EXECUTABLE,inode:'1',device:1});
const window=(pid=1,type=0,client=1)=>({get_pid:()=>pid,get_window_type:()=>type,get_client_type:()=>client,get_transient_for:()=>null});
const w=window();
const apps=(windows=[w],id=APP_ID)=>({lookup_app:requested=>{assert.equal(requested,APP_ID);return {get_id:()=>id,get_windows:()=>windows};}});
const target=(windows=[w],resolver=identity)=>targetFor(apps(windows),0,false,resolver,1,EXPECTED_EXECUTABLE);

test('target policy fails closed without resolver/client type; verifies native executable before ambiguity',()=>{
  assert.equal(target().window,w);
  assert.equal(targetFor(apps(),0,false).result,'missing');
  assert.equal(targetFor(apps(),0,true,identity,1,EXPECTED_EXECUTABLE).result,'locked');
  assert.equal(target([]).result,'missing');
  assert.equal(target([w,window(2)]).result,'ambiguous');
  assert.equal(targetFor(apps([w],'another.desktop'),0,false,identity,1,EXPECTED_EXECUTABLE).result,'missing');
  assert.equal(target([w,window(2)],pid=>pid===1?identity(pid):{...identity(pid),executable:'/tmp/spoof'}).window,w);
  assert.equal(target([window(1,0,0)]).result,'missing');
  assert.equal(target([w],()=>null).result,'missing');
  assert.equal(target([w],()=>{throw Error('proc unavailable');}).result,'missing');
  assert.equal(target([w],pid=>({...identity(pid),executable:EXPECTED_EXECUTABLE+' (deleted)'})).result,'missing');
  assert.equal(target([w],pid=>({...identity(pid),pid:pid+1})).result,'missing');
});
test('authorization checks every exact-format token and does not accept coercion',()=>{
  assert.equal(authorized(token,token),true);
  for(const value of [null,undefined,'',token.slice(1),token+'a',token.toUpperCase(),other,{toString:()=>token}])
    assert.equal(authorized(value,token),false);
  assert.equal(authorized(token,null),false);assert.ok(TOKEN_PATTERN.test(token));
});
test('planner orders auth, target, modal no-op, singleflight and 250000us cooldown',()=>{
  const args={token,expectedToken:token,target:target(),focused:null,now:1e6,lastActivation:0};
  assert.equal(activationPlan(args),'activate');assert.equal(COOLDOWN_US,250000);
  assert.equal(activationPlan({...args,token:other,target:{result:'locked'}}),'unauthorized');
  assert.equal(activationPlan({...args,target:{result:'locked'}}),'locked');
  const modal={get_transient_for:()=>w};
  assert.equal(activationPlan({...args,focused:modal,modal:true}),'already-active');
  assert.equal(activationPlan({...args,modal:true}),'modal');
  assert.equal(activationPlan({...args,pending:true}),'busy');
  assert.equal(activationPlan({...args,lastActivation:750001}),'cooldown');
  assert.equal(activationPlan({...args,lastActivation:750000}),'activate');
  assert.equal(activationPlan({...args,now:NaN}),'cooldown');
});
test('foreground ancestry is bounded and original kernel process identity is compared',()=>{
  assert.equal(belongsTo(w,w),true);assert.equal(belongsTo(null,w),false);
  assert.equal(belongsTo({get_transient_for:()=>w},w),true);
  const cycle={get_transient_for:()=>cycle};assert.equal(belongsTo(cycle,w),false);
  assert.equal(sameIdentity(identity(1),identity(1)),true);
  for(const replacement of [{pid:2},{startTime:'124'},{executable:'/elsewhere'},{inode:'2'},{device:2}])
    assert.equal(sameIdentity(identity(1),{...identity(1),...replacement}),false);
});
function clientWith(output,options={}) {
  return {spawnImpl:(executable,args,spawnOptions)=>{
    assert.equal(executable,'/usr/bin/python3');assert.deepEqual(args,[ACTIVATION_CLIENT,'Activate']);
    assert.ok(!JSON.stringify(args).includes(token));assert.equal(spawnOptions.env,undefined);
    return spawn('/usr/bin/python3',['-c',`import sys
data=sys.stdin.read()
assert data==${JSON.stringify(token+'\n')}
sys.stdout.write(${JSON.stringify(output)})
sys.exit(${options.code||0})`],spawnOptions);
  }};
}
test('real child wrapper sends token on stdin only and strictly parses bounded result',{skip:process.platform!=='linux'},async()=>{
  for(const result of ['activated','already-active'])assert.equal(await activateHerdr(token,clientWith(JSON.stringify({result}))),result);
  for(const result of ['locked','unauthorized','missing','ambiguous','modal','busy','cooldown','rate-limited','not-active','disabled'])
    await assert.rejects(activateHerdr(token,clientWith(JSON.stringify({result}))),new RegExp(result));
  for(const reply of ["('activated',)",'null','{}','{"result":"invented"}','{"result":"activated","extra":true}','{"result":"activated"}\n{}'])
    await assert.rejects(activateHerdr(token,clientWith(reply)),/invalid-reply/);
  await assert.rejects(activateHerdr(token,clientWith('a'.repeat(5000))),/oversized-reply/);
  await assert.rejects(activateHerdr(token,clientWith('{"result":"activated"}',{code:1})),/transport-failed/);
  await assert.rejects(activateHerdr(other.slice(1),{spawnImpl:()=>assert.fail('Invalid tokens never launch a child')}),/unauthorized/);
});
test('lease lifecycle uses private unpredictable atomic files, fresh tokens, explicit isolated path and ownership-safe cleanup',{skip:process.platform!=='linux'},()=>{
  const tmp=temporaryFixture('runtime-lease-'),filename=path.join(tmp,'runtime','authorization.json');
  const lease=new ActivationLease({filename});
  try {
    assert.equal(fs.existsSync(filename),false);
    const first=lease.start();assert.match(first,TOKEN_PATTERN);
    const record=readLease(filename);assert.equal(record.token,first);assert.equal(record.pid,process.pid);
    assert.equal(fs.statSync(filename).mode&0o777,0o600);assert.equal(fs.statSync(path.dirname(filename)).mode&0o777,0o700);
    assert.deepEqual(fs.readdirSync(path.dirname(filename)),['authorization.json']);
    assert.throws(()=>new ActivationLease({filename}).start(),/Another live bridge/);
    lease.stop();assert.equal(fs.existsSync(filename),false);
    assert.notEqual(lease.start(),first);lease.stop();assert.equal(fs.existsSync(filename),false);
    const sentinel=path.join(tmp,'sentinel');fs.writeFileSync(sentinel,'untouched');
    fs.symlinkSync(sentinel,filename);assert.throws(()=>lease.start());assert.equal(fs.readFileSync(sentinel,'utf8'),'untouched');
    fs.unlinkSync(filename);fs.chmodSync(path.dirname(filename),0o755);assert.throws(()=>lease.start(),/0700/);
  } finally {lease.stop();fs.rmSync(tmp,{recursive:true,force:true});}
});
