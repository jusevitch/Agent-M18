import test from 'node:test';
import assert from 'node:assert/strict';
import {FinishedHold, focusedTerminal} from '../../runtime/model.mjs';

test('completion survives idle until acknowledged, even if core still reports done',()=>{
  const h=new FinishedHold();
  assert.equal(h.state('t1','a','done'),'done');
  for(let i=0;i<20;i++)assert.equal(h.state('t1','a','idle'),'done');
  assert.equal(h.pending,true);
  h.acknowledge('t1','a');
  assert.equal(h.pending,false);
  assert.equal(h.state('t1','a','done'),'idle');
  assert.equal(h.state('t1','a','idle'),'idle');
  assert.equal(h.state('t1','a','working'),'working');
  assert.equal(h.state('t1','a','done'),'done');
});
test('attention, new work and stale evidence do not display a green check',()=>{
  for(const status of ['working','blocked','error','unknown','disconnected','stopped','exited','missing','replaced']){
    const h=new FinishedHold();h.state('t1','a','done');
    assert.equal(h.state('t1','a',status),status);
  }
});
test('wrong key and recycled identity cannot acknowledge or inherit the check',()=>{
  const h=new FinishedHold();
  h.state('t1','a','done'); h.acknowledge('t1','stale'); h.acknowledge('t2','a');
  assert.equal(h.state('t1','a','idle'),'done');
  assert.equal(h.state('t1','replacement','idle'),'idle');
  h.state('t1','replacement','done'); h.clear();
  assert.equal(h.state('t1','replacement','idle'),'idle');
});
const tree={spaces:[{id:'s',active:true,tabs:[{id:'t',active:true,terminals:[
  {terminal:'t1',pane:'p1',sub_agents:[{terminal:'t2',pane:'p2'}]},
]}]}]};
test('native focus resolves the exact pane, not the last-selected agent',()=>{
  assert.equal(focusedTerminal(tree,{space:'s',tab:'t',focused_pane:'p2',agent:'t1'}).address,'t2');
  assert.equal(focusedTerminal(tree,{space:'s',tab:'t',focused_pane:'other',agent:'t1'}),null);
  assert.equal(focusedTerminal(tree,{space:'s',tab:'old',focused_pane:'p2'}),null);
});
test('remote focus preserves stable machine identity and rejects an ambiguous route',()=>{
  const remote={spaces:[{...tree.spaces[0],machine:'lab'}]};
  const status={space:'s',tab:'t',focused_pane:'p1'};
  assert.equal(focusedTerminal(remote,status,[{name:'lab',id:'m'}]).machineId,'m');
  assert.equal(focusedTerminal(remote,status,[{name:'lab',id:'m'},{name:'lab',id:'other'}]),null);
});
test('a later completion can relight even when its working phase was brief',()=>{
  const h=new FinishedHold();h.state('t1','a','done');h.acknowledge('t1','a');
  assert.equal(h.state('t1','a','idle'),'idle');
  assert.equal(h.state('t1','a','done'),'done');
});
