import test from 'node:test';
import assert from 'node:assert/strict';
import {FINISHED_MIN_MS, FinishedHold} from '../../runtime/model.mjs';

test('short completion stays green for 1.5 seconds total',()=>{
  const h=new FinishedHold();
  assert.equal(FINISHED_MIN_MS,1500);
  assert.equal(h.state('t1','a','working',0),'working');
  assert.equal(h.state('t1','a','done',100),'done');
  assert.equal(h.state('t1','a','done',700),'done');
  assert.equal(h.state('t1','a','idle',800),'done');
  assert.equal(h.state('t1','a','idle',1599),'done');
  assert.equal(h.state('t1','a','idle',1600),'idle');
});

test('a longer genuinely finished state does not get an extra hold',()=>{
  const h=new FinishedHold();
  h.state('t1','a','done',0);
  assert.equal(h.state('t1','a','done',4500),'done');
  assert.equal(h.state('t1','a','idle',4501),'idle');
});

test('new work, errors, and degraded evidence override the green check immediately',()=>{
  for(const status of ['working','blocked','error','unknown','disconnected','stopped','exited','missing','replaced']){
    const h=new FinishedHold();
    h.state('t1','a','done',0);
    assert.equal(h.state('t1','a',status,100),status);
    assert.equal(h.state('t1','a','idle',101),'idle');
  }
});

test('one terminal or watcher cannot inherit another completion',()=>{
  const h=new FinishedHold();
  h.state('t1','a','done',0);
  assert.equal(h.state('t2','b','idle',100),'idle');
  assert.equal(h.state('t1','a2','idle',100),'idle');
  h.state('t1','a2','done',110);
  h.retain(new Map());
  assert.equal(h.state('t1','a2','idle',120),'idle');
});
