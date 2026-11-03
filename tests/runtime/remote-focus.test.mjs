import test from 'node:test';
import assert from 'node:assert/strict';
import {focusFixture,settle} from './remote-focus-fixture.mjs';
const runtime=new URL('../../runtime/',import.meta.url);
test('remote plain shell and agent navigate after reconnect without inventing status evidence',async()=>{
 const h=await focusFixture(runtime);
 try{
  h.state.machines[0].state='unreachable';await h.pollMachines();await h.advance(200);
  await h.focus('peer/t1');assert.equal(h.state.focusCalls.length,0);assert.match(h.caption('peer/t1'),/>OFFLINE<\/text>/);
  h.state.machines[0].state='connected';await h.pollMachines();await h.pollApp();await h.advance(200);
  for(const address of ['peer/t1','peer/t2']){
   assert.match(h.caption(address),/>UNKNOWN<\/text>/);await h.focus(address);assert.equal(h.state.focusCalls.at(-1),address);
   const item=h.pager.visible.find(t=>t.address===address);assert.equal(h.machines.needsEvidence(item),true,'navigation must not manufacture lifecycle evidence');
   await h.advance(200);assert.match(h.caption(address),/>UNKNOWN<\/text>/);
  }
  await h.focus('t1');assert.equal(h.state.focusCalls.at(-1),'t1','local no-agent behavior is unchanged');
  assert.ok(h.state.requests.every(r=>r.method!=='terminal.get'||!r.params.terminal.includes('/')));
 }finally{h.shutdown();}
});
test('stale metadata, absent mirror and replaced creation identity still reject a remote shell',async()=>{
 const h=await focusFixture(runtime);
 try{
  await h.advance(2600);await h.focus('peer/t1');assert.equal(h.state.focusCalls.length,0);
  await h.pollMachines();await h.pollApp();await h.advance(200);
  h.state.missing=true;await h.focus('peer/t1');assert.equal(h.state.focusCalls.length,0);
  h.state.missing=false;h.state.records[0].created_ms++;
  await h.focus('peer/t1');assert.equal(h.state.focusCalls.length,0);
 }finally{h.shutdown();}
});
test('a connection-generation change or alias reuse during mirror validation cancels pending navigation',async()=>{
 for(const change of ['reconnect','alias-reuse','watch-reconnect']){
  const h=await focusFixture(runtime);
  try{
   h.state.holdRead=true;const pending=h.focus('peer/t1');await settle();assert.equal(h.state.readReplies.length,1);
   if(change==='reconnect'){h.state.machines[0].state='unreachable';await h.pollMachines();h.state.machines[0].state='connected';await h.pollMachines();}
   else if(change==='alias-reuse')h.state.machines=[{id:'other-core',name:'peer',state:'connected'}];
   else h.watches.get('peer/t1').generation++;
   h.state.holdRead=false;h.state.readReplies.splice(0).forEach(deliver=>deliver());await pending;
   assert.equal(h.state.focusCalls.length,0,change);
  }finally{h.shutdown();}
 }
});
