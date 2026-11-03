import test from 'node:test';
import assert from 'node:assert/strict';
import {viewState,validAddress,renderSvg,localAppTerminals} from '../../runtime/model.mjs';
import {CoreWatch} from '../../runtime/core.mjs';

const terminal={address:'t2',created_ms:123,state:'live',reported:true,status:{state:'done'}};
const base={enabled:true,connected:true,address:'t2',created:123,terminal};
test('explicit native states and seen completion; never infer success',()=>{
  for(const state of ['working','done','blocked','error','idle'])assert.equal(viewState({...base,terminal:{...terminal,status:{state}}}),state);
  assert.equal(viewState({...base,appState:'idle'}),'idle');
  assert.equal(viewState({...base,terminal:{...terminal,status:{state:'idle'}},appState:'done'}),'done');
  assert.equal(viewState({...base,terminal:{...terminal,status:{state:'error'}},appState:'blocked'}),'error');
  assert.equal(viewState({...base,terminal:{...terminal,reported:false}}),'unknown');
  assert.equal(viewState({...base,terminal:{...terminal,status:null}}),'unknown');
  assert.equal(viewState({...base,terminal:{...terminal,status:{state:'invented'}}}),'unknown');
  assert.equal(viewState({...base,terminal:{...terminal,state:'finished',exit_code:0}}),'exited');
});
test('fail closed on disconnection, identity change, missing/invalid assignment',()=>{
  assert.equal(viewState({...base,enabled:false}),'stopped');
  assert.equal(viewState({...base,connected:false}),'disconnected');
  assert.equal(viewState({...base,created:456}),'replaced');
  assert.equal(viewState({...base,terminal:null}),'missing');
  assert.equal(viewState({...base,address:''}),'unassigned');
  for(const address of ['peer/t2','t2; touch /tmp/x','--help','t2\n'])assert.equal(validAddress(address),false);
});
test('snapshot replacement and old event suppression',()=>{
  const watch=new CoreWatch('/nonexistent','t2');
  watch.receive({result:{seq:10,terminals:[terminal]}});
  assert.equal(watch.terminal.status.state,'done');
  watch.receive({method:'event',params:{seq:9,terminal:'t2',type:'removed'}});
  assert.ok(watch.terminal);
  watch.receive({method:'missed',params:{seq:20,terminals:[]}});
  assert.equal(watch.terminal,null);
  watch.receive({method:'event',params:{seq:21,terminal:'other/t2',type:'removed'}});
  assert.equal(watch.seq,20);
  watch.stop();assert.equal(watch.connected,false);
});
test('local app discovery excludes other machines',()=>{
  const tree={spaces:[{machine:'peer',tabs:[{terminals:[{terminal:'t2'}]}]},
    {machine:null,name:'Local',tabs:[{name:'One',terminals:[{terminal:'t3',status:'idle'}]}]}]};
  assert.deepEqual(localAppTerminals(tree).map(t=>t.address),['t3']);
});
test('images escape labels and spinner changes only the working frame',()=>{
  assert.ok(renderSvg('done','<evil>').includes('&lt;evil&gt;'));
  assert.notEqual(renderSvg('working','t2',0),renderSvg('working','t2',1));
  assert.equal(renderSvg('done','t2',0),renderSvg('done','t2',1));
});
